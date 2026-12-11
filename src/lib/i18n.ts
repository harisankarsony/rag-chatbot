/**
 * Localized UI strings, starter prompts, quota tooltips, and mapped error messages
 * for all 12 supported languages (plus English base fallback).
 */

export interface SuggestedPromptItem {
  icon: string;
  title: string;
  description: string;
  prompt: string;
}

export interface UiStrings {
  brandName: string;
  backToHome: string;
  headerBadge: string;
  headerContentPrefix: string;
  headerUnofficialDemo: string;
  responseLanguageLabel: string;
  toggleTheme: string;
  muteAutoVoice: string;
  enableAutoVoice: string;
  voiceRepliesPausedAria: string;
  voiceRepliesFeature: string;
  chatFeature: string;
  voiceInputFeature: string;
  retry: string;
  dismissError: string;
  ttsPlayError: string;
  ttsDeviceError: string;
  ttsRetryNotice: string;
  networkLostError: string;
  genericError: string;
  heroTitle: string;
  heroSubtitleBefore: string;
  heroDisclaimer: string;
  suggestedPrompts: [
    SuggestedPromptItem,
    SuggestedPromptItem,
    SuggestedPromptItem,
    SuggestedPromptItem,
  ];
  scrollToTop: string;
  placeholderIdle: string;
  placeholderIdleMobile: string;
  placeholderRecording: string;
  placeholderRecordingMobile: string;
  placeholderTranscribing: string;
  placeholderTranscribingMobile: string;
  clearInput: string;
  micHttpsHint: string;
  micUnsupportedHint: string;
  micBlockedAria: string;
  micRecordingAria: string;
  micRecordingTitle: string;
  micTranscribingAria: string;
  micTranscribingTitle: string;
  micStartAria: string;
  stopGenerating: string;
  sendBlockedAria: string;
  sendVoiceNow: string;
  sendMessage: string;
  developedBy: string;
  voiceTranscriptionFailed: string;
  voiceNoSpeech: string;
  voiceConnectionRetry: string;
  voiceRecordingFailed: string;
  voiceTooShort: string;
  micPermDenied: string;
  micNotFound: string;
  micBusy: string;
  micUnavailable: string;
  generatingResponse: string;
  interruptedNotice: string;
  sources: string;
  opensInNewTab: string;
  copyMessage: string;
  copyResponse: string;
  copied: string;
  copiedAria: string;
  listenPausedAria: string;
  listenGeneratingAria: string;
  listenGeneratingTitle: string;
  listenStopAria: string;
  listenStopTitle: string;
  listenStartAria: string;
  resetTitle: string;
  resetDescription: string;
  resetCancel: string;
  resetConfirm: string;
  usingModel: string;
  usingFallbackModel: string;
  quotaDisabledToday: string;
  quotaDisabledWait: string;
  chatInterruptedError: string;
  chatServiceBusyError: string;
  chatGenerateFailedError: string;
  chatSafetyBlockedError: string;
  chatBadRequestError: string;
  chatEmptyQuestionError: string;
  chatMessageTooLongError: string;
  serviceUnconfiguredError: string;
  rateLimitWaitSecondsError: string;
  rateLimitSoonError: string;
  rateLimitDailyError: string;
  voiceAudioTooLargeError: string;
  voiceUnsupportedFormatError: string;
}

export const EN_STRINGS: UiStrings = {
  brandName: "Netra",
  backToHome: "Back to home",
  headerBadge: "Ayurvedic Guide",
  headerContentPrefix: "Content from",
  headerUnofficialDemo: "Unofficial Demo",
  responseLanguageLabel: "Response language",
  toggleTheme: "Toggle theme",
  muteAutoVoice: "Mute auto voice replies",
  enableAutoVoice: "Enable auto voice replies",
  voiceRepliesPausedAria:
    "Auto voice replies temporarily unavailable due to high traffic",
  voiceRepliesFeature: "Voice replies",
  chatFeature: "Chat",
  voiceInputFeature: "Voice input",
  retry: "Retry",
  dismissError: "Dismiss error",
  ttsPlayError: "Could not generate speech for this message.",
  ttsDeviceError: "Audio playback failed on this device.",
  ttsRetryNotice:
    "Unable to play audio. Check your connection or tap Listen again.",
  networkLostError:
    "Network connection lost. Please check your internet connection and retry.",
  genericError: "An error occurred. Please retry.",
  heroTitle: "Meet Netra",
  heroSubtitleBefore:
    "Your Ayurvedic Netra Chikitsa (eye care) guide for treatments, products, and hospital heritage from",
  heroDisclaimer:
    "Independent RAG learning project · Not officially affiliated with Sreedhareeyam",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "Ayurvedic Eye Care",
      description: "Netra Tarpana & ocular treatments",
      prompt:
        "What specialized Ayurvedic eye treatments does Sreedhareeyam offer for vision care and eye strain?",
    },
    {
      icon: "🌿",
      title: "Sunetra Herbal Eye Drops",
      description: "Botanical formulation for daily clarity",
      prompt:
        "What are the ingredients and benefits of Sreedhareeyam Sunetra herbal eye drops?",
    },
    {
      icon: "🏥",
      title: "Hospital & Heritage",
      description: "Koothattukulam & Nelliakkattu Mana",
      prompt:
        "Tell me about Sreedhareeyam Ayurvedic Eye Hospital's background, location in Kerala, and ancestral heritage.",
    },
    {
      icon: "🩺",
      title: "Chronic Eye Conditions",
      description: "Diabetic retinopathy & glaucoma care",
      prompt:
        "How does Sreedhareeyam manage conditions like diabetic retinopathy, glaucoma, and macular degeneration?",
    },
  ],
  scrollToTop: "Scroll to top",
  placeholderIdle: "Ask Netra about eye care & treatments...",
  placeholderIdleMobile: "Ask about eye care...",
  placeholderRecording: "Listening... pause to auto-send or tap send",
  placeholderRecordingMobile: "Listening...",
  placeholderTranscribing: "Transcribing voice input...",
  placeholderTranscribingMobile: "Transcribing...",
  clearInput: "Clear input",
  micHttpsHint: "Voice input requires HTTPS (or localhost).",
  micUnsupportedHint: "Voice input is not supported in this browser.",
  micBlockedAria: "Voice input temporarily unavailable due to high traffic",
  micRecordingAria: "Listening — tap to cancel voice input",
  micRecordingTitle: "Listening... auto-sends on pause (tap mic to cancel)",
  micTranscribingAria: "Transcribing voice input",
  micTranscribingTitle: "Transcribing...",
  micStartAria: "Start voice input",
  stopGenerating: "Stop generating response",
  sendBlockedAria: "Sending temporarily paused due to high traffic",
  sendVoiceNow: "Send voice message now",
  sendMessage: "Send message",
  developedBy: "Developed by",
  voiceTranscriptionFailed: "Voice transcription failed. Please try again.",
  voiceNoSpeech: "No speech detected. Please speak clearly and try again.",
  voiceConnectionRetry:
    "Could not transcribe audio. Please check your connection and retry.",
  voiceRecordingFailed: "Recording failed. Please try again.",
  voiceTooShort: "Recorded audio was too short. Speak clearly or try again.",
  micPermDenied:
    "Microphone permission denied. Please allow microphone access in your browser settings.",
  micNotFound: "No microphone was found on this device.",
  micBusy: "Microphone is currently busy or unavailable.",
  micUnavailable: "Unable to start voice recording on this browser.",
  generatingResponse: "Generating response...",
  interruptedNotice:
    "Response interrupted before completion — use Retry below.",
  sources: "Sources",
  opensInNewTab: "(opens in new tab)",
  copyMessage: "Copy message",
  copyResponse: "Copy response",
  copied: "Copied!",
  copiedAria: "Copied to clipboard",
  listenPausedAria: "Listen temporarily unavailable due to high traffic",
  listenGeneratingAria: "Generating audio",
  listenGeneratingTitle: "Generating audio...",
  listenStopAria: "Stop audio playback",
  listenStopTitle: "Stop listening",
  listenStartAria: "Listen to response",
  resetTitle: "Delete chat and start over?",
  resetDescription:
    "Going back will permanently delete your current chat messages and history, and return you to a fresh conversation.",
  resetCancel: "Cancel",
  resetConfirm: "Delete & Start Over",
  usingModel: "Using {model}.",
  usingFallbackModel:
    "Temporarily using {model} due to high traffic.",
  quotaDisabledToday:
    "This feature is temporarily disabled due to high traffic.",
  quotaDisabledWait:
    "This feature is temporarily disabled due to high traffic (try again in {wait}).",
  chatInterruptedError:
    "The AI response connection was interrupted before finishing. Please retry.",
  chatServiceBusyError:
    "The AI service connection was temporarily interrupted or busy. Please try again.",
  chatGenerateFailedError:
    "Something went wrong while generating your response. Please retry.",
  chatSafetyBlockedError:
    "Response stopped early by safety filters. Please try rephrasing your question.",
  chatBadRequestError:
    "That request could not be processed. Please rephrase your question and try again.",
  chatEmptyQuestionError: "Please enter a question before sending.",
  chatMessageTooLongError:
    "Your message is too long. Please shorten your question and retry.",
  serviceUnconfiguredError:
    "The assistant service is currently unavailable due to server configuration.",
  rateLimitWaitSecondsError:
    "Rate limit reached due to high traffic — please wait {wait} and try again.",
  rateLimitSoonError:
    "Rate limit reached — too many requests right now. Please wait a few seconds and retry.",
  rateLimitDailyError:
    "Daily quota reached due to high traffic — please check back later.",
  voiceAudioTooLargeError:
    "Audio recording is too large. Please keep voice clips under 10 MB.",
  voiceUnsupportedFormatError:
    "Unsupported audio format. Please try another browser or microphone.",
};

const loadedLocaleCache = new Map<string, UiStrings>();

export function getUiStrings(
  languageId?: string | null,
  loadedLocales?: Partial<Record<string, UiStrings>>,
): UiStrings {
  const key = languageId?.trim().toLowerCase() ?? "en";
  if (!key || key === "en" || key === "auto") {
    return EN_STRINGS;
  }
  return loadedLocales?.[key] ?? loadedLocaleCache.get(key) ?? EN_STRINGS;
}

/**
 * Dynamically imports non-English translations so the initial bundle stays lightweight.
 */
export async function loadUiStrings(
  languageId?: string | null,
): Promise<UiStrings> {
  const key = languageId?.trim().toLowerCase() ?? "en";
  if (!key || key === "en" || key === "auto") {
    return EN_STRINGS;
  }
  const cached = loadedLocaleCache.get(key);
  if (cached) return cached;

  const { EXTRA_UI_STRINGS } = await import("@/lib/i18n-locales");
  const resolved = EXTRA_UI_STRINGS[key] ?? EN_STRINGS;
  loadedLocaleCache.set(key, resolved);
  return resolved;
}
