/**
 * Text sanitization helpers for Text-to-Speech (TTS).
 * Strips Markdown formatting and raw URLs so spoken narration sounds natural.
 */

const MAX_TTS_CHARS = 3_500;

export function stripMarkdownForSpeech(markdown: string): string {
  return (
    markdown
      // Remove fenced code blocks completely or keep inner text cleanly
      .replace(/```[\s\S]*?```/g, " ")
      // Inline code -> plain text
      .replace(/`([^`]+)`/g, "$1")
      // Markdown images ![alt](url) -> alt
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
      // Markdown links [label](url) -> label (unless label is literally a raw URL)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/gi, (_, label: string) =>
        /^https?:\/\//i.test(label.trim()) ? "the official website" : label,
      )
      // Bare URLs -> readable domain name without protocol/slashes
      .replace(/https?:\/\/(?:www\.)?([^/\s)]+)[^\s)]*/gi, "$1")
      // Headings / blockquotes / horizontal rules / list bullets
      .replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/^\s{0,3}>\s?/gm, "")
      .replace(/^\s*[-*_]{3,}\s*$/gm, "")
      .replace(/^\s*[-*+]\s+/gm, "")
      .replace(/^\s*\d+\.\s+/gm, "")
      // Markdown table separator lines (|---|---|)
      .replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/gm, "")
      // Table pipes -> natural pauses
      .replace(/\|/g, ", ")
      // Bold, italic, strikethrough markers (preserving underscores inside identifiers)
      .replace(/(\*\*|__)(.*?)\1/g, "$2")
      .replace(/~~(.*?)~~/g, "$1")
      .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|[.,!?;:]|$)/g, "$1$2")
      // Strip decorative emojis/symbols while keeping Unicode letters/punctuation across scripts
      .replace(/[\u{1F300}-\u{1FAFF}]/gu, "")
      // Clean repeated commas/ellipses/spaces/newlines (prevent dramatic hesitations)
      .replace(/\.{3,}|…+/g, ".")
      .replace(/\s*,\s*(?:,\s*)+/g, ", ")
      .replace(/([^\s.!?।؟:;,\n])\s*\n+/g, "$1. ")
      .replace(/\n+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim()
  );
}

export function truncateForSpeech(
  text: string,
  maxChars: number = MAX_TTS_CHARS,
): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) return cleaned;

  const slice = cleaned.slice(0, maxChars);
  const lastSentenceEnd = Math.max(
    slice.lastIndexOf("."),
    slice.lastIndexOf("।"),
    slice.lastIndexOf("؟"),
    slice.lastIndexOf("!"),
    slice.lastIndexOf("?"),
  );

  if (lastSentenceEnd > maxChars * 0.5) {
    return slice.slice(0, lastSentenceEnd + 1).trim();
  }

  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > 0 ? slice.slice(0, lastSpace) : slice).trim();
}
