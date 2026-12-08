/**
 * Multilingual configuration shared by UI controls, RAG query translation,
 * transcription hints, and assistant response prompting.
 */

export interface LanguageOption {
  id: string;
  label: string;
  nativeLabel: string;
  promptName: string;
  /** BCP-47 hint passed to gemini-3.5-transcribe when supported; omitted for auto-detect. */
  transcribeCode?: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  {
    id: "auto",
    label: "Auto-detect",
    nativeLabel: "Auto",
    promptName: "Auto-detect",
  },
  {
    id: "en",
    label: "English",
    nativeLabel: "English",
    promptName: "English",
    transcribeCode: "en-IN",
  },
  {
    id: "ml",
    label: "Malayalam",
    nativeLabel: "മലയാളം",
    promptName: "Malayalam",
    transcribeCode: "ml-IN",
  },
  {
    id: "hi",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    promptName: "Hindi",
    transcribeCode: "hi-IN",
  },
  {
    id: "ta",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    promptName: "Tamil",
    // Auto-detected by gemini-3.5-transcribe when omitted
  },
  {
    id: "kn",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    promptName: "Kannada",
    transcribeCode: "kn-IN",
  },
  {
    id: "te",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    promptName: "Telugu",
    transcribeCode: "te-IN",
  },
  {
    id: "mr",
    label: "Marathi",
    nativeLabel: "मराठी",
    promptName: "Marathi",
    transcribeCode: "mr-IN",
  },
  {
    id: "bn",
    label: "Bengali",
    nativeLabel: "বাংলা",
    promptName: "Bengali",
    transcribeCode: "bn-IN",
  },
  {
    id: "gu",
    label: "Gujarati",
    nativeLabel: "ગુજરાતી",
    promptName: "Gujarati",
    transcribeCode: "gu-IN",
  },
  {
    id: "ar",
    label: "Arabic",
    nativeLabel: "العربية",
    promptName: "Arabic",
    transcribeCode: "ar-EG",
  },
  {
    id: "es",
    label: "Spanish",
    nativeLabel: "Español",
    promptName: "Spanish",
    transcribeCode: "es-US",
  },
  {
    id: "fr",
    label: "French",
    nativeLabel: "Français",
    promptName: "French",
    transcribeCode: "fr-FR",
  },
] as const;

export const DEFAULT_LANGUAGE_ID = "auto";

export function getLanguageOption(id?: string | null): LanguageOption {
  if (!id) return SUPPORTED_LANGUAGES[0];
  const normalized = id.trim().toLowerCase();
  return (
    SUPPORTED_LANGUAGES.find(
      (lang) =>
        lang.id === normalized ||
        lang.transcribeCode?.toLowerCase() === normalized,
    ) ?? SUPPORTED_LANGUAGES[0]
  );
}
