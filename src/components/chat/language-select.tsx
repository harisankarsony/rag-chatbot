"use client";

import { SUPPORTED_LANGUAGES } from "@/lib/languages";
import { Globe } from "lucide-react";

interface LanguageSelectProps {
  value: string;
  label?: string;
}

/**
 * Read-only status pill displaying the active or auto-detected response language.
 * Renders all 13 labels CSS-gated by `html[data-chat-lang]` so SSR and saved-preference
 * reloads never flash "Auto" before hydration completes.
 */
export default function LanguageSelect({
  value,
  label = "Response language",
}: LanguageSelectProps) {
  const activeOption =
    SUPPORTED_LANGUAGES.find((lang) => lang.id === value) ??
    SUPPORTED_LANGUAGES[0];
  const desktopLabel =
    activeOption.id === "auto"
      ? activeOption.label
      : activeOption.label === activeOption.nativeLabel
        ? activeOption.label
        : `${activeOption.nativeLabel} (${activeOption.label})`;

  return (
    <div
      role="status"
      aria-label={`${label}: ${desktopLabel}`}
      title={`${label}: ${desktopLabel}`}
      className="inline-flex items-center gap-1.5 h-9 sm:h-auto sm:min-h-8 max-w-[9.5rem] sm:max-w-[12.5rem] px-2.5 sm:px-3 sm:py-1 rounded-full border border-border/80 bg-card/70 text-xs font-medium text-foreground/90 dark:border-zinc-700/80 dark:bg-zinc-800/60 dark:text-zinc-200 shadow-xs select-none shrink-0"
    >
      <Globe
        className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
        aria-hidden="true"
      />
      <span className="sm:hidden truncate">
        {SUPPORTED_LANGUAGES.map((lang) => (
          <span
            key={lang.id}
            data-lang-opt={lang.id}
            className="lang-pill-opt"
          >
            {lang.id === "auto" ? "Auto" : lang.nativeLabel}
          </span>
        ))}
      </span>
      <span className="hidden sm:inline truncate">
        {SUPPORTED_LANGUAGES.map((lang) => (
          <span
            key={lang.id}
            data-lang-opt={lang.id}
            className="lang-pill-opt"
          >
            {lang.id === "auto"
              ? lang.label
              : lang.label === lang.nativeLabel
                ? lang.label
                : `${lang.nativeLabel} (${lang.label})`}
          </span>
        ))}
      </span>
    </div>
  );
}
