"use client";

import { SUPPORTED_LANGUAGES } from "@/lib/languages";
import { Globe } from "lucide-react";

interface LanguageSelectProps {
  value: string;
  onChange: (languageId: string) => void;
  disabled?: boolean;
}

export default function LanguageSelect({
  value,
  onChange,
  disabled = false,
}: LanguageSelectProps) {
  return (
    <div className="relative inline-flex items-center">
      <label htmlFor="chat-response-language" className="sr-only">
        Response language
      </label>
      <Globe
        className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
        aria-hidden="true"
      />
      <select
        id="chat-response-language"
        name="language"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-9 lg:min-h-8 max-w-[7rem] sm:max-w-[10.5rem] truncate pl-8 pr-2.5 py-1 rounded-full border border-border/80 bg-card/70 text-base sm:text-xs font-medium text-foreground/90 hover:bg-emerald-500/15 hover:text-emerald-700 hover:border-emerald-500/40 dark:border-zinc-700/80 dark:bg-zinc-800/60 dark:text-zinc-200 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-300 dark:hover:border-emerald-400/50 transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option
            key={lang.id}
            value={lang.id}
            className="bg-card text-foreground"
          >
            {lang.id === "auto" || lang.label === lang.nativeLabel
              ? lang.label
              : `${lang.nativeLabel} (${lang.label})`}
          </option>
        ))}
      </select>
    </div>
  );
}
