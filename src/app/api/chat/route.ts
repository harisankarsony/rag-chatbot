// Phase 4 — D15–D18: API route + RAG retrieval + Gemini streaming + edge-case hardening
// Accepts a conversation, enforces per-client rate limits & payload validation,
// retrieves deduplicated context from Upstash Vector, streams UI source citations
// alongside Gemini output, and classifies upstream errors cleanly.

import {
  ChatApiError,
  classifyChatError,
  extractRetryAfterSeconds,
  isDailyQuotaError,
  isRateLimitError,
} from "@/lib/chat-errors";
import { buildSystemPrompt } from "@/lib/prompts";
import { retrieveRelevantContext } from "@/lib/rag";
import {
  buildFeatureQuotaHeaders,
  consumeFeatureQuota,
  markFeatureRateLimited,
} from "@/lib/rate-limit";
import { google } from "@ai-sdk/google";
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";

// Opt out of Next.js static caching — this route streams dynamic content.
export const dynamic = "force-dynamic";

const MAX_HISTORY_MESSAGES = 20;
const MAX_USER_MESSAGE_CHARS = 4_000;

interface IncomingMessage {
  id?: string;
  role?: "system" | "user" | "assistant";
  parts?: UIMessage["parts"];
  content?: string;
}

function extractIncomingText(message: IncomingMessage): string {
  if (Array.isArray(message.parts) && message.parts.length > 0) {
    return message.parts
      .filter(
        (p): p is { type: "text"; text: string } =>
          Boolean(p) && p.type === "text" && typeof p.text === "string",
      )
      .map((p) => p.text)
      .join("")
      .trim();
  }
  return typeof message.content === "string" ? message.content.trim() : "";
}

function normalizeAndValidateMessages(rawBody: unknown): UIMessage[] {
  if (
    !rawBody ||
    typeof rawBody !== "object" ||
    !Array.isArray((rawBody as { messages?: unknown }).messages)
  ) {
    throw new ChatApiError("Request body must include a messages array.", {
      status: 400,
      code: "BAD_REQUEST",
    });
  }

  const rawList = (rawBody as { messages: IncomingMessage[] }).messages;

  // Keep only non-empty user/assistant turns to block injected system roles and blank turns
  const sanitized = rawList
    .filter(
      (m): m is IncomingMessage & { role: "user" | "assistant" } =>
        Boolean(m) && (m.role === "user" || m.role === "assistant"),
    )
    .map((m, idx): { msg: UIMessage; text: string } => {
      const text = extractIncomingText(m);
      return {
        text,
        msg: {
          id: m.id || `msg-${Date.now()}-${idx}`,
          role: m.role,
          parts: [{ type: "text", text }],
        },
      };
    })
    .filter((entry) => entry.text.length > 0);

  // Sliding window: keep recent turns starting on a user message
  const recent = sanitized.slice(-MAX_HISTORY_MESSAGES);
  const firstUserIdx = recent.findIndex((entry) => entry.msg.role === "user");
  const trimmed = firstUserIdx !== -1 ? recent.slice(firstUserIdx) : [];

  const lastEntry = trimmed[trimmed.length - 1];
  if (!lastEntry || lastEntry.msg.role !== "user") {
    throw new ChatApiError("Please enter a question before sending.", {
      status: 400,
      code: "BAD_REQUEST",
    });
  }

  if (lastEntry.text.length > MAX_USER_MESSAGE_CHARS) {
    throw new ChatApiError(
      `Your message exceeds the ${MAX_USER_MESSAGE_CHARS.toLocaleString()}-character limit. Please shorten your question and retry.`,
      {
        status: 400,
        code: "MESSAGE_TOO_LONG",
      },
    );
  }

  return trimmed.map((entry) => entry.msg);
}

export async function POST(request: Request) {
  try {
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
      throw new ChatApiError("GOOGLE_GENERATIVE_AI_API_KEY is not configured.", {
        status: 503,
        code: "SERVICE_UNCONFIGURED",
      });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new ChatApiError("Invalid JSON request body.", {
        status: 400,
        code: "BAD_REQUEST",
      });
    }

    const normalizedMessages = normalizeAndValidateMessages(rawBody);
    const rawLanguage =
      rawBody && typeof rawBody === "object"
        ? (rawBody as { language?: unknown }).language
        : undefined;
    const preferredLanguage =
      typeof rawLanguage === "string" ? rawLanguage.trim() : undefined;

    const quota = consumeFeatureQuota("chat");

    if (!quota.allowed) {
      const waitNotice =
        quota.reason === "rpd"
          ? "Daily capacity reached due to high traffic — please check back later."
          : `Rate limit reached due to high traffic — please wait ${quota.retryAfterSeconds} second${quota.retryAfterSeconds === 1 ? "" : "s"} and try again.`;
      return new Response(
        JSON.stringify({
          error: waitNotice,
          code: "RATE_LIMITED",
          reason: quota.reason,
          retryAfterSeconds: quota.retryAfterSeconds,
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            ...buildFeatureQuotaHeaders(quota),
          },
        },
      );
    }

    const [{ context, sources }, modelMessages] = await Promise.all([
      retrieveRelevantContext(normalizedMessages, preferredLanguage),
      convertToModelMessages(normalizedMessages),
    ]);

    const result = streamText({
      model: google(process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite"),
      system: buildSystemPrompt(context, preferredLanguage),
      messages: modelMessages,
      abortSignal: request.signal,
    });

    const handleStreamError = (err: unknown) => {
      console.error("Stream generation error:", err);
      if (isRateLimitError(err)) {
        markFeatureRateLimited("chat", {
          isDaily: isDailyQuotaError(err),
          retryAfterSeconds: extractRetryAfterSeconds(err),
        });
      }
      return classifyChatError(err).message;
    };

    const stream = createUIMessageStream({
      execute: ({ writer }) => {
        // Emit explicit start first (before source-url parts) and suppress
        // toUIMessageStream's duplicate start so client state never resets parts.
        writer.write({ type: "start" });

        for (const [index, source] of sources.entries()) {
          writer.write({
            type: "source-url",
            sourceId: `source-${index + 1}`,
            url: source.url,
            ...(source.title ? { title: source.title } : {}),
          });
        }

        writer.merge(
          toUIMessageStream({
            stream: result.stream,
            sendStart: false,
            onError: handleStreamError,
          }),
        );
      },
      onError: handleStreamError,
    });

    return createUIMessageStreamResponse({
      stream,
      headers: buildFeatureQuotaHeaders(quota),
    });
  } catch (error: unknown) {
    const classified = classifyChatError(error);
    console.error(`API /api/chat error [${classified.code}]:`, error);

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    let retryAfter = classified.retryAfterSeconds;
    if (classified.code === "RATE_LIMITED") {
      const isDaily = isDailyQuotaError(error);
      retryAfter = markFeatureRateLimited("chat", {
        isDaily,
        retryAfterSeconds: retryAfter,
      });
      headers["Retry-After"] = String(retryAfter);
      headers["X-Feature-Available"] = "0";
      headers["X-Quota-Reason"] = isDaily ? "rpd" : "upstream";
    }

    return new Response(
      JSON.stringify({
        error: classified.message,
        code: classified.code,
        ...(retryAfter !== undefined
          ? { retryAfterSeconds: retryAfter }
          : {}),
      }),
      {
        status: classified.status,
        headers,
      },
    );
  }
}
