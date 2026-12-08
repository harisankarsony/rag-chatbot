"use client";

import { cn } from "@/lib/utils";
import { useId, useState, type ReactNode } from "react";

interface QuotaHintProps {
  hint: string | null;
  placement?: "top" | "bottom";
  align?: "center" | "end";
  children: (args: {
    tooltipId: string | undefined;
    showTouchHint: () => void;
  }) => ReactNode;
}

/**
 * Accessible hover, focus-visible, and Escape-dismissible visual feedback tooltip
 * for rate-limited / paused controls using `aria-disabled="true"` (WCAG 1.4.13).
 */
export default function QuotaHint({
  hint,
  placement = "top",
  align = "center",
  children,
}: QuotaHintProps) {
  const generatedId = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (!hint) {
    return <>{children({ tooltipId: undefined, showTouchHint: () => {} })}</>;
  }

  const visible = !dismissed && (hovered || focused || pinned);
  const tooltipId = `quota-hint-${generatedId}`;

  return (
    <span
      className="relative inline-flex shrink-0"
      onPointerEnter={() => {
        setDismissed(false);
        setHovered(true);
      }}
      onPointerLeave={() => {
        setHovered(false);
        setPinned(false);
        setDismissed(false);
      }}
      onFocus={() => {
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
          setDismissed(false);
          setPinned((prev) => !prev);
        },
      })}

      <span
        id={tooltipId}
        role="tooltip"
        className={cn(
          "absolute z-40 w-max max-w-[15rem] rounded-xl border border-amber-500/35 bg-popover/95 px-2.5 py-1.5 text-[0.72rem] font-medium leading-snug text-popover-foreground shadow-lg backdrop-blur-md transition-all duration-150 select-none",
          "dark:border-amber-400/35 dark:bg-zinc-900/95 dark:text-zinc-100",
          placement === "top"
            ? "bottom-full mb-2"
            : "top-full mt-2",
          align === "end"
            ? "right-0"
            : "left-1/2 -translate-x-1/2",
          visible
            ? "visible opacity-100 scale-100 pointer-events-auto"
            : "invisible opacity-0 scale-95 pointer-events-none",
        )}
      >
        {hint}
      </span>
    </span>
  );
}
