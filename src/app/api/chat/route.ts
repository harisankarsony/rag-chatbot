// Phase 4 — D15: API route + RAG retrieval + Gemini streaming
// Accepts a conversation, converts UI messages, retrieves top relevant chunks
// from Upstash Vector (with source/mirror deduplication), injects them into
// the system prompt, and streams a Gemini response back.

import { google } from "@ai-sdk/google";
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { buildSystemPrompt } from "@/lib/prompts";
import { retrieveRelevantContext } from "@/lib/rag";

// Opt out of Next.js static caching — this route streams dynamic content.
export const dynamic = "force-dynamic";

interface IncomingMessage {
  id?: string;
  role?: "system" | "user" | "assistant";
  parts?: UIMessage["parts"];
  content?: string;
}

export async function POST(request: Request) {
  try {
    const { messages } = await request.json();

    // Ensure messages array is well-formed with parts for convertToModelMessages
    const rawList: IncomingMessage[] = Array.isArray(messages) ? messages : [];

    // Sliding window: keep the last 20 messages to manage context length & free-tier tokens
    const recentMessages = rawList.slice(-20);

    // Ensure the message history starts with a user turn if possible
    const firstUserIndex = recentMessages.findIndex((m) => m.role === "user");
    const trimmedList =
      firstUserIndex !== -1 ? recentMessages.slice(firstUserIndex) : recentMessages;

    const normalizedMessages: UIMessage[] = trimmedList.map(
      (m: IncomingMessage): UIMessage => ({
        id: m.id || String(Date.now()),
        role: m.role || "user",
        parts:
          Array.isArray(m.parts) && m.parts.length > 0
            ? m.parts
            : [{ type: "text", text: m.content ?? "" }],
      }),
    );

    const [{ context, sources }, modelMessages] = await Promise.all([
      retrieveRelevantContext(normalizedMessages),
      convertToModelMessages(normalizedMessages),
    ]);

    const result = streamText({
      model: google(process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite"),
      system: buildSystemPrompt(context),
      messages: modelMessages,
    });

    const handleStreamError = (err: unknown) => {
      console.error("Stream generation error:", err);
      return err instanceof Error
        ? err.message
        : "An error occurred during generation.";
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
          })
        );
      },
      onError: handleStreamError,
    });

    return createUIMessageStreamResponse({ stream });
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error
        ? error.message
        : "An unexpected error occurred in /api/chat";
    console.error("API /api/chat error:", error);
    return new Response(
      JSON.stringify({
        error: errorMessage,
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
}
