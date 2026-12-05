// Phase 1 — D4: Polish — Modern Tech Minimalist Floating Input Dock

"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowRight, Square, X } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";

interface ChatInputProps {
  onSend: (message: string) => void;
  onStop?: () => void;
  isLoading?: boolean;
  value?: string;
  onChange?: (val: string) => void;
}

export default function ChatInput({
  onSend,
  onStop,
  isLoading = false,
  value: controlledValue,
  onChange: controlledOnChange,
}: ChatInputProps) {
  const [internalValue, setInternalValue] = useState("");
  const isControlled = controlledValue !== undefined;
  const value = isControlled ? controlledValue : internalValue;

  const setValue = (val: string) => {
    if (isControlled) {
      controlledOnChange?.(val);
    } else {
      setInternalValue(val);
    }
  };

  const inputRef = useRef<HTMLInputElement>(null);
  const prevLoadingRef = useRef(isLoading);

  // Auto-focus input field after AI response or error completes (desktop only)
  useEffect(() => {
    const wasLoading = prevLoadingRef.current;
    prevLoadingRef.current = isLoading;

    if (wasLoading && !isLoading) {
      const isTouchMobile =
        window.matchMedia("(pointer: coarse)").matches ||
        window.innerWidth < 768;

      if (!isTouchMobile) {
        const timer = setTimeout(() => {
          inputRef.current?.focus();
        }, 50);
        return () => clearTimeout(timer);
      }
    }
  }, [isLoading]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || isLoading) return;
    onSend(trimmed);
    setValue("");
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 pb-5 lg:pb-7 pt-3 backdrop-blur-md bg-background-overlay border-t border-border/50">
      <form
        onSubmit={handleSubmit}
        onClick={(e) => {
          if (
            (e.target as HTMLElement).tagName !== "BUTTON" &&
            !(e.target as HTMLElement).closest("button")
          ) {
            inputRef.current?.focus();
          }
        }}
        className="relative flex items-center gap-2 rounded-2xl border-2 border-emerald-500/35 dark:border-emerald-400/35 bg-emerald-50/80 dark:bg-[#15231d] px-3.5 sm:px-4 py-2.5 lg:py-1.5 shadow-md shadow-emerald-500/5 dark:shadow-black/40 hover:border-emerald-500/50 dark:hover:border-emerald-400/50 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 focus-within:ring-4 focus-within:ring-emerald-500/20 focus-within:shadow-lg focus-within:shadow-emerald-500/10 transition-all duration-300 ease-out"
      >
        <Input
          id="chat-input"
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Ask about hospital and treatments..."
          disabled={isLoading}
          className="flex-1 border-0 bg-transparent dark:bg-transparent disabled:bg-transparent dark:disabled:bg-transparent px-1 py-1 text-base font-medium placeholder:font-normal shadow-none focus-visible:ring-0 placeholder:text-muted-foreground/70 caret-emerald-500 dark:caret-emerald-400"
        />
        <div
          className={`flex items-center justify-center overflow-hidden transition-all duration-300 ease-in-out ${
            value
              ? "w-8.5 lg:w-7 opacity-100 scale-100 rotate-0"
              : "w-0 opacity-0 scale-50 -rotate-90"
          }`}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            tabIndex={value ? 0 : -1}
            onMouseDown={(e) => {
              // Prevent click from stealing focus on desktop
              e.preventDefault();
            }}
            onClick={() => {
              setValue("");
              const isDesktop =
                typeof window !== "undefined" &&
                !window.matchMedia("(pointer: coarse)").matches &&
                window.innerWidth >= 1024;

              if (isDesktop) {
                inputRef.current?.focus();
              }
            }}
            className="size-8 lg:size-7 rounded-full border border-transparent text-muted-foreground hover:bg-emerald-500/20 hover:text-emerald-800 hover:border-emerald-500/40 dark:text-zinc-400 dark:hover:bg-emerald-500/25 dark:hover:text-emerald-200 dark:hover:border-emerald-400/50 transition-all shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            aria-label="Clear input"
            title="Clear input"
          >
            <X className="size-5 lg:size-4 stroke-[2.25]" aria-hidden="true" />
          </Button>
        </div>
        {isLoading && onStop ? (
          <Button
            type="button"
            size="icon"
            onClick={onStop}
            className="h-9 w-9 lg:h-8 lg:w-8 rounded-xl border border-red-800/40 bg-red-700 text-white hover:bg-red-800 hover:border-red-900/60 hover:text-white hover:shadow-md hover:shadow-red-950/20 dark:border-red-700/60 dark:bg-red-800 dark:text-white dark:hover:bg-red-600 dark:hover:border-red-500 dark:hover:text-white dark:hover:shadow-md dark:hover:shadow-red-950/50 transition-all shrink-0 cursor-pointer shadow-xs focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            aria-label="Stop generating response"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon"
            disabled={!value.trim()}
            className="h-9 w-9 lg:h-8 lg:w-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-zinc-950 transition-all shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed shadow-xs focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            aria-label="Send message"
            title="Send message"
          >
            <ArrowRight className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          </Button>
        )}
      </form>
      <p className="mt-3 text-center text-xs text-muted-foreground/60 tracking-tight">
        Developed by{" "}
        <a
          href="https://github.com/harisankarsony"
          target="_blank"
          rel="noopener noreferrer"
          className="cursor-pointer underline underline-offset-2 hover:text-emerald-600 dark:hover:text-emerald-400 transition-none hover:transition-colors hover:duration-150"
        >
          harisankarsony
        </a>
      </p>
    </div>
  );
}
