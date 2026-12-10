/**
 * Renders an individual user or assistant chat turn with Markdown formatting,
 * collapsible cited source links, audio narration controls, and copy actions.
 */

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { getUiStrings, type UiStrings } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ChatMessage, Source } from "@/types";
import {
  BookOpen,
  Bot,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  Square,
  User,
  Volume2,
} from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import QuotaHint from "./quota-hint";

export type TtsPlaybackStatus = "idle" | "loading" | "playing";

interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
  wasInterrupted?: boolean;
  ttsStatus?: TtsPlaybackStatus;
  ttsDisabledHint?: string | null;
  ttsTooltip?: string | null;
  ttsUsingFallback?: boolean;
  onToggleSpeak?: (messageId: string, content: string) => void;
  ui?: UiStrings;
}

function formatTime(date?: Date): string {
  if (!date) return "";
  try {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return "";
  }
}

function formatSourceDisplay(source: Source): {
  label: string;
  displayUrl: string;
} {
  let hostname = source.url;
  let pathname = "";

  try {
    const parsed = new URL(source.url);
    hostname = parsed.hostname.replace(/^www\./i, "");
    pathname = parsed.pathname.replace(/\/+$/, "");
  } catch {
    // Keep raw URL string as fallback
  }

  const displayUrl = `${hostname}${pathname}`;

  const rawTitle = (source.title ?? "").replace(/\s+/g, " ").trim();
  let cleanTitle = rawTitle
    .replace(/\s*[|\-–—]\s*sreedhareeyam.*$/i, "")
    .trim();

  if (!cleanTitle || cleanTitle === source.url) {
    const lastSegment = pathname.split("/").filter(Boolean).pop();
    if (lastSegment) {
      cleanTitle = lastSegment
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
    } else {
      cleanTitle = hostname;
    }
  }

  return {
    label: cleanTitle,
    displayUrl,
  };
}

export default function MessageBubble({
  message,
  isStreaming = false,
  wasInterrupted = false,
  ttsStatus = "idle",
  ttsDisabledHint = null,
  ttsTooltip = null,
  ttsUsingFallback = false,
  onToggleSpeak,
  ui = getUiStrings("en"),
}: MessageBubbleProps) {
  const isUser = message.role === "user";
  const [copied, setCopied] = useState(false);
  const [timeString] = useState(() =>
    formatTime(message.createdAt || new Date()),
  );

  const handleCopy = async () => {
    if (!message.content) return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy message:", err);
    }
  };

  return (
    <div
      className={cn(
        "flex items-start gap-3 w-full animate-message-appear",
        isUser ? "flex-row-reverse" : "flex-row",
      )}
    >
      {/* Sleek Modern Avatar */}
      <Avatar className="h-8 w-8 shrink-0 mt-0.5 rounded-xl border border-border/50 shadow-xs">
        <AvatarFallback
          className={cn(
            "rounded-xl text-sm font-semibold flex items-center justify-center transition-colors",
            isUser
              ? "bg-[#00a884] text-white"
              : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
          )}
        >
          {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
        </AvatarFallback>
      </Avatar>

      {/* Bubble Container */}
      <div
        className={cn(
          "max-w-[85%] sm:max-w-[80%] lg:max-w-[75%] rounded-2xl px-4 py-3 text-base leading-relaxed tracking-normal transition-all",
          isUser
            ? "rounded-tr-xs bg-[#d9fdd3] text-[#111b21] border border-emerald-200/60 dark:bg-[#005c4b] dark:text-[#e9edef] dark:border-emerald-700/40 shadow-xs"
            : "rounded-tl-xs bg-card text-card-foreground border border-border/70 dark:bg-[#1a2428] dark:border-border/40 shadow-xs",
        )}
      >
        {isUser ? (
          <>
            <p dir="auto" className="whitespace-pre-wrap chat-readable">
              {message.content}
            </p>
            <div className="flex items-center justify-end gap-1.5 mt-2 pt-1.5 border-t border-emerald-900/15 dark:border-emerald-300/30 text-xs select-none">
              {timeString && (
                <time
                  suppressHydrationWarning
                  className="text-[0.68rem] font-medium tracking-tight text-[#111b21]/60 dark:text-[#e9edef]/60"
                >
                  {timeString}
                </time>
              )}
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center min-h-6 min-w-6 px-2 py-1 rounded-md border border-transparent text-[#111b21]/75 hover:bg-emerald-900/15 hover:text-[#111b21] hover:border-emerald-900/30 dark:text-[#e9edef]/80 dark:hover:bg-emerald-300/20 dark:hover:text-white dark:hover:border-emerald-200/45 transition-all cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                aria-label={copied ? ui.copiedAria : ui.copyMessage}
                title={copied ? ui.copied : ui.copyMessage}
              >
                {copied ? (
                  <Check
                    className="h-3.5 w-3.5 text-emerald-800 dark:text-emerald-200 stroke-[2.5]"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="h-3.5 w-3.5 stroke-[2]" aria-hidden="true" />
                )}
              </button>
            </div>
          </>
        ) : (
          <>
            <div dir="auto" className="chat-readable">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
              components={{
                // Headings
                h1: ({ children }) => (
                  <h1 className="text-lg font-bold mb-2 mt-1 text-foreground">
                    {children}
                  </h1>
                ),
                h2: ({ children }) => (
                  <h2 className="text-base font-semibold mb-1.5 mt-2 text-foreground">
                    {children}
                  </h2>
                ),
                h3: ({ children }) => (
                  <h3 className="text-base font-semibold mb-1 mt-2 text-foreground/90">
                    {children}
                  </h3>
                ),

                // Paragraphs
                p: ({ children }) => (
                  <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>
                ),

                // Bold & Italic
                strong: ({ children }) => (
                  <strong className="font-semibold text-foreground">
                    {children}
                  </strong>
                ),
                em: ({ children }) => (
                  <em className="italic text-foreground/80">{children}</em>
                ),

                // Unordered list
                ul: ({ children }) => (
                  <ul className="my-1.5 ml-4 space-y-0.5 list-disc marker:text-emerald-500 dark:marker:text-emerald-400">
                    {children}
                  </ul>
                ),

                // Ordered list
                ol: ({ children }) => (
                  <ol className="my-1.5 ml-4 space-y-0.5 list-decimal marker:text-emerald-500 dark:marker:text-emerald-400">
                    {children}
                  </ol>
                ),

                li: ({ children }) => (
                  <li className="leading-relaxed pl-0.5">{children}</li>
                ),

                // Inline code
                code: ({ children, className }) => {
                  const isBlock = Boolean(className);
                  if (isBlock) {
                    return <code className={className}>{children}</code>;
                  }
                  return (
                    <code className="rounded-md bg-emerald-500/10 dark:bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[0.8em] text-emerald-700 dark:text-emerald-300">
                      {children}
                    </code>
                  );
                },

                // Code block
                pre: ({ children }) => (
                  <pre className="my-2 rounded-xl bg-muted/80 dark:bg-black/50 border border-border/70 dark:border-zinc-700 px-4 py-3 overflow-x-auto font-mono text-[0.8em] leading-relaxed">
                    {children}
                  </pre>
                ),

                // Blockquote
                blockquote: ({ children }) => (
                  <blockquote className="my-2.5 border-l-2 border-emerald-500/70 dark:border-emerald-400 pl-3.5 italic text-foreground/80 dark:text-foreground/85">
                    {children}
                  </blockquote>
                ),

                // Horizontal rule
                hr: () => (
                  <hr className="my-3 border-0 border-t border-border/80 dark:border-zinc-600/80" />
                ),

                // Links
                a: ({ href, children }) => (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cursor-pointer font-medium underline underline-offset-2 hover:text-emerald-600 dark:hover:text-emerald-400 transition-none hover:transition-colors hover:duration-150"
                  >
                    {children}
                  </a>
                ),

                // Tables (via remark-gfm)
                table: ({ children }) => (
                  <div className="my-3 overflow-x-auto rounded-xl border border-border/80 dark:border-zinc-700 bg-muted/15 dark:bg-zinc-900/30 shadow-xs">
                    <table className="w-full text-sm border-collapse">
                      {children}
                    </table>
                  </div>
                ),
                thead: ({ children }) => (
                  <thead className="bg-muted/70 dark:bg-zinc-800/80 text-foreground border-b border-border/80 dark:border-zinc-700">
                    {children}
                  </thead>
                ),
                tbody: ({ children }) => (
                  <tbody className="divide-y divide-border/60 dark:divide-zinc-700/80">
                    {children}
                  </tbody>
                ),
                tr: ({ children }) => (
                  <tr className="border-b border-border/60 dark:border-zinc-700/80 last:border-b-0 hover:bg-emerald-500/[0.06] transition-none hover:transition-colors hover:duration-150">
                    {children}
                  </tr>
                ),
                th: ({ children }) => (
                  <th className="px-3 py-2 text-left font-semibold text-foreground border-r border-border/70 dark:border-zinc-700 last:border-r-0 whitespace-nowrap">
                    {children}
                  </th>
                ),
                td: ({ children }) => (
                  <td className="px-3 py-2 text-foreground/90 border-r border-border/60 dark:border-zinc-700/80 last:border-r-0 align-top leading-relaxed">
                    {children}
                  </td>
                ),
              }}
            >
              {message.content}
              </ReactMarkdown>
            </div>

            {isStreaming && (
              <span
                role="status"
                aria-label={ui.generatingResponse}
                className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 select-none mt-2 align-middle"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-bounce"
                  style={{ animationDelay: "0ms" }}
                />
                <span
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-bounce"
                  style={{ animationDelay: "150ms" }}
                />
                <span
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-bounce"
                  style={{ animationDelay: "300ms" }}
                />
              </span>
            )}

            {!isStreaming && wasInterrupted && (
              <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                {ui.interruptedNotice}
              </p>
            )}

            {/* Collapsible Source Citations */}
            {!isStreaming && message.sources && message.sources.length > 0 && (
              <details
                open
                className="sources-details mt-3 pt-2.5 border-t border-border/60 dark:border-zinc-700/70"
              >
                <summary className="sources-summary inline-flex items-center gap-1.5 min-h-6 px-1.5 -ml-1.5 rounded-md cursor-pointer select-none text-xs font-medium text-emerald-800/90 dark:text-emerald-300/90 hover:text-emerald-950 dark:hover:text-emerald-200 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2">
                  <ChevronRight
                    className="sources-chevron h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <BookOpen
                    className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>{ui.sources}</span>
                  <span className="text-[0.68rem] font-semibold px-1.5 py-0.5 leading-none rounded-full bg-emerald-100/90 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 tabular-nums">
                    {message.sources.length}
                  </span>
                </summary>

                <ul
                  role="list"
                  className="mt-2 flex flex-wrap gap-1.5 list-none p-0 m-0"
                >
                  {message.sources.map((source) => {
                    const { label, displayUrl } = formatSourceDisplay(source);
                    const showUrlSubtitle =
                      label.toLowerCase() !== displayUrl.toLowerCase();

                    return (
                      <li key={source.url} className="max-w-full min-w-0">
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group/source inline-flex items-center gap-1.5 min-h-7 max-w-full px-2.5 py-1 rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/35 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/50 hover:border-emerald-300 dark:hover:border-emerald-700 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                        >
                          <span className="truncate font-medium text-emerald-900 dark:text-emerald-200 max-w-52 sm:max-w-60">
                            {label}
                          </span>
                          {showUrlSubtitle && (
                            <>
                              <span
                                aria-hidden="true"
                                className="text-emerald-500/70 dark:text-emerald-500/70 shrink-0"
                              >
                                ·
                              </span>
                              <span className="sr-only"> — </span>
                              <span className="truncate text-[0.68rem] text-emerald-700/80 dark:text-emerald-400/80 max-w-44">
                                {displayUrl}
                              </span>
                            </>
                          )}
                          <ExternalLink
                            className="h-3 w-3 shrink-0 text-emerald-600/80 dark:text-emerald-400/80 group-hover/source:translate-x-0.5 group-hover/source:-translate-y-0.5 transition-transform"
                            aria-hidden="true"
                          />
                          <span className="sr-only"> {ui.opensInNewTab}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}

            {/* Assistant Bubble Footer: Timestamp, Listen, & Copy Controls */}
            <div className="flex items-center justify-between gap-3 mt-2.5 pt-2 border-t border-border/80 dark:border-zinc-700 text-xs text-muted-foreground select-none">
              {timeString ? (
                <time
                  suppressHydrationWarning
                  className="text-[0.68rem] font-medium tracking-tight text-muted-foreground/75"
                >
                  {timeString}
                </time>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-1.5">
                {!isStreaming && onToggleSpeak && message.content.trim() && (() => {
                  const isBusy =
                    ttsStatus === "playing" || ttsStatus === "loading";
                  const showPaused = Boolean(ttsDisabledHint && !isBusy);
                  const activeHint = showPaused
                    ? ttsDisabledHint
                    : !isBusy
                      ? ttsTooltip
                      : null;
                  const showBackup = Boolean(
                    !showPaused && !isBusy && ttsUsingFallback && ttsTooltip,
                  );
                  return (
                    <QuotaHint
                      hint={activeHint}
                      tone={showPaused || showBackup ? "warning" : "neutral"}
                      placement="top"
                      align="end"
                    >
                      {({ tooltipId, showTouchHint }) => (
                        <button
                          type="button"
                          onClick={() => {
                            if (showPaused) {
                              showTouchHint();
                              return;
                            }
                            onToggleSpeak(message.id, message.content);
                          }}
                          aria-disabled={showPaused || undefined}
                          aria-describedby={activeHint ? tooltipId : undefined}
                          aria-pressed={showPaused ? undefined : ttsStatus === "playing"}
                          aria-label={
                            showPaused
                              ? ui.listenPausedAria
                              : ttsStatus === "loading"
                                ? ui.listenGeneratingAria
                                : ttsStatus === "playing"
                                  ? ui.listenStopAria
                                  : ttsTooltip
                                    ? `${ui.listenStartAria} — ${ttsTooltip}`
                                    : ui.listenStartAria
                          }
                          title={
                            activeHint
                              ? undefined
                              : ttsStatus === "loading"
                                ? ui.listenGeneratingTitle
                                : ui.listenStopTitle
                          }
                          className={cn(
                            "relative inline-flex items-center justify-center min-h-6 min-w-6 gap-1 px-2 py-1 rounded-md border transition-all text-[0.7rem] font-medium focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
                            showPaused
                              ? "border-amber-500/30 bg-amber-500/10 text-muted-foreground/60 cursor-not-allowed dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-zinc-500"
                              : isBusy
                                ? "bg-emerald-500/20 text-emerald-800 border-emerald-500/45 dark:bg-emerald-500/25 dark:text-emerald-200 dark:border-emerald-400/50 cursor-pointer active:scale-95"
                                : "border-transparent text-muted-foreground hover:bg-emerald-500/15 hover:text-emerald-700 hover:border-emerald-500/40 dark:text-zinc-400 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-300 dark:hover:border-emerald-400/50 cursor-pointer active:scale-95",
                          )}
                        >
                          {ttsStatus === "loading" ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : ttsStatus === "playing" ? (
                            <Square
                              className="h-3 w-3 fill-current"
                              aria-hidden="true"
                            />
                          ) : (
                            <Volume2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          {(showPaused || showBackup) && (
                            <span
                              className={cn(
                                "absolute -top-0.5 -right-0.5 size-1.5 rounded-full",
                                showPaused
                                  ? "bg-amber-500"
                                  : "bg-emerald-700 dark:bg-emerald-500",
                              )}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      )}
                    </QuotaHint>
                  );
                })()}

                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center justify-center min-h-6 min-w-6 gap-1 px-2 py-1 rounded-md border border-transparent text-muted-foreground hover:bg-emerald-500/15 hover:text-emerald-700 hover:border-emerald-500/40 dark:text-zinc-400 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-300 dark:hover:border-emerald-400/50 transition-all cursor-pointer text-[0.7rem] font-medium active:scale-95 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                  aria-label={copied ? ui.copiedAria : ui.copyResponse}
                  title={copied ? ui.copied : ui.copyResponse}
                >
                  {copied ? (
                    <Check
                      className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 stroke-[2.5]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="h-3.5 w-3.5 stroke-2" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
