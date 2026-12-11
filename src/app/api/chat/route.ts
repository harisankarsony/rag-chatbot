/**
 * Streaming RAG chat endpoint (/api/chat).
 * Validates incoming turns, enforces project-wide chat quotas, detects the query language,
 * retrieves deduplicated context from Upstash Vector, streams cited Gemini responses with
 * first-token failover, and isolates mid-stream errors from client state.
 */

import {
  ChatApiError,
  classifyChatError,
  extractRetryAfterSeconds,
  isAuthConfigError,
  isDailyQuotaError,
  isRateLimitError,
} from "@/lib/chat-errors";
import { buildSystemPrompt } from "@/lib/prompts";
import { detectLanguageWithGemini } from "@/lib/gemini";
import { detectLanguageFromText } from "@/lib/language-detect";
import { getLanguageOption } from "@/lib/languages";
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
export const runtime = "nodejs";
export const maxDuration = 60;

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

  // Sliding window: keep recent turns starting on a user message, and drop any
  // unanswered trailing user turns left before the latest prompt (e.g. cancelled queries).
  const recent = sanitized.slice(-MAX_HISTORY_MESSAGES);
  const firstUserIdx = recent.findIndex((entry) => entry.msg.role === "user");
  const windowEntries = firstUserIdx !== -1 ? recent.slice(firstUserIdx) : [];
  const trimmed = windowEntries.filter((entry, idx) => {
    if (entry.msg.role !== "user") return true;
    const nextEntry = windowEntries[idx + 1];
    return !nextEntry || nextEntry.msg.role === "assistant";
  });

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

    const quota = await consumeFeatureQuota("chat");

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

    const requestedOption = getLanguageOption(preferredLanguage);
    const fallbackLanguage =
      requestedOption.id !== "auto" ? requestedOption.id : "en";
    let resolvedLanguage = fallbackLanguage;
    const latestUserText = extractIncomingText(
      normalizedMessages[normalizedMessages.length - 1] ?? {},
    );

    if (latestUserText) {
      const heuristicLang = detectLanguageFromText(latestUserText);
      if (heuristicLang) {
        resolvedLanguage = heuristicLang;
      } else {
        try {
          resolvedLanguage = await detectLanguageWithGemini(
            latestUserText,
            fallbackLanguage,
          );
        } catch (detectErr) {
          console.warn(
            `Chat language detection fallback to ${fallbackLanguage}:`,
            detectErr,
          );
          resolvedLanguage = fallbackLanguage;
        }
      }
    }

    const [{ context, sources }, modelMessages] = await Promise.all([
      retrieveRelevantContext(normalizedMessages, resolvedLanguage),
      convertToModelMessages(normalizedMessages),
    ]);

    const chatModelId =
      process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const fallbackChatModelId =
      chatModelId === "gemini-flash-lite-latest"
        ? "gemini-3.1-flash-lite"
        : "gemini-flash-lite-latest";

    // Stream via standard generateContent SSE (`google(...)`) for reliability; fail over
    // before the first token or continue mid-stream via `fallbackChatModelId` if primary stalls/errors.
    const FIRST_TOKEN_FAILOVER_MS = 10_000;
    const CHUNK_IDLE_TIMEOUT_MS = 18_000;

    const createChatStream = (
      useFallback = false,
      signal: AbortSignal = request.signal,
      messagesOverride: typeof modelMessages = modelMessages,
    ) => {
      const targetModelId = useFallback ? fallbackChatModelId : chatModelId;
      const supportsMinimalThinking = /^gemini-3\./i.test(targetModelId);
      return streamText({
        model: google(targetModelId),
        system: buildSystemPrompt(context, resolvedLanguage),
        messages: messagesOverride,
        abortSignal: signal,
        maxRetries: useFallback ? 1 : 0,
        ...(supportsMinimalThinking
          ? {
              providerOptions: {
                google: {
                  thinkingConfig: { thinkingLevel: "minimal" },
                },
              },
            }
          : {}),
      });
    };

    const handleStreamError = (err: unknown) => {
      console.error("Stream generation error:", err);
      if (isRateLimitError(err)) {
        void markFeatureRateLimited("chat", {
          isDaily: isDailyQuotaError(err),
          retryAfterSeconds: extractRetryAfterSeconds(err),
        }).catch((rateErr) => {
          console.warn("Failed to record chat rate limit:", rateErr);
        });
      }
      return classifyChatError(err).message;
    };

    const primaryAbort = new AbortController();
    const abortPrimaryOnClientCancel = () => primaryAbort.abort();
    request.signal.addEventListener("abort", abortPrimaryOnClientCancel, {
      once: true,
    });

    const primaryResult = createChatStream(false, primaryAbort.signal);

    const readPartWithTimeout = async <T,>(
      promise: Promise<T>,
      timeoutMs: number,
      label: string,
    ): Promise<T> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          promise,
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () =>
                reject(
                  new ChatApiError(`${label} timed out after ${timeoutMs}ms`, {
                    status: 503,
                    code: "UPSTREAM_UNAVAILABLE",
                  }),
                ),
              timeoutMs,
            );
          }),
        ]);
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    };

    const guardedResultStream = new ReadableStream({
      async start(controller) {
        // Track whether a terminal error chunk was already emitted so trailing upstream
        // "finish" events never overwrite a rate-limit or specific failure message.
        let terminalErrorEmitted = false;
        let emittedText = false;
        let streamedText = "";
        let activeTextPartId: string | null = null;
        let inStep = false;

        const emitRateLimitStreamError = async (err: unknown) => {
          if (terminalErrorEmitted) return;
          terminalErrorEmitted = true;
          const isDaily = isDailyQuotaError(err);
          const retryAfterSeconds = await markFeatureRateLimited("chat", {
            isDaily,
            retryAfterSeconds: extractRetryAfterSeconds(err),
          }).catch(() => extractRetryAfterSeconds(err) ?? 30);

          const message = isDaily
            ? "Daily quota reached due to high traffic — please check back after the daily reset."
            : `Rate limit reached due to high traffic — please wait ${retryAfterSeconds} second${retryAfterSeconds === 1 ? "" : "s"} and try again.`;
          controller.enqueue({
            type: "error",
            error: new ChatApiError(message, {
              status: 429,
              code: "RATE_LIMITED",
              retryAfterSeconds,
            }),
          });
        };

        const emitClassifiedStreamError = async (err: unknown) => {
          if (terminalErrorEmitted) return;
          if (isRateLimitError(err)) {
            await emitRateLimitStreamError(err);
            return;
          }
          terminalErrorEmitted = true;
          if (isAuthConfigError(err)) {
            const classified = classifyChatError(err);
            controller.enqueue({
              type: "error",
              error: new ChatApiError(classified.message, {
                status: classified.status,
                code: classified.code,
              }),
            });
            return;
          }
          controller.enqueue({
            type: "error",
            error: new ChatApiError(
              emittedText
                ? "The AI response connection was interrupted before finishing. Please retry."
                : "The AI service connection was temporarily interrupted or busy. Please try again.",
              { status: 503, code: "UPSTREAM_UNAVAILABLE" },
            ),
          });
        };

        const failoverToFallback = async (
          reader: ReadableStreamDefaultReader<
            typeof primaryResult.stream extends ReadableStream<infer U>
              ? U
              : never
          >,
        ) => {
          primaryAbort.abort();
          await reader.cancel().catch(() => {});

          if (activeTextPartId !== null) {
            controller.enqueue({ type: "text-end", id: activeTextPartId });
            activeTextPartId = null;
          }
          if (inStep) {
            controller.enqueue({ type: "finish-step" });
            inStep = false;
          }

          const messagesForFallback: typeof modelMessages =
            emittedText && streamedText.trim().length > 0
              ? [
                  ...modelMessages,
                  { role: "assistant", content: streamedText },
                  {
                    role: "user",
                    content:
                      "Your previous response stopped unexpectedly mid-sentence. Continue seamlessly from the exact last word above without repeating any text already written, keeping the exact same language and markdown formatting.",
                  },
                ]
              : modelMessages;

          try {
            await pipeFrom(
              createChatStream(true, request.signal, messagesForFallback).stream,
              false,
            );
          } catch (fallbackErr) {
            await emitClassifiedStreamError(fallbackErr);
          }
        };

        const remapPartIds = <T extends { type: string; id?: string }>(
          part: T,
          isFallbackPass: boolean,
        ): T => {
          if (!isFallbackPass || !("id" in part) || typeof part.id !== "string") {
            return part;
          }
          return { ...part, id: `fb-${part.id}` };
        };

        const pipeFrom = async (
          stream: typeof primaryResult.stream,
          allowFallback: boolean,
        ) => {
          const reader = stream.getReader();
          let sawFinish = false;
          try {
            while (true) {
              const timeoutMs =
                allowFallback && !emittedText
                  ? FIRST_TOKEN_FAILOVER_MS
                  : CHUNK_IDLE_TIMEOUT_MS;
              let readOutcome: ReadableStreamReadResult<
                typeof primaryResult.stream extends ReadableStream<infer U>
                  ? U
                  : never
              >;
              try {
                readOutcome = await readPartWithTimeout(
                  reader.read(),
                  timeoutMs,
                  `Chat model (${allowFallback ? chatModelId : fallbackChatModelId})`,
                );
              } catch (readErr) {
                if (
                  allowFallback &&
                  !request.signal.aborted &&
                  !isAuthConfigError(readErr)
                ) {
                  console.warn(
                    `Primary chat model "${chatModelId}" stalled/failed (${emittedText ? "mid-stream" : "before first token"}); failing over to "${fallbackChatModelId}":`,
                    readErr,
                  );
                  await failoverToFallback(reader);
                  return;
                }
                console.warn(
                  `Chat stream (${allowFallback ? chatModelId : fallbackChatModelId}) read error:`,
                  readErr,
                );
                await emitClassifiedStreamError(readErr);
                return;
              }

              const { done, value: rawPart } = readOutcome;
              if (done) {
                if (!sawFinish && !request.signal.aborted) {
                  if (allowFallback) {
                    console.warn(
                      `Primary chat model "${chatModelId}" ended prematurely without finish event; failing over to "${fallbackChatModelId}".`,
                    );
                    await failoverToFallback(reader);
                    return;
                  }
                  if (activeTextPartId !== null) {
                    controller.enqueue({
                      type: "text-end",
                      id: activeTextPartId,
                    });
                    activeTextPartId = null;
                  }
                  if (inStep) {
                    controller.enqueue({ type: "finish-step" });
                    inStep = false;
                  }
                  if (!emittedText && !terminalErrorEmitted) {
                    await emitClassifiedStreamError(
                      new Error("Chat stream ended prematurely without output"),
                    );
                    return;
                  }
                }
                break;
              }

              const part = remapPartIds(rawPart, !allowFallback);

              if (part.type === "start-step") {
                inStep = true;
              } else if (part.type === "finish-step") {
                inStep = false;
              } else if (part.type === "text-start") {
                activeTextPartId = part.id;
              } else if (part.type === "text-delta" && part.text) {
                emittedText = true;
                streamedText += part.text;
              } else if (part.type === "text-end") {
                if (activeTextPartId === part.id) {
                  activeTextPartId = null;
                }
              }

              if (part.type === "error") {
                if (
                  allowFallback &&
                  !request.signal.aborted &&
                  !isAuthConfigError(part.error)
                ) {
                  console.warn(
                    `Primary chat model "${chatModelId}" failed (${emittedText ? "mid-stream" : "before first token"}); failing over to "${fallbackChatModelId}":`,
                    part.error,
                  );
                  await failoverToFallback(reader);
                  return;
                }

                console.warn(
                  `Chat stream (${allowFallback ? chatModelId : fallbackChatModelId}) stream error:`,
                  part.error,
                );
                await emitClassifiedStreamError(part.error);
                await reader.cancel().catch(() => {});
                return;
              }

              if (part.type === "finish") {
                sawFinish = true;
                if (terminalErrorEmitted) {
                  return;
                }
                const unified = part.finishReason;
                if (
                  unified === "other" ||
                  unified === "error" ||
                  unified === "content-filter"
                ) {
                  if (
                    allowFallback &&
                    !request.signal.aborted &&
                    unified !== "content-filter"
                  ) {
                    console.warn(
                      `Primary chat model "${chatModelId}" ended with "${unified}"; failing over to "${fallbackChatModelId}".`,
                    );
                    await failoverToFallback(reader);
                    return;
                  }

                  console.warn(
                    `Chat stream (${allowFallback ? chatModelId : fallbackChatModelId}) finished with reason "${unified}" (emittedText=${emittedText}).`,
                  );
                  terminalErrorEmitted = true;
                  controller.enqueue({
                    type: "error",
                    error: new ChatApiError(
                      unified === "content-filter"
                        ? "Response stopped early by safety filters. Please try rephrasing your question."
                        : "The AI response connection was interrupted before finishing. Please retry.",
                      {
                        status: unified === "content-filter" ? 400 : 503,
                        code:
                          unified === "content-filter"
                            ? "BAD_REQUEST"
                            : "UPSTREAM_UNAVAILABLE",
                      },
                    ),
                  });
                  return;
                }

                if (unified === "length") {
                  const noteId = `length-note-${Date.now()}`;
                  controller.enqueue({ type: "text-start", id: noteId });
                  controller.enqueue({
                    type: "text-delta",
                    id: noteId,
                    text: "\n\n*(Response reached its length limit — let me know if you'd like me to continue.)*",
                  });
                  controller.enqueue({ type: "text-end", id: noteId });
                }
              }

              controller.enqueue(part);
            }
          } finally {
            reader.releaseLock();
          }
        };

        try {
          await pipeFrom(primaryResult.stream, true);
          controller.close();
        } catch (err) {
          controller.error(err);
        } finally {
          request.signal.removeEventListener(
            "abort",
            abortPrimaryOnClientCancel,
          );
        }
      },
    });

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
            stream: guardedResultStream,
            sendStart: false,
            onError: handleStreamError,
          }),
        );
      },
      onError: handleStreamError,
    });

    return createUIMessageStreamResponse({
      stream,
      headers: {
        ...(resolvedLanguage && resolvedLanguage !== "auto"
          ? { "X-Detected-Language": resolvedLanguage }
          : {}),
        ...buildFeatureQuotaHeaders(quota),
      },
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
      retryAfter = await markFeatureRateLimited("chat", {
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
