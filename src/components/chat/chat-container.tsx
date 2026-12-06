// Phase 2 — D8: Connected UI to /api/chat with Vercel AI SDK useChat()

"use client";

import { cn } from "@/lib/utils";
import { ChatMessage, Source } from "@/types";
import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { AlertCircle, ArrowLeft, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ChatInput from "./chat-input";
import MessageList from "./message-list";
import ResetChatDialog from "./reset-chat-dialog";
import ThemeToggle from "./theme-toggle";

function getUIMessageText(msg: UIMessage): string {
  if (!msg.parts || msg.parts.length === 0) return "";
  return msg.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("");
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function getUIMessageSources(msg: UIMessage): Source[] {
  if (!msg.parts || msg.parts.length === 0) return [];

  const seen = new Set<string>();
  const sources: Source[] = [];

  for (const part of msg.parts) {
    if (part.type !== "source-url") continue;
    const url = part.url?.trim();
    if (!url || !isSafeHttpUrl(url) || seen.has(url)) continue;
    seen.add(url);
    sources.push({
      url,
      title: part.title?.trim() ?? "",
    });
  }

  return sources;
}

function formatClientErrorMessage(err: Error): string {
  const raw = err.message?.trim();
  if (!raw) return "An error occurred. Please retry.";

  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown };
      if (typeof parsed.error === "string" && parsed.error.trim()) {
        return parsed.error.trim();
      }
    } catch {
      // Fall through to plain-text handling
    }
  }

  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return "Network connection lost. Please check your internet connection and retry.";
  }

  return raw;
}

export default function ChatContainer() {
  const [inputText, setInputText] = useState("");
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);
  const lastPromptRef = useRef("");

  const {
    messages: rawMessages,
    sendMessage,
    status,
    stop,
    setMessages: setRawMessages,
    error,
    clearError,
  } = useChat({
    onFinish: () => {
      lastPromptRef.current = "";
    },
    onError: (err) => {
      console.error("Chat streaming error:", err);

      // Roll back only an incomplete failed turn once (preserving prior turns
      // and any partial assistant response that already started streaming).
      setRawMessages((prev) => {
        const tail = prev[prev.length - 1];
        if (tail?.role === "assistant" && !getUIMessageText(tail)) {
          return prev.slice(0, -2);
        }
        if (tail?.role === "user") {
          return prev.slice(0, -1);
        }
        return prev;
      });

      if (lastPromptRef.current) {
        const promptToRetry = lastPromptRef.current;
        setFailedPrompt(promptToRetry);
        setInputText((current) => current || promptToRetry);
        lastPromptRef.current = "";
      }
    },
  });

  const isLoading = status === "submitted" || status === "streaming";
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const chatPushedRef = useRef(false);
  const hasConversationRef = useRef(false);
  const skipNextPopConfirmRef = useRef(false);

  // Convert AI SDK UIMessages into our ChatMessage structure
  const messages: ChatMessage[] = useMemo(() => {
    return rawMessages
      .filter((m) => {
        if (m.role !== "user" && m.role !== "assistant") return false;
        // Keep assistant messages only once they have started streaming text
        if (m.role === "assistant" && !getUIMessageText(m)) return false;
        return true;
      })
      .map((m) => {
        const sources =
          m.role === "assistant" ? getUIMessageSources(m) : undefined;
        return {
          id: m.id,
          role: m.role as "user" | "assistant",
          content: getUIMessageText(m),
          ...(sources && sources.length > 0 ? { sources } : {}),
        };
      });
  }, [rawMessages]);

  const hasConversation = messages.length > 0;

  useEffect(() => {
    hasConversationRef.current = hasConversation;
  }, [hasConversation]);

  const resetConversationState = useCallback(() => {
    stop();
    setRawMessages([]);
    clearError();
    setFailedPrompt(null);
    setInputText("");
    lastPromptRef.current = "";

    if (typeof window !== "undefined") {
      window.getSelection()?.removeAllRanges();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }
  }, [stop, setRawMessages, clearError]);

  function handleBackClick() {
    if (!hasConversation) return;
    setConfirmResetOpen(true);
  }

  function handleConfirmReset() {
    setConfirmResetOpen(false);
    resetConversationState();
    if (typeof window !== "undefined" && chatPushedRef.current) {
      chatPushedRef.current = false;
      skipNextPopConfirmRef.current = true;
      window.history.back();
    }
  }

  // Handle browser back button (popstate)
  useEffect(() => {
    if (typeof window !== "undefined" && window.history.state?.chat) {
      window.history.replaceState(null, "");
    }

    function handlePopState() {
      if (skipNextPopConfirmRef.current) {
        skipNextPopConfirmRef.current = false;
        return;
      }

      chatPushedRef.current = false;
      if (hasConversationRef.current) {
        setConfirmResetOpen(true);
        return;
      }

      resetConversationState();
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      stop();
    };
  }, [stop, resetConversationState]);

  // Warn via browser's built-in beforeunload confirmation on refresh or tab close
  // only while a conversation is active (preserving bfcache when empty).
  useEffect(() => {
    if (!hasConversation) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasConversation]);

  async function handleSend(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    lastPromptRef.current = trimmed;
    setFailedPrompt(null);
    setInputText("");

    if (!chatPushedRef.current && typeof window !== "undefined") {
      window.history.pushState({ chat: true }, "");
      chatPushedRef.current = true;
    }

    clearError();
    await sendMessage({ text: trimmed });
  }

  async function handleRetry() {
    if (!failedPrompt || isLoading) return;
    await handleSend(failedPrompt);
  }

  function handleDismissError() {
    clearError();
    setFailedPrompt(null);
  }

  return (
    <div className="flex flex-col h-dvh w-full">
      {/* Frosted Modern Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border/60 px-4 sm:px-6 lg:px-8 py-3 backdrop-blur-md bg-background-overlay">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={hasConversation ? handleBackClick : undefined}
            tabIndex={hasConversation ? 0 : -1}
            className={cn(
              "relative flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 shadow-xs outline-none shrink-0 overflow-hidden select-none",
              hasConversation
                ? "hover:bg-emerald-500/20 transition-colors cursor-pointer"
                : "cursor-default pointer-events-none",
            )}
            title={hasConversation ? "Back to home" : ""}
            aria-label={hasConversation ? "Back to home" : "Sreedhareeyam Guide"}
          >
            <span
              className={`text-lg select-none transition-all duration-300 ease-in-out ${
                hasConversation
                  ? "scale-0 -rotate-90 opacity-0"
                  : "scale-100 rotate-0 opacity-100"
              }`}
              aria-hidden
            >
              🌿
            </span>
            <ArrowLeft
              className={`absolute h-4 w-4 stroke-[2.25] transition-all duration-300 ease-in-out ${
                hasConversation
                  ? "scale-100 rotate-0 opacity-100"
                  : "scale-0 rotate-90 opacity-0"
              }`}
              aria-hidden
            />
          </button>
          <div>
            <div className="flex items-center gap-2 align-middle ">
              <span
                className={cn(
                  "text-base font-semibold tracking-tight text-foreground outline-none",
                )}
              >
                <p>Sreedhareeyam Guide</p>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 ">
                <p>RAG Chatbot</p>
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.75 ">
              Content from{" "}
              <a
                href="https://www.sreedhareeyam.com"
                target="_blank"
                rel="noopener noreferrer"
                className="cursor-pointer underline underline-offset-2 hover:text-emerald-600 dark:hover:text-emerald-400 transition-none hover:transition-colors hover:duration-150"
              >
                sreedhareeyam.com
              </a>{" "}
              · Unofficial Demo
            </p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      {/* Scrollable message area */}
      <MessageList
        messages={messages}
        isLoading={isLoading}
        onSelectPrompt={handleSend}
      />

      {/* Persistent assertive live region for API / rate-limit / network errors */}
      <div role="alert">
        {error && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mb-2 p-3 rounded-2xl bg-destructive/10 border border-destructive/25 text-destructive text-sm flex items-center justify-between gap-3 shadow-xs animate-message-appear">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5 sm:mt-0 text-destructive"
                aria-hidden="true"
              />
              <p className="font-medium leading-snug break-words">
                {formatClientErrorMessage(error)}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {failedPrompt && (
                <button
                  type="button"
                  onClick={handleRetry}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1.5 min-h-7 px-2.5 py-1 rounded-lg bg-destructive/15 hover:bg-destructive/25 text-destructive text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDismissError}
                className="inline-flex items-center justify-center min-h-7 min-w-7 p-1 rounded-lg hover:bg-destructive/15 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Input Dock */}
      <div className="shrink-0">
        <ChatInput
          value={inputText}
          onChange={setInputText}
          onSend={handleSend}
          onStop={stop}
          isLoading={isLoading}
        />
      </div>

      <ResetChatDialog
        open={confirmResetOpen}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={handleConfirmReset}
      />
    </div>
  );
}
