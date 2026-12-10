"use client";

import { cn } from "@/lib/utils";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

interface QuotaHintProps {
  hint: string | null;
  tone?: "neutral" | "info" | "warning";
  placement?: "top" | "bottom";
  align?: "center" | "end";
  children: (args: {
    tooltipId: string | undefined;
    showTouchHint: () => void;
  }) => ReactNode;
}

/**
 * Accessible hover, focus-visible, and Escape-dismissible tooltip
 * for active (`neutral`) or fallback/paused (`warning`) controls (WCAG 1.4.13).
 */
export default function QuotaHint({
  hint,
  tone = "warning",
  placement = "top",
  align = "center",
  children,
}: QuotaHintProps) {
  const generatedId = useId();
  const containerRef = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!pinned) return;
    const handleOutside = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node | null)
      ) {
        setPinned(false);
        setHovered(false);
        setFocused(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [pinned]);

  const visible = Boolean(hint) && !dismissed && (hovered || focused || pinned);
  const tooltipId = hint ? `quota-hint-${generatedId}` : undefined;
  const isAmber = tone === "warning" || tone === "info";

  return (
    <span
      ref={containerRef}
      className="relative inline-flex shrink-0"
      onPointerEnter={(e) => {
        if (e.pointerType === "touch") return;
        setDismissed(false);
        setHovered(true);
      }}
      onPointerLeave={() => {
        setHovered(false);
        setFocused(false);
        setPinned(false);
        setDismissed(false);
      }}
      onFocus={(e) => {
        if (
          e.target instanceof HTMLElement &&
          !e.target.matches(":focus-visible")
        ) {
          return;
        }
        setDismissed(false);
        setFocused(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocused(false);
          setPinned(false);
          setDismissed(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && visible) {
          e.stopPropagation();
          setDismissed(true);
          setPinned(false);
        }
      }}
    >
      {children({
        tooltipId,
        showTouchHint: () => {
          if (!hint) return;
          setDismissed(false);
          setPinned((prev) => !prev);
        },
      })}

      {hint && (
        <span
          id={tooltipId}
          role="tooltip"
          className={cn(
            "absolute z-40 w-max max-w-[16rem] rounded-xl border bg-popover/95 px-2.5 py-1.5 text-[0.72rem] font-medium leading-snug shadow-lg backdrop-blur-md transition-all duration-150 select-none",
            isAmber
              ? "border-amber-500/45 text-amber-700 dark:border-amber-400/45 dark:bg-zinc-900/95 dark:text-amber-300"
              : "border-border/80 text-popover-foreground dark:border-zinc-700/80 dark:bg-zinc-900/95 dark:text-zinc-100",
            placement === "top" ? "bottom-full mb-2" : "top-full mt-2",
            align === "end" ? "right-0" : "left-1/2 -translate-x-1/2",
            visible
              ? "visible opacity-100 scale-100 pointer-events-auto"
              : "invisible opacity-0 scale-95 pointer-events-none",
          )}
        >
          {hint}
        </span>
      )}
    </span>
  );
}
