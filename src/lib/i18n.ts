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
  placeholderRecording: string;
  placeholderTranscribing: string;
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

const EN_STRINGS: UiStrings = {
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
  placeholderRecording: "Listening... pause to auto-send or tap send",
  placeholderTranscribing: "Transcribing voice input...",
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

const ML_STRINGS: UiStrings = {
  brandName: "നേത്ര",
  backToHome: "ഹോമിലേക്ക് മടങ്ങുക",
  headerBadge: "ആയുർവേദ സഹായി",
  headerContentPrefix: "വിവരങ്ങൾ:",
  headerUnofficialDemo: "അനൗദ്യോഗിക ഡെമോ",
  responseLanguageLabel: "പ്രതികരണ ഭാഷ",
  toggleTheme: "തീം മാറ്റുക",
  muteAutoVoice: "ഓട്ടോ വോയ്‌സ് മ്യൂട്ട് ചെയ്യുക",
  enableAutoVoice: "ഓട്ടോ വോയ്‌സ് ഓണാക്കുക",
  voiceRepliesPausedAria:
    "അമിത തിരക്ക് കാരണം ഓട്ടോ വോയ്‌സ് താൽക്കാലികമായി ലഭ്യമല്ല",
  voiceRepliesFeature: "വോയ്‌സ് മറുപടി",
  chatFeature: "ചാറ്റ്",
  voiceInputFeature: "വോയ്‌സ് ഇൻപുട്ട്",
  retry: "വീണ്ടും ശ്രമിക്കുക",
  dismissError: "പിശക് അടയ്ക്കുക",
  ttsPlayError: "ഈ സന്ദേശത്തിനായി ശബ്ദം തയ്യാറാക്കാനായില്ല.",
  ttsDeviceError: "ഈ ഉപകരണത്തിൽ ഓഡിയോ പ്ലേ ചെയ്യാനായില്ല.",
  ttsRetryNotice: "ഓഡിയോ പ്ലേ ചെയ്യാനായില്ല. ഇന്റർനെറ്റ് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.",
  networkLostError: "നെറ്റ്‌വർക്ക് ബന്ധം നഷ്ടപ്പെട്ടു. വീണ്ടും ശ്രമിക്കുക.",
  genericError: "ഒരു പിശക് സംഭവിച്ചു. ദയവായി വീണ്ടും ശ്രമിക്കുക.",
  heroTitle: "നേത്രയെ പരിചയപ്പെടൂ",
  heroSubtitleBefore:
    "ആയുർവേദ നേത്ര ചികിത്സ, ഉൽപ്പന്നങ്ങൾ, ആശുപത്രി പാരമ്പര്യം എന്നിവയ്ക്കുള്ള നിങ്ങളുടെ സഹായി — വിവരങ്ങൾ:",
  heroDisclaimer:
    "സ്വതന്ത്ര RAG പഠന പ്രോജക്റ്റ് · ശ്രീധരീയവുമായി ഔദ്യോഗിക ബന്ധമില്ല",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "ആയുർവേദ നേത്ര ചികിത്സ",
      description: "നേത്ര തർപ്പണവും നേത്ര ചികിത്സകളും",
      prompt:
        "കാഴ്ച സംരക്ഷണത്തിനും കണ്ണിന്റെ ക്ഷീണത്തിനും ശ്രീധരീയം നൽകുന്ന പ്രത്യേക ആയുർവേദ നേത്ര ചികിത്സകൾ എന്തൊക്കെയാണ്?",
    },
    {
      icon: "🌿",
      title: "സുനേത്ര ഹെർബൽ ഐ ഡ്രോപ്പ്സ്",
      description: "നിത്യേനയുള്ള നേത്ര സംരക്ഷണത്തിന്",
      prompt:
        "ശ്രീധരീയം സുനേത്ര ഹെർബൽ ഐ ഡ്രോപ്പ്സിന്റെ ചേരുവകളും ഗുണങ്ങളും എന്തൊക്കെയാണ്?",
    },
    {
      icon: "🏥",
      title: "ആശുപത്രിയും പാരമ്പര്യവും",
      description: "കൂത്താട്ടുകുളവും നെല്ലിയക്കാട്ട് മനയും",
      prompt:
        "ശ്രീധരീയം ആയുർവേദ നേത്ര ആശുപത്രിയുടെ പശ്ചാത്തലം, കേരളത്തിലെ സ്ഥാനം, പാരമ്പര്യം എന്നിവയെക്കുറിച്ച് പറയൂ.",
    },
    {
      icon: "🩺",
      title: "ദീർഘകാല നേത്രരോഗങ്ങൾ",
      description: "ഡയബറ്റിക് റെറ്റിനോപ്പതിയും ഗ്ലോക്കോമയും",
      prompt:
        "ഡയബറ്റിക് റെറ്റിനോപ്പതി, ഗ്ലോക്കോമ, മാക്കുലാർ ഡീജനറേഷൻ എന്നിവ ശ്രീധരീയം എങ്ങനെയാണ് ചികിത്സിക്കുന്നത്?",
    },
  ],
  scrollToTop: "മുകളിലേക്ക് പോകുക",
  placeholderIdle: "നേത്ര ചികിത്സകളെക്കുറിച്ച് നേത്രയോട് ചോദിക്കൂ...",
  placeholderRecording: "കേൾക്കുന്നു... നിർത്തുമ്പോൾ അയക്കും അല്ലെങ്കിൽ സെൻഡ് അമർത്തൂ",
  placeholderTranscribing: "ശബ്ദം എഴുത്തിലാക്കുന്നു...",
  clearInput: "മായ്ക്കുക",
  micHttpsHint: "വോയ്‌സ് ഇൻപുട്ടിന് HTTPS (അല്ലെങ്കിൽ localhost) ആവശ്യമാണ്.",
  micUnsupportedHint: "ഈ ബ്രൗസറിൽ വോയ്‌സ് ഇൻപുട്ട് പിന്തുണയ്ക്കുന്നില്ല.",
  micBlockedAria: "തിരക്ക് കാരണം വോയ്‌സ് ഇൻപുട്ട് താൽക്കാലികമായി നിർത്തിവച്ചിരിക്കുന്നു",
  micRecordingAria: "കേൾക്കുന്നു — റദ്ദാക്കാൻ മൈക്ക് ടാപ്പ് ചെയ്യുക",
  micRecordingTitle: "കേൾക്കുന്നു... നിർത്തുമ്പോൾ അയക്കും",
  micTranscribingAria: "ശബ്ദം എഴുത്തിലാക്കുന്നു",
  micTranscribingTitle: "പകർത്തിയെഴുതുന്നു...",
  micStartAria: "വോയ്‌സ് ഇൻപുട്ട് തുടങ്ങുക",
  stopGenerating: "നിർത്തുക",
  sendBlockedAria: "തിരക്ക് കാരണം സന്ദേശമയക്കൽ താൽക്കാലികമായി നിർത്തിവച്ചിരിക്കുന്നു",
  sendVoiceNow: "വോയ്‌സ് സന്ദേശം ഇപ്പോൾ അയക്കുക",
  sendMessage: "സന്ദേശം അയക്കുക",
  developedBy: "നിർമ്മിച്ചത്:",
  voiceTranscriptionFailed: "ശബ്ദം എഴുതാനായില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.",
  voiceNoSpeech: "ശബ്ദമൊന്നും കേട്ടില്ല. വ്യക്തമായി സംസാരിച്ച് വീണ്ടും ശ്രമിക്കുക.",
  voiceConnectionRetry: "ഓഡിയോ പകർത്തിയെഴുതാനായില്ല. കണക്ഷൻ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.",
  voiceRecordingFailed: "റെക്കോർഡിംഗ് പരാജയപ്പെട്ടു. വീണ്ടും ശ്രമിക്കുക.",
  voiceTooShort: "റെക്കോർഡ് ചെയ്ത ശബ്ദം വളരെ കുറവായിരുന്നു. വീണ്ടും ശ്രമിക്കുക.",
  micPermDenied: "മൈക്രോഫോൺ അനുമതി നിഷേധിച്ചു. ബ്രൗസർ സെറ്റിംഗ്സിൽ അനുമതി നൽകുക.",
  micNotFound: "ഈ ഉപകരണത്തിൽ മൈക്രോഫോൺ കണ്ടെത്തിയില്ല.",
  micBusy: "മൈക്രോഫോൺ ഇപ്പോൾ ഉപയോഗത്തിലാണ്.",
  micUnavailable: "ഈ ബ്രൗസറിൽ വോയ്‌സ് റെക്കോർഡിംഗ് തുടങ്ങാനായില്ല.",
  generatingResponse: "മറുപടി തയ്യാറാക്കുന്നു...",
  interruptedNotice: "മറുപടി പൂർത്തിയാകുന്നതിന് മുമ്പ് തടസ്സപ്പെട്ടു — താഴെ Retry അമർത്തുക.",
  sources: "ഉറവിടങ്ങൾ",
  opensInNewTab: "(പുതിയ ടാബിൽ തുറക്കും)",
  copyMessage: "സന്ദേശം പകർത്തുക",
  copyResponse: "മറുപടി പകർത്തുക",
  copied: "പകർത്തി!",
  copiedAria: "ക്ലിപ്പ്ബോർഡിലേക്ക് പകർത്തി",
  listenPausedAria: "തിരക്ക് കാരണം ശബ്ദം കേൾക്കൽ താൽക്കാലികമായി ലഭ്യമല്ല",
  listenGeneratingAria: "ശബ്ദം തയ്യാറാക്കുന്നു",
  listenGeneratingTitle: "ശബ്ദം തയ്യാറാക്കുന്നു...",
  listenStopAria: "ശബ്ദം നിർത്തുക",
  listenStopTitle: "നിർത്തുക",
  listenStartAria: "മറുപടി കേൾക്കുക",
  resetTitle: "ചാറ്റ് മായ്ച്ച് പുതുതായി തുടങ്ങണോ?",
  resetDescription: "തിരികെ പോകുന്നത് നിലവിലെ ചാറ്റ് സന്ദേശങ്ങൾ സ്ഥിരമായി മായ്ക്കും.",
  resetCancel: "റദ്ദാക്കുക",
  resetConfirm: "മായ്ച്ച് തുടങ്ങുക",
  usingModel: "{model} ഉപയോഗിക്കുന്നു.",
  usingFallbackModel: "അമിത തിരക്ക് കാരണം താൽക്കാലികമായി {model} ഉപയോഗിക്കുന്നു.",
  quotaDisabledToday: "അമിത തിരക്ക് കാരണം ഈ സൗകര്യം താൽക്കാലികമായി നിർത്തിവച്ചിരിക്കുന്നു.",
  quotaDisabledWait: "അമിത തിരക്ക് കാരണം ഈ സൗകര്യം താൽക്കാലികമായി നിർത്തിവച്ചിരിക്കുന്നു ({wait} ശേഷം ശ്രമിക്കുക).",
  chatInterruptedError: "മറുപടി പൂർത്തിയാകുന്നതിന് മുമ്പ് AI കണക്ഷൻ തടസ്സപ്പെട്ടു. ദയവായി വീണ്ടും ശ്രമിക്കുക.",
  chatServiceBusyError: "AI സേവനവുമായുള്ള ബന്ധം താൽക്കാലികമായി തടസ്സപ്പെട്ടു അല്ലെങ്കിൽ തിരക്കിലാണ്. ദയവായി വീണ്ടും ശ്രമിക്കുക.",
  chatGenerateFailedError: "മറുപടി തയ്യാറാക്കുന്നതിനിടെ ഒരു പിശക് സംഭവിച്ചു. ദയവായി വീണ്ടും ശ്രമിക്കുക.",
  chatSafetyBlockedError: "സുരക്ഷാ കാരണങ്ങളാൽ മറുപടി ഇടയ്ക്കുവെച്ച് നിർത്തി. ദയവായി ചോദ്യം മാറ്റി ചോദിക്കുക.",
  chatBadRequestError: "ഈ അഭ്യർത്ഥന പ്രോസസ്സ് ചെയ്യാനായില്ല. ദയവായി ചോദ്യം മാറ്റി വീണ്ടും ശ്രമിക്കുക.",
  chatEmptyQuestionError: "അയയ്ക്കുന്നതിന് മുമ്പ് ദയവായി ഒരു ചോദ്യം നൽകുക.",
  chatMessageTooLongError: "നിങ്ങളുടെ സന്ദേശം വളരെ വലുതാണ്. ദയവായി ചുരുക്കി വീണ്ടും ശ്രമിക്കുക.",
  serviceUnconfiguredError: "സെർവർ ക്രമീകരണ പ്രശ്നം കാരണം അസിസ്റ്റന്റ് സേവനം ഇപ്പോൾ ലഭ്യമല്ല.",
  rateLimitWaitSecondsError: "അമിത തിരക്ക് കാരണം പരിധി എത്തി — ദയവായി {wait} കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കുക.",
  rateLimitSoonError: "അമിത തിരക്ക് കാരണം പരിധി എത്തി — കുറച്ച് നിമിഷങ്ങൾക്ക് ശേഷം വീണ്ടും ശ്രമിക്കുക.",
  rateLimitDailyError: "അമിത തിരക്ക് കാരണം ഇന്നത്തെ പരിധി കഴിഞ്ഞു — ദയവായി പിന്നീട് വീണ്ടും ശ്രമിക്കുക.",
  voiceAudioTooLargeError: "ശബ്ദ റെക്കോർഡിംഗ് വളരെ വലുതാണ്. 10 MB-യിൽ താഴെയുള്ള ക്ലിപ്പ് ഉപയോഗിക്കുക.",
  voiceUnsupportedFormatError: "പിന്തുണയ്ക്കാത്ത ഓഡിയോ ഫോർമാറ്റാണ്. മറ്റൊരു ബ്രൗസറോ മൈക്രോഫോണോ ശ്രമിക്കുക.",
};

const HI_STRINGS: UiStrings = {
  brandName: "नेत्रा",
  backToHome: "होम पर वापस जाएँ",
  headerBadge: "आयुर्वेदिक मार्गदर्शक",
  headerContentPrefix: "जानकारी स्रोत:",
  headerUnofficialDemo: "अनौपचारिक डेमो",
  responseLanguageLabel: "उत्तर की भाषा",
  toggleTheme: "थीम बदलें",
  muteAutoVoice: "ऑटो आवाज़ बंद करें",
  enableAutoVoice: "ऑटो आवाज़ चालू करें",
  voiceRepliesPausedAria: "अधिक ट्रैफ़िक के कारण ऑटो वॉइस उत्तर अस्थायी रूप से उपलब्ध नहीं हैं",
  voiceRepliesFeature: "वॉइस उत्तर",
  chatFeature: "चैट",
  voiceInputFeature: "वॉइस इनपुट",
  retry: "पुनः प्रयास करें",
  dismissError: "त्रुटि बंद करें",
  ttsPlayError: "इस संदेश के लिए ऑडियो तैयार नहीं हो सका।",
  ttsDeviceError: "इस डिवाइस पर ऑडियो नहीं चल सका।",
  ttsRetryNotice: "ऑडियो नहीं चल सका। कनेक्शन जाँचें या फिर से सुनें दबाएँ।",
  networkLostError: "नेटवर्क कनेक्शन टूट गया। कृपया पुनः प्रयास करें।",
  genericError: "कोई त्रुटि हुई। कृपया पुनः प्रयास करें।",
  heroTitle: "नेत्रा से मिलें",
  heroSubtitleBefore:
    "आयुर्वेदिक नेत्र चिकित्सा, उत्पादों और अस्पताल की विरासत के लिए आपका मार्गदर्शक — स्रोत:",
  heroDisclaimer: "स्वतंत्र RAG शिक्षण प्रोजेक्ट · श्रीधरेयम् से आधिकारिक रूप से संबद्ध नहीं",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "आयुर्वेदिक नेत्र चिकित्सा",
      description: "नेत्र तर्पण और आँखों के उपचार",
      prompt: "आँखों की रोशनी और थकान के लिए श्रीधरेयम् कौन-कौन से विशेष आयुर्वेदिक उपचार प्रदान करता है?",
    },
    {
      icon: "🌿",
      title: "सुनेत्र हर्बल आई ड्रॉप्स",
      description: "दैनिक नेत्र देखभाल के लिए",
      prompt: "श्रीधरेयम् सुनेत्र हर्बल आई ड्रॉप्स की सामग्री और लाभ क्या हैं?",
    },
    {
      icon: "🏥",
      title: "अस्पताल और विरासत",
      description: "कूत्ताट्टुकुलम और नेल्लियाक्कट्टु मना",
      prompt: "श्रीधरेयम् आयुर्वेदिक नेत्र अस्पताल की पृष्ठभूमि, केरल में स्थान और पैतृक विरासत के बारे में बताएं।",
    },
    {
      icon: "🩺",
      title: "गंभीर नेत्र रोग",
      description: "डायबिटिक रेटिनोपैथी और ग्लूकोमा",
      prompt: "श्रीधरेयम् डायबिटिक रेटिनोपैथी, ग्लूकोमा और मैकुलर डिजनरेशन का उपचार कैसे करता है?",
    },
  ],
  scrollToTop: "ऊपर जाएँ",
  placeholderIdle: "नेत्रा से आँखों की देखभाल और उपचार के बारे में पूछें...",
  placeholderRecording: "सुन रहा हूँ... रुकने पर अपने आप भेजेगा या भेजें दबाएँ",
  placeholderTranscribing: "आवाज़ को टेक्स्ट में बदल रहा हूँ...",
  clearInput: "साफ़ करें",
  micHttpsHint: "वॉइस इनपुट के लिए HTTPS (या localhost) आवश्यक है।",
  micUnsupportedHint: "इस ब्राउज़र में वॉइस इनपुट समर्थित नहीं है।",
  micBlockedAria: "अधिक ट्रैफ़िक के कारण वॉइस इनपुट अस्थायी रूप से बंद है",
  micRecordingAria: "सुन रहा हूँ — रद्द करने के लिए टैप करें",
  micRecordingTitle: "सुन रहा हूँ... रुकने पर भेज दिया जाएगा",
  micTranscribingAria: "आवाज़ लिख रहा हूँ",
  micTranscribingTitle: "लिख रहा हूँ...",
  micStartAria: "बोलकर पूछें",
  stopGenerating: "रोकें",
  sendBlockedAria: "अधिक ट्रैफ़िक के कारण संदेश भेजना अस्थायी रूप से रुका है",
  sendVoiceNow: "अभी भेजें",
  sendMessage: "संदेश भेजें",
  developedBy: "निर्माता:",
  voiceTranscriptionFailed: "आवाज़ को लिखा नहीं जा सका। कृपया पुनः प्रयास करें।",
  voiceNoSpeech: "कोई आवाज़ नहीं सुनाई दी। कृपया स्पष्ट बोलकर फिर प्रयास करें।",
  voiceConnectionRetry: "ऑडियो प्रोसेस नहीं हो सका। कनेक्शन जाँचें।",
  voiceRecordingFailed: "रिकॉर्डिंग विफल रही। पुनः प्रयास करें।",
  voiceTooShort: "रिकॉर्डिंग बहुत छोटी थी। कृपया फिर बोलें।",
  micPermDenied: "माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र सेटिंग्स में अनुमति दें।",
  micNotFound: "इस डिवाइस पर कोई माइक्रोफ़ोन नहीं मिला।",
  micBusy: "माइक्रोफ़ोन अभी व्यस्त या अनुपलब्ध है।",
  micUnavailable: "इस ब्राउज़र पर रिकॉर्डिंग शुरू नहीं हो सकी।",
  generatingResponse: "उत्तर लिख रहा हूँ...",
  interruptedNotice: "उत्तर पूरा होने से पहले रुक गया — नीचे Retry दबाएँ।",
  sources: "स्रोत",
  opensInNewTab: "(नए टैब में खुलेगा)",
  copyMessage: "संदेश कॉपी करें",
  copyResponse: "उत्तर कॉपी करें",
  copied: "कॉपी हो गया!",
  copiedAria: "क्लिपबोर्ड पर कॉपी हो गया",
  listenPausedAria: "अधिक ट्रैफ़िक के कारण सुनना अस्थायी रूप से बंद है",
  listenGeneratingAria: "ऑडियो बन रहा है",
  listenGeneratingTitle: "ऑडियो बन रहा है...",
  listenStopAria: "ऑडियो रोकें",
  listenStopTitle: "रोकें",
  listenStartAria: "उत्तर सुनें",
  resetTitle: "चैट हटाकर नई शुरुआत करें?",
  resetDescription: "वापस जाने पर आपकी वर्तमान चैट और इतिहास स्थायी रूप से हट जाएगा।",
  resetCancel: "रद्द करें",
  resetConfirm: "हटाएँ और शुरू करें",
  usingModel: "{model} का उपयोग हो रहा है।",
  usingFallbackModel: "अधिक ट्रैफ़िक के कारण अस्थायी रूप से {model} का उपयोग हो रहा है।",
  quotaDisabledToday: "अधिक ट्रैफ़िक के कारण यह सुविधा अस्थायी रूप से बंद है।",
  quotaDisabledWait: "अधिक ट्रैफ़िक के कारण यह सुविधा अस्थायी रूप से बंद है ({wait} में प्रयास करें)।",
  chatInterruptedError: "उत्तर पूरा होने से पहले AI कनेक्शन बाधित हो गया। कृपया पुनः प्रयास करें।",
  chatServiceBusyError: "AI सेवा कनेक्शन अस्थायी रूप से बाधित या व्यस्त है। कृपया पुनः प्रयास करें।",
  chatGenerateFailedError: "उत्तर तैयार करते समय कुछ गड़बड़ हो गई। कृपया पुनः प्रयास करें।",
  chatSafetyBlockedError: "सुरक्षा फ़िल्टर के कारण उत्तर बीच में रुक गया। कृपया अपना प्रश्न बदलकर पूछें।",
  chatBadRequestError: "यह अनुरोध संसाधित नहीं किया जा सका। कृपया अपना प्रश्न बदलकर पुनः प्रयास करें।",
  chatEmptyQuestionError: "भेजने से पहले कृपया कोई प्रश्न लिखें।",
  chatMessageTooLongError: "आपका संदेश बहुत लंबा है। कृपया इसे छोटा करें और पुनः प्रयास करें।",
  serviceUnconfiguredError: "सर्वर कॉन्फ़िगरेशन के कारण सहायक सेवा अभी उपलब्ध नहीं है।",
  rateLimitWaitSecondsError: "अधिक ट्रैफ़िक के कारण दर सीमा पूरी हो गई — कृपया {wait} प्रतीक्षा करें और पुनः प्रयास करें।",
  rateLimitSoonError: "अधिक ट्रैफ़िक के कारण दर सीमा पूरी हो गई — कृपया कुछ सेकंड प्रतीक्षा करें और पुनः प्रयास करें।",
  rateLimitDailyError: "अधिक ट्रैफ़िक के कारण दैनिक सीमा पूरी हो गई — कृपया बाद में पुनः प्रयास करें।",
  voiceAudioTooLargeError: "ऑडियो रिकॉर्डिंग बहुत बड़ी है। कृपया 10 MB से कम का वॉइस क्लिप रखें।",
  voiceUnsupportedFormatError: "असमर्थित ऑडियो प्रारूप। कृपया कोई अन्य ब्राउज़र या माइक्रोफ़ोन आज़माएँ।",
};

const TA_STRINGS: UiStrings = {
  ...EN_STRINGS,
  brandName: "நேத்ரா",
  backToHome: "முகப்பிற்குத் திரும்பு",
  headerBadge: "ஆயுர்வேத வழிகாட்டி",
  headerContentPrefix: "தகவல் மூலம்:",
  headerUnofficialDemo: "அதிகாரப்பூர்வமற்ற டெமோ",
  responseLanguageLabel: "பதில் மொழி",
  toggleTheme: "தீம் மாற்று",
  muteAutoVoice: "தானியங்கி குரலை நிறுத்து",
  enableAutoVoice: "தானியங்கி குரலை இயக்கு",
  voiceRepliesFeature: "குரல் பதில்",
  chatFeature: "அரட்டை",
  voiceInputFeature: "குரல் உள்ளீடு",
  retry: "மீண்டும் முயற்சி",
  dismissError: "மூடு",
  heroTitle: "நேத்ராவை சந்தியுங்கள்",
  heroSubtitleBefore:
    "ஸ்ரீதரீயம் ஆயுர்வேத கண் சிகிச்சைகள், தயாரிப்புகள் மற்றும் பாரம்பரியத்திற்கான உங்கள் வழிகாட்டி — தகவல்:",
  heroDisclaimer: "சுயாதீன RAG கற்றல் திட்டம் · ஸ்ரீதரீயத்துடன் அதிகாரப்பூர்வ தொடர்பு இல்லை",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "ஆயுர்வேத கண் சிகிச்சை",
      description: "நேத்ர தர்ப்பணம் & கண் பராமரிப்பு",
      prompt: "கண் பார்வை மற்றும் கண் சோர்விற்கு ஸ்ரீதரீயம் வழங்கும் சிறப்பு ஆயுர்வேத சிகிச்சைகள் என்ன?",
    },
    {
      icon: "🌿",
      title: "சுநேத்ரா கண் சொட்டு மருந்து",
      description: "தினசரி கண் தெளிவுக்கான மூலிகை",
      prompt: "ஸ்ரீதரீயம் சுநேத்ரா மூலிகை கண் சொட்டு மருந்தின் மூலப்பொருட்கள் மற்றும் நன்மைகள் என்ன?",
    },
    {
      icon: "🏥",
      title: "மருத்துவமனை & பாரம்பரியம்",
      description: "கூத்தாட்டுகுளம் & நெல்லியாக்காட்டு மன",
      prompt: "ஸ்ரீதரீயம் ஆயுர்வேத கண் மருத்துவமனையின் வரலாறு, கேரள இருப்பிடம் மற்றும் பாரம்பரியம் பற்றி கூறுங்கள்.",
    },
    {
      icon: "🩺",
      title: "நாள்பட்ட கண் நோய்கள்",
      description: "டயாபடிக் ரெட்டினோபதி & குளுக்கோமா",
      prompt: "நீரிழிவு ரெட்டினோபதி, குளுக்கோமா மற்றும் மாகுலர் டிஜெனரேஷன் ஆகியவற்றிற்கு ஸ்ரீதரீயம் எவ்வாறு சிகிச்சையளிக்கிறது?",
    },
  ],
  scrollToTop: "மேலே செல்",
  placeholderIdle: "கண் பராமரிப்பு பற்றி நேத்ராவிடம் கேளுங்கள்...",
  placeholderRecording: "கேட்கிறது... நிறுத்தினால் அனுப்பும் அல்லது அனுப்பு பொத்தானை அழுத்தவும்",
  placeholderTranscribing: "குரலை உரையாக்குகிறது...",
  clearInput: "அழி",
  micHttpsHint: "குரல் உள்ளீட்டிற்கு HTTPS (அல்லது localhost) தேவை.",
  sendMessage: "அனுப்பு",
  developedBy: "உருவாக்கியவர்:",
  sources: "ஆதாரங்கள்",
  copyResponse: "பதிலை நகலெடு",
  copied: "நகலெடுக்கப்பட்டது!",
  interruptedNotice: "பதில் முழுமையடையாமல் நின்றது — கீழே Retry அழுத்தவும்.",
  resetTitle: "அரட்டையை அழித்து புதிதாக தொடங்கவா?",
  resetDescription: "பின்னால் சென்றால் தற்போதைய உரையாடல் நிரந்தரமாக அழிக்கப்படும்.",
  resetCancel: "ரத்து",
  resetConfirm: "அழித்து தொடங்கு",
  usingModel: "{model} பயன்பாட்டில் உள்ளது.",
  usingFallbackModel: "அதிக போக்குவரத்தால் தற்காலிகமாக {model} பயன்பாட்டில் உள்ளது.",
  quotaDisabledToday: "அதிக போக்குவரத்தால் இந்த அம்சம் தற்காலிகமாக நிறுத்தப்பட்டுள்ளது.",
  quotaDisabledWait: "அதிக போக்குவரத்தால் இந்த அம்சம் தற்காலிகமாக நிறுத்தப்பட்டுள்ளது ({wait} இல் முயற்சிக்கவும்).",
  chatInterruptedError: "பதில் முடிவதற்குள் AI இணைப்பு துண்டிக்கப்பட்டது. மீண்டும் முயற்சிக்கவும்.",
  chatServiceBusyError: "AI சேவை இணைப்பு தற்காலிகமாக தடைபட்டுள்ளது அல்லது பிஸியாக உள்ளது. மீண்டும் முயற்சிக்கவும்.",
  chatGenerateFailedError: "பதிலை உருவாக்கும்போது பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.",
  chatSafetyBlockedError: "பாதுகாப்பு காரணங்களால் பதில் இடையில் நின்றது. உங்கள் கேள்வியை மாற்றி முயற்சிக்கவும்.",
  chatBadRequestError: "இந்த கோரிக்கையை செயல்படுத்த முடியவில்லை. கேள்வியை மாற்றி மீண்டும் முயற்சிக்கவும்.",
  chatEmptyQuestionError: "அனுப்புவதற்கு முன் ஒரு கேள்வியை உள்ளிடவும்.",
  chatMessageTooLongError: "உங்கள் செய்தி மிக நீளமாக உள்ளது. தயவுசெய்து சுருக்கி மீண்டும் முயற்சிக்கவும்.",
  serviceUnconfiguredError: "சர்வர் அமைப்பு காரணமாக உதவியாளர் சேவை தற்போது கிடைக்கவில்லை.",
  rateLimitWaitSecondsError: "அதிக போக்குவரத்தால் வரம்பு எட்டப்பட்டது — {wait} காத்திருந்து மீண்டும் முயற்சிக்கவும்.",
  rateLimitSoonError: "அதிக போக்குவரத்தால் வரம்பு எட்டப்பட்டது — சில வினாடிகள் காத்திருந்து மீண்டும் முயற்சிக்கவும்.",
  rateLimitDailyError: "அதிக போக்குவரத்தால் இன்றைய வரம்பு முடிந்துவிட்டது — பின்னர் மீண்டும் முயற்சிக்கவும்.",
  voiceAudioTooLargeError: "ஆடியோ பதிவு மிகப் பெரியது. 10 MB க்கும் குறைவான பதிவைப் பயன்படுத்தவும்.",
  voiceUnsupportedFormatError: "ஆதரிக்கப்படாத ஆடியோ வடிவம். வேறு உலாவி அல்லது மைக்ரோஃபோனை முயற்சிக்கவும்.",
};

const KN_STRINGS: UiStrings = {
  ...EN_STRINGS,
  brandName: "ನೇತ್ರಾ",
  backToHome: "ಮನೆಗೆ ಹಿಂತಿರುಗಿ",
  headerBadge: "ಆಯುರ್ವೇದ ಮಾರ್ಗದರ್ಶಿ",
  headerContentPrefix: "ಮಾಹಿತಿ ಮೂಲ:",
  headerUnofficialDemo: "ಅನಧಿಕೃತ ಡೆಮೊ",
  responseLanguageLabel: "ಉತ್ತರದ ಭಾಷೆ",
  toggleTheme: "ಥೀಮ್ ಬದಲಾಯಿಸಿ",
  voiceRepliesFeature: "ಧ್ವನಿ ಉತ್ತರ",
  chatFeature: "ಚಾಟ್",
  voiceInputFeature: "ಧ್ವನಿ ಇನ್‌ಪುಟ್",
  retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
  heroTitle: "ನೇತ್ರಾ ಅವರನ್ನು ಭೇಟಿ ಮಾಡಿ",
  heroSubtitleBefore: "ಆಯುರ್ವೇದ ನೇತ್ರ ಚಿಕಿತ್ಸೆ, ಉತ್ಪನ್ನಗಳು ಮತ್ತು ಆಸ್ಪತ್ರೆ ಪರಂಪರೆಯ ಮಾರ್ಗದರ್ಶಿ — ಮೂಲ:",
  heroDisclaimer: "ಸ್ವತಂತ್ರ RAG ಕಲಿಕಾ ಯೋಜನೆ · ಶ್ರೀಧರೇಯಂ ಜೊತೆ ಅಧಿಕೃತ ಸಂಬಂಧವಿಲ್ಲ",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "ಆಯುರ್ವೇದ ನೇತ್ರ ಚಿಕಿತ್ಸೆ",
      description: "ನೇತ್ರ ತರ್ಪಣ ಮತ್ತು ಕಣ್ಣಿನ ಆರೈಕೆ",
      prompt: "ಕಣ್ಣಿನ ದೃಷ್ಟಿ ಮತ್ತು ಆಯಾಸಕ್ಕಾಗಿ ಶ್ರೀಧರೇಯಂ ನೀಡುವ ವಿಶೇಷ ಆಯುರ್ವೇದ ಚಿಕಿತ್ಸೆಗಳು ಯಾವುವು?",
    },
    {
      icon: "🌿",
      title: "ಸುನೇತ್ರ ಹರ್ಬಲ್ ಐ ಡ್ರಾಪ್ಸ್",
      description: "ದೈನಂದಿನ ಕಣ್ಣಿನ ಸ್ಪಷ್ಟತೆಗಾಗಿ",
      prompt: "ಶ್ರೀಧರೇಯಂ ಸುನೇತ್ರ ಹರ್ಬಲ್ ಐ ಡ್ರಾಪ್ಸ್‌ನ ಪದಾರ್ಥಗಳು ಮತ್ತು ಪ್ರಯೋಜನಗಳೇನು?",
    },
    {
      icon: "🏥",
      title: "ಆಸ್ಪತ್ರೆ ಮತ್ತು ಪರಂಪರೆ",
      description: "ಕೂತ್ತಾಟ್ಟುಕುಳಂ ಮತ್ತು ನೆಲ್ಲಿಯಕ್ಕಾಟ್ಟು ಮನ",
      prompt: "ಶ್ರೀಧರೇಯಂ ಆಯುರ್ವೇದ ನೇತ್ರ ಆಸ್ಪತ್ರೆಯ ಹಿನ್ನೆಲೆ, ಕೇರಳದ ಸ್ಥಳ ಮತ್ತು ಪರಂಪರೆಯ ಬಗ್ಗೆ ತಿಳಿಸಿ.",
    },
    {
      icon: "🩺",
      title: "ದೀರ್ಘಕಾಲದ ಕಣ್ಣಿನ ಸಮಸ್ಯೆಗಳು",
      description: "ಡಯಾಬಿಟಿಕ್ ರೆಟಿನೋಪತಿ ಮತ್ತು ಗ್ಲುಕೋಮಾ",
      prompt: "ಡಯಾಬಿಟಿಕ್ ರೆಟಿನೋಪತಿ, ಗ್ಲುಕೋಮಾ ಮತ್ತು ಮ್ಯಾಕ್ಯುಲರ್ ಡಿಜನರೇಶನ್‌ಗೆ ಶ್ರೀಧರೇಯಂ ಹೇಗೆ ಚಿಕಿತ್ಸೆ ನೀಡುತ್ತದೆ?",
    },
  ],
  placeholderIdle: "ಕಣ್ಣಿನ ಆರೈಕೆ ಮತ್ತು ಚಿಕಿತ್ಸೆಗಳ ಬಗ್ಗೆ ನೇತ್ರಾ ಬಳಿ ಕೇಳಿ...",
  placeholderRecording: "ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ...",
  placeholderTranscribing: "ಧ್ವನಿಯನ್ನು ಪಠ್ಯಕ್ಕೆ ಬದಲಾಯಿಸಲಾಗುತ್ತಿದೆ...",
  micHttpsHint: "ಧ್ವನಿ ಇನ್‌ಪುಟ್‌ಗೆ HTTPS (ಅಥವಾ localhost) ಅಗತ್ಯವಿದೆ.",
  sources: "ಮೂಲಗಳು",
  copied: "ನಕಲಿಸಲಾಗಿದೆ!",
  interruptedNotice: "ಉತ್ತರ ಮಧ್ಯದಲ್ಲಿ ನಿಂತಿದೆ — ಕೆಳಗೆ Retry ಒತ್ತಿ.",
  resetTitle: "ಚಾಟ್ ಅಳಿಸಿ ಹೊಸದಾಗಿ ಪ್ರಾರಂಭಿಸುವುದೇ?",
  resetCancel: "ರದ್ದು",
  resetConfirm: "ಅಳಿಸಿ ಪ್ರಾರಂಭಿಸಿ",
  usingModel: "{model} ಬಳಸಲಾಗುತ್ತಿದೆ.",
  usingFallbackModel: "ಹೆಚ್ಚಿನ ದಟ್ಟಣೆಯಿಂದ ತಾತ್ಕಾಲಿಕವಾಗಿ {model} ಬಳಸಲಾಗುತ್ತಿದೆ.",
  quotaDisabledToday: "ಹೆಚ್ಚಿನ ದಟ್ಟಣೆಯಿಂದ ಈ ಸೌಲಭ್ಯವು ತಾತ್ಕಾಲಿಕವಾಗಿ ಸ್ಥಗಿತಗೊಂಡಿದೆ.",
  quotaDisabledWait: "ಹೆಚ್ಚಿನ ದಟ್ಟಣೆಯಿಂದ ಈ ಸೌಲಭ್ಯವು ತಾತ್ಕಾಲಿಕವಾಗಿ ಸ್ಥಗಿತಗೊಂಡಿದೆ ({wait} ನಂತರ ಪ್ರಯತ್ನಿಸಿ).",
  chatInterruptedError: "ಉತ್ತರ ಪೂರ್ಣಗೊಳ್ಳುವ ಮುನ್ನ AI ಸಂಪರ್ಕ ಕಡಿತಗೊಂಡಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  chatServiceBusyError: "AI ಸೇವೆಯ ಸಂಪರ್ಕ ತಾತ್ಕಾಲಿಕವಾಗಿ ವ್ಯತ್ಯಯವಾಗಿದೆ ಅಥವಾ ಕಾರ್ಯನಿರತವಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  chatGenerateFailedError: "ಉತ್ತರವನ್ನು ರಚಿಸುವಾಗ ದೋಷ ಸಂಭವಿಸಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  chatSafetyBlockedError: "ಸುರಕ್ಷತಾ ಫಿಲ್ಟರ್‌ಗಳಿಂದ ಉತ್ತರ ಮಧ್ಯದಲ್ಲಿ ನಿಂತಿದೆ. ಪ್ರಶ್ನೆಯನ್ನು ಬದಲಿಸಿ ಪ್ರಯತ್ನಿಸಿ.",
  chatBadRequestError: "ಈ ವಿನಂತಿಯನ್ನು ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಪ್ರಶ್ನೆಯನ್ನು ಬದಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  chatEmptyQuestionError: "ಕಳುಹಿಸುವ ಮೊದಲು ದಯವಿಟ್ಟು ಪ್ರಶ್ನೆಯನ್ನು ನಮೂದಿಸಿ.",
  chatMessageTooLongError: "ನಿಮ್ಮ ಸಂದೇಶ ತುಂಬಾ ಉದ್ದವಾಗಿದೆ. ದಯವಿಟ್ಟು ಚಿಕ್ಕದಾಗಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  serviceUnconfiguredError: "ಸರ್ವರ್ ಸಂರಚನೆಯ ಕಾರಣದಿಂದ ಸಹಾಯಕ ಸೇವೆ ಪ್ರಸ್ತುತ ಲಭ್ಯವಿಲ್ಲ.",
  rateLimitWaitSecondsError: "ಹೆಚ್ಚಿನ ದಟ್ಟಣೆಯಿಂದ ಮಿತಿ ತಲುಪಿದೆ — ದಯವಿಟ್ಟು {wait} ಕಾದು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  rateLimitSoonError: "ಹೆಚ್ಚಿನ ದಟ್ಟಣೆಯಿಂದ ಮಿತಿ ತಲುಪಿದೆ — ಕೆಲವು ಸೆಕೆಂಡುಗಳ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  rateLimitDailyError: "ಹೆಚ್ಚಿನ ದಟ್ಟಣೆಯಿಂದ ದೈನಂದಿನ ಮಿತಿ ಮುಗಿದಿದೆ — ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.",
  voiceAudioTooLargeError: "ಧ್ವನಿ ರೆಕಾರ್ಡಿಂಗ್ ತುಂಬಾ ದೊಡ್ಡದಾಗಿದೆ. 10 MB ಒಳಗಿನ ಕ್ಲಿಪ್ ಬಳಸಿ.",
  voiceUnsupportedFormatError: "ಬೆಂಬಲಿಸದ ಆಡಿಯೋ ಸ್ವರೂಪ. ಬೇರೆ ಬ್ರೌಸರ್ ಅಥವಾ ಮೈಕ್ರೊಫೋನ್ ಪ್ರಯತ್ನಿಸಿ.",
};

const TE_STRINGS: UiStrings = {
  ...EN_STRINGS,
  brandName: "నేత్రా",
  backToHome: "హోమ్‌కు వెళ్ళండి",
  headerBadge: "ఆయుర్వేద మార్గదర్శి",
  headerContentPrefix: "సమాచారం:",
  headerUnofficialDemo: "అనధికారిక డెమో",
  responseLanguageLabel: "జవాబు భాష",
  toggleTheme: "థీమ్ మార్చండి",
  voiceRepliesFeature: "వాయిస్ జవాబు",
  chatFeature: "చాట్",
  voiceInputFeature: "వాయిస్ ఇన్‌పుట్",
  retry: "మళ్ళీ ప్రయత్నించండి",
  heroTitle: "నేత్రాను కలవండి",
  heroSubtitleBefore: "ఆయుర్వేద నేత్ర చికిత్స, ఉత్పత్తులు మరియు ఆసుపత్రి వారసత్వ మార్గదర్శి — మూలం:",
  heroDisclaimer: "స్వతంత్ర RAG అభ్యాస ప్రాజెక్ట్ · శ్రీధరేయంతో అధికారిక అనుబంధం లేదు",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "ఆయుర్వేద కంటి చికిత్స",
      description: "నేత్ర తర్పణం & కంటి సంరక్షణ",
      prompt: "కంటి చూపు మరియు కంటి అలసట కోసం శ్రీధరేయం అందించే ప్రత్యేక ఆయుర్వేద చికిత్సలు ఏమిటి?",
    },
    {
      icon: "🌿",
      title: "సునేత్ర హెర్బల్ ఐ డ్రాప్స్",
      description: "రోజువారీ కంటి స్పష్టత కోసం",
      prompt: "శ్రీధరేయం సునేత్ర హెర్బల్ ఐ డ్రాప్స్ లోని పదార్థాలు మరియు ప్రయోజనాలు ఏమిటి?",
    },
    {
      icon: "🏥",
      title: "ఆసుపత్రి & వారసత్వం",
      description: "కూత్తాట్టుకుళం & నెల్లియక్కాట్టు మన",
      prompt: "శ్రీధరేయం ఆయుర్వేద కంటి ఆసుపత్రి నేపథ్యం, కేరళలోని స్థానం మరియు వారసత్వం గురించి చెప్పండి.",
    },
    {
      icon: "🩺",
      title: "దీర్ఘకాలిక కంటి సమస్యలు",
      description: "డయాబెటిక్ రెటినోపతి & గ్లాకోమా",
      prompt: "డయాబెటిక్ రెటినోపతి, గ్లాకోమా మరియు మాక్యులర్ డిజనరేషన్‌కు శ్రీధరేయం ఎలా చికిత్స అందిస్తుంది?",
    },
  ],
  placeholderIdle: "కంటి సంరక్షణ మరియు చికిత్సల గురించి నేత్రాను అడగండి...",
  placeholderRecording: "వింటోంది...",
  placeholderTranscribing: "వాయిస్‌ను టెక్స్ట్‌గా మారుస్తోంది...",
  micHttpsHint: "వాయిస్ ఇన్‌పుట్‌కు HTTPS (లేదా localhost) అవసరం.",
  sources: "మూలాలు",
  copied: "కాపీ అయింది!",
  interruptedNotice: "జవాబు మధ్యలో ఆగిపోయింది — క్రింద Retry నొక్కండి.",
  resetTitle: "చాట్ తొలగించి మళ్ళీ ప్రారంభించాలా?",
  resetCancel: "రద్దు",
  resetConfirm: "తొలగించి ప్రారంభించు",
  usingModel: "{model} ఉపయోగించబడుతోంది.",
  usingFallbackModel: "అధిక ట్రాఫిక్ కారణంగా తాత్కాలికంగా {model} ఉపయోగించబడుతోంది.",
  quotaDisabledToday: "అధిక ట్రాఫిక్ కారణంగా ఈ ఫీచర్ తాత్కాలికంగా నిలిపివేయబడింది.",
  quotaDisabledWait: "అధిక ట్రాఫిక్ కారణంగా ఈ ఫీచర్ తాత్కాలికంగా నిలిపివేయబడింది ({wait} తర్వాత ప్రయత్నించండి).",
  chatInterruptedError: "జవాబు పూర్తయ్యేలోపు AI కనెక్షన్ నిలిచిపోయింది. దయచేసి మళ్ళీ ప్రయత్నించండి.",
  chatServiceBusyError: "AI సేవ కనెక్షన్ తాత్కాలికంగా నిలిచిపోయింది లేదా బిజీగా ఉంది. మళ్ళీ ప్రయత్నించండి.",
  chatGenerateFailedError: "జవాబు రూపొందించడంలో లోపం జరిగింది. దయచేసి మళ్ళీ ప్రయత్నించండి.",
  chatSafetyBlockedError: "భద్రతా కారణాల వల్ల జవాబు మధ్యలో ఆగిపోయింది. దయచేసి ప్రశ్నను మార్చి అడగండి.",
  chatBadRequestError: "ఈ అభ్యర్థనను ప్రాసెస్ చేయలేకపోయాము. ప్రశ్నను మార్చి మళ్ళీ ప్రయత్నించండి.",
  chatEmptyQuestionError: "పంపే ముందు దయచేసి ఒక ప్రశ్నను నమోదు చేయండి.",
  chatMessageTooLongError: "మీ సందేశం చాలా పెద్దదిగా ఉంది. దయచేసి కుదించి మళ్ళీ ప్రయత్నించండి.",
  serviceUnconfiguredError: "సర్వర్ కాన్ఫిగరేషన్ కారణంగా అసిస్టెంట్ సేవ ప్రస్తుతం అందుబాటులో లేదు.",
  rateLimitWaitSecondsError: "అధిక ట్రాఫిక్ కారణంగా పరిమితి ముగిసింది — దయచేసి {wait} ఆగి మళ్ళీ ప్రయత్నించండి.",
  rateLimitSoonError: "అధిక ట్రాఫిక్ కారణంగా పరిమితి ముగిసింది — కొన్ని సెకన్లు ఆగి మళ్ళీ ప్రయత్నించండి.",
  rateLimitDailyError: "అధిక ట్రాఫిక్ కారణంగా రోజువారీ పరిమితి ముగిసింది — దయచేసి తర్వాత ప్రయత్నించండి.",
  voiceAudioTooLargeError: "ఆడియో రికార్డింగ్ చాలా పెద్దదిగా ఉంది. 10 MB లోపు క్లిప్ ఉపయోగించండి.",
  voiceUnsupportedFormatError: "సపోర్ట్ లేని ఆడియో ఫార్మాట్. మరో బ్రౌజర్ లేదా మైక్రోఫోన్‌తో ప్రయత్నించండి.",
};

const MR_STRINGS: UiStrings = {
  ...HI_STRINGS,
  brandName: "नेत्रा",
  backToHome: "मुख्यपृष्ठावर परत जा",
  headerBadge: "आयुर्वेदिक मार्गदर्शक",
  headerContentPrefix: "माहिती स्रोत:",
  headerUnofficialDemo: "अनधिकृत डेमो",
  responseLanguageLabel: "उत्तराची भाषा",
  toggleTheme: "थीम बदला",
  retry: "पुन्हा प्रयत्न करा",
  heroTitle: "नेत्राला भेटा",
  heroSubtitleBefore: "आयुर्वेदिक नेत्र चिकित्सा, उत्पादने आणि रुग्णालय वारसा मार्गदर्शक — स्रोत:",
  heroDisclaimer: "स्वतंत्र RAG शिक्षण प्रकल्प · श्रीधरेयम् शी अधिकृत संबंध नाही",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "आयुर्वेदिक नेत्र चिकित्सा",
      description: "नेत्र तर्पण आणि डोळ्यांची काळजी",
      prompt: "दृष्टी आणि डोळ्यांच्या थकव्यासाठी श्रीधरेयम् कोणते विशेष आयुर्वेदिक उपचार देते?",
    },
    {
      icon: "🌿",
      title: "सुनेत्र हर्बल आय ड्रॉप्स",
      description: "दैनंदिन डोळ्यांच्या स्वच्छतेसाठी",
      prompt: "श्रीधरेयम् सुनेत्र हर्बल आय ड्रॉप्सचे घटक आणि फायदे काय आहेत?",
    },
    {
      icon: "🏥",
      title: "रुग्णालय आणि वारसा",
      description: "कूत्ताट्टुकुलम आणि नेल्लियाक्कट्टु मना",
      prompt: "श्रीधरेयम् आयुर्वेदिक नेत्र रुग्णालयाची पार्श्वभूमी, केरळमधील ठिकाण आणि वारसा याबद्दल सांगा.",
    },
    {
      icon: "🩺",
      title: "जुनाट नेत्रविकार",
      description: "डायबेटिक रेटिनोपॅथी आणि काचबिंदू",
      prompt: "श्रीधरेयम् डायबेटिक रेटिनोपॅथी, काचबिंदू आणि मॅक्युलर डिजनरेशनवर कसे उपचार करते?",
    },
  ],
  placeholderIdle: "डोळ्यांची काळजी आणि उपचारांबद्दल नेत्राला विचारा...",
  micHttpsHint: "व्हॉइस इनपुटसाठी HTTPS (किंवा localhost) आवश्यक आहे.",
  sources: "स्रोत",
  copied: "कॉपी केले!",
  interruptedNotice: "उत्तर पूर्ण होण्यापूर्वी थांबले — खाली Retry दाबा.",
  resetTitle: "चॅट हटवून नव्याने सुरू करायचे का?",
  resetCancel: "रद्द करा",
  resetConfirm: "हटवा आणि सुरू करा",
  usingModel: "{model} वापरले जात आहे.",
  usingFallbackModel: "अधिक ट्रॅफिकमुळे तात्पुरते {model} वापरले जात आहे.",
  quotaDisabledToday: "अधिक ट्रॅफिकमुळे ही सुविधा तात्पुरती बंद आहे.",
  quotaDisabledWait: "अधिक ट्रॅफिकमुळे ही सुविधा तात्पुरती बंद आहे ({wait} नंतर प्रयत्न करा).",
  chatInterruptedError: "उत्तर पूर्ण होण्यापूर्वी AI कनेक्शन तुटले. कृपया पुन्हा प्रयत्न करा.",
  chatServiceBusyError: "AI सेवेचे कनेक्शन तात्पुरते खंडित झाले आहे किंवा व्यस्त आहे. कृपया पुन्हा प्रयत्न करा.",
  chatGenerateFailedError: "उत्तर तयार करताना काहीतरी चूक झाली. कृपया पुन्हा प्रयत्न करा.",
  chatSafetyBlockedError: "सुरक्षा फिल्टरमुळे उत्तर मध्यभागी थांबले. कृपया तुमचा प्रश्न बदलून पुन्हा विचारा.",
  chatBadRequestError: "ही विनंती प्रक्रिया करता आली नाही. कृपया प्रश्न बदलून पुन्हा प्रयत्न करा.",
  chatEmptyQuestionError: "पाठवण्यापूर्वी कृपया प्रश्न लिहा.",
  chatMessageTooLongError: "तुमचा संदेश खूप मोठा आहे. कृपया तो लहान करून पुन्हा प्रयत्न करा.",
  serviceUnconfiguredError: "सर्व्हर कॉन्फिगरेशनमुळे सहाय्यक सेवा सध्या उपलब्ध नाही.",
  rateLimitWaitSecondsError: "अधिक ट्रॅफिकमुळे मर्यादा पूर्ण झाली — कृपया {wait} थांबून पुन्हा प्रयत्न करा.",
  rateLimitSoonError: "अधिक ट्रॅफिकमुळे मर्यादा पूर्ण झाली — कृपया काही सेकंद थांबून पुन्हा प्रयत्न करा.",
  rateLimitDailyError: "अधिक ट्रॅफिकमुळे दैनंदिन मर्यादा पूर्ण झाली — कृपया नंतर पुन्हा प्रयत्न करा.",
  voiceAudioTooLargeError: "ऑडिओ रेकॉर्डिंग खूप मोठी आहे. कृपया 10 MB पेक्षा लहान क्लिप वापरा.",
  voiceUnsupportedFormatError: "असमर्थित ऑडिओ फॉरमॅट. कृपया दुसरा ब्राउझर किंवा मायक्रोफोन वापरून पहा.",
};

const BN_STRINGS: UiStrings = {
  ...EN_STRINGS,
  brandName: "নেত্রা",
  backToHome: "হোমে ফিরে যান",
  headerBadge: "আয়ুর্বেদিক সহায়ক",
  headerContentPrefix: "তথ্যসূত্র:",
  headerUnofficialDemo: "বেসরকারি ডেমো",
  responseLanguageLabel: "উত্তরের ভাষা",
  toggleTheme: "থিম পরিবর্তন করুন",
  retry: "আবার চেষ্টা করুন",
  heroTitle: "নেত্রার সাথে পরিচিত হন",
  heroSubtitleBefore: "আয়ুর্বেদিক চক্ষু চিকিৎসা, পণ্য এবং হাসপাতালের ঐতিহ্যের সহায়িকা — সূত্র:",
  heroDisclaimer: "স্বাধীন RAG প্রকল্প · শ্রীধরেয়মের সাথে আনুষ্ঠানিকভাবে যুক্ত নয়",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "আয়ুর্বেদিক চক্ষু চিকিৎসা",
      description: "নেত্র তর্পণ ও চোখের যত্ন",
      prompt: "দৃষ্টিশক্তি ও চোখের ক্লান্তির জন্য শ্রীধরেয়ম কী কী বিশেষ আয়ুর্বেদিক চিকিৎসা প্রদান করে?",
    },
    {
      icon: "🌿",
      title: "সুনেত্র হার্বাল আই ড্রপস",
      description: "দৈনন্দিন চোখের সুরক্ষায়",
      prompt: "শ্রীধরেয়ম সুনেত্র হার্বাল আই ড্রপসের উপাদান ও উপকারিতা কী?",
    },
    {
      icon: "🏥",
      title: "হাসপাতাল ও ঐতিহ্য",
      description: "কূত্তাট্টুকুলম ও নেল্লিয়াক্কাট্টু মনা",
      prompt: "শ্রীধরেয়ম আয়ুর্বেদিক চক্ষু হাসপাতালের ইতিহাস, কেরালার অবস্থান এবং ঐতিহ্য সম্পর্কে বলুন।",
    },
    {
      icon: "🩺",
      title: "দীর্ঘমেয়াদী চোখের রোগ",
      description: "ডায়াবেটিক রেটিনোপ্যাথি ও গ্লুকোমা",
      prompt: "ডায়াবেটিক রেটিনোপ্যাথি, গ্লুকোমা এবং ম্যাকুলার ডিজেনারেশন কীভাবে শ্রীধরেয়মে চিকিৎসা করা হয়?",
    },
  ],
  placeholderIdle: "চোখের যত্ন ও চিকিৎসা সম্পর্কে নেত্রাকে জিজ্ঞাসা করুন...",
  placeholderRecording: "শুনছি...",
  placeholderTranscribing: "ভয়েস লেখা হচ্ছে...",
  micHttpsHint: "ভয়েস ইনপুটের জন্য HTTPS (অথবা localhost) প্রয়োজন।",
  sources: "সূত্র",
  copied: "কপি হয়েছে!",
  interruptedNotice: "উত্তর সম্পূর্ণ হওয়ার আগেই থেমে গেছে — নিচে Retry চাপুন।",
  resetTitle: "চ্যাট মুছে নতুন করে শুরু করবেন?",
  resetCancel: "বাতিল",
  resetConfirm: "মুছে শুরু করুন",
  usingModel: "{model} ব্যবহৃত হচ্ছে।",
  usingFallbackModel: "অতিরিক্ত ট্র্যাফিকের কারণে সাময়িকভাবে {model} ব্যবহৃত হচ্ছে।",
  quotaDisabledToday: "অতিরিক্ত ট্র্যাফিকের কারণে এই সুবিধাটি সাময়িকভাবে বন্ধ আছে।",
  quotaDisabledWait: "অতিরিক্ত ট্র্যাফিকের কারণে এই সুবিধাটি সাময়িকভাবে বন্ধ ({wait} পর চেষ্টা করুন)।",
  chatInterruptedError: "উত্তর শেষ হওয়ার আগেই AI সংযোগ বিচ্ছিন্ন হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
  chatServiceBusyError: "AI পরিষেবার সংযোগ সাময়িকভাবে বিচ্ছিন্ন বা ব্যস্ত। অনুগ্রহ করে আবার চেষ্টা করুন।",
  chatGenerateFailedError: "উত্তর তৈরি করার সময় একটি ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
  chatSafetyBlockedError: "নিরাপত্তা ফিল্টারের কারণে উত্তর মাঝপথে থেমে গেছে। প্রশ্নটি একটু বদলে আবার চেষ্টা করুন।",
  chatBadRequestError: "এই অনুরোধটি প্রক্রিয়া করা যায়নি। অনুগ্রহ করে প্রশ্নটি পরিবর্তন করে আবার চেষ্টা করুন।",
  chatEmptyQuestionError: "পাঠানোর আগে অনুগ্রহ করে একটি প্রশ্ন লিখুন।",
  chatMessageTooLongError: "আপনার বার্তাটি খুব দীর্ঘ। অনুগ্রহ করে ছোট করে আবার চেষ্টা করুন।",
  serviceUnconfiguredError: "সার্ভার কনফিগারেশনের কারণে সহকারী পরিষেবাটি এখন উপলব্ধ নয়।",
  rateLimitWaitSecondsError: "অতিরিক্ত ট্র্যাফিকের কারণে সীমা পূর্ণ হয়েছে — অনুগ্রহ করে {wait} অপেক্ষা করে আবার চেষ্টা করুন।",
  rateLimitSoonError: "অতিরিক্ত ট্র্যাফিকের কারণে সীমা পূর্ণ হয়েছে — কয়েক সেকেন্ড অপেক্ষা করে আবার চেষ্টা করুন।",
  rateLimitDailyError: "অতিরিক্ত ট্র্যাফিকের কারণে দৈনিক সীমা পূর্ণ হয়েছে — অনুগ্রহ করে পরে আবার চেষ্টা করুন।",
  voiceAudioTooLargeError: "অডিও রেকর্ডিংটি খুব বড়। অনুগ্রহ করে ১০ MB-এর কম ক্লিপ ব্যবহার করুন।",
  voiceUnsupportedFormatError: "অসমর্থিত অডিও ফরম্যাট। অনুগ্রহ করে অন্য ব্রাউজার বা মাইক্রোফোন ব্যবহার করুন।",
};

const GU_STRINGS: UiStrings = {
  ...EN_STRINGS,
  brandName: "નેત્રા",
  backToHome: "હોમ પર પાછા જાઓ",
  headerBadge: "આયુર્વેદિક માર્ગદર્શક",
  headerContentPrefix: "માહિતી સ્ત્રોત:",
  headerUnofficialDemo: "બિનસત્તાવાર ડેમો",
  responseLanguageLabel: "જવાબની ભાષા",
  toggleTheme: "થીમ બદલો",
  retry: "ફરી પ્રયાસ કરો",
  heroTitle: "નેત્રાને મળો",
  heroSubtitleBefore: "આયુર્વેદિક નેત્ર ચિકિત્સા, ઉત્પાદનો અને હોસ્પિટલ વારસા માટે તમારું માર્ગદર્શન — સ્ત્રોત:",
  heroDisclaimer: "સ્વતંત્ર RAG લર્નિંગ પ્રોજેક્ટ · શ્રીધરેયમ્ સાથે સત્તાવાર જોડાણ નથી",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "આયુર્વેદિક નેત્ર ચિકિત્સા",
      description: "નેત્ર તર્પણ અને આંખની સંભાળ",
      prompt: "દ્રષ્ટિ સંભાળ અને આંખના થાક માટે શ્રીધરેયમ્ કઈ વિશેષ આયુર્વેદિક સારવાર આપે છે?",
    },
    {
      icon: "🌿",
      title: "સુનેત્ર હર્બલ આઈ ડ્રોપ્સ",
      description: "રોજિંદી આંખની સંભાળ માટે",
      prompt: "શ્રીધરેયમ્ સુનેત્ર હર્બલ આઈ ડ્રોપ્સના ઘટકો અને ફાયદા શું છે?",
    },
    {
      icon: "🏥",
      title: "હોસ્પિટલ અને વારસો",
      description: "કૂત્તાટ્ટુકુલમ અને નેલ્લિયાક્કટ્ટુ મના",
      prompt: "શ્રીધરેયમ્ આયુર્વેદિક આઈ હોસ્પિટલની પૃષ્ઠભૂમિ, કેરળમાં સ્થાન અને વારસા વિશે જણાવો.",
    },
    {
      icon: "🩺",
      title: "જૂના નેત્ર રોગો",
      description: "ડાયાબિટીક રેટિનોપથી અને ગ્લુકોમા",
      prompt: "શ્રીધરેયમ્ ડાયાબિટીક રેટિનોપથી, ગ્લુકોમા અને મેક્યુલર ડિજનરેશનની સારવાર કેવી રીતે કરે છે?",
    },
  ],
  placeholderIdle: "આંખની સંભાળ અને સારવાર વિશે નેત્રાને પૂછો...",
  placeholderRecording: "સાંભળી રહ્યું છે...",
  placeholderTranscribing: "અવાજ લખાય છે...",
  micHttpsHint: "વોઇસ ઇનપુટ માટે HTTPS (અથવા localhost) જરૂરી છે.",
  sources: "સ્ત્રોતો",
  copied: "કૉપિ થયું!",
  interruptedNotice: "જવાબ અધવચ્ચે અટક્યો — નીચે Retry દબાવો.",
  resetTitle: "ચેટ કાઢી નાખીને નવેસરથી શરૂ કરવું છે?",
  resetCancel: "રદ કરો",
  resetConfirm: "કાઢીને શરૂ કરો",
  usingModel: "{model} વપરાઈ રહ્યું છે.",
  usingFallbackModel: "વધુ ટ્રાફિકને કારણે અસ્થાયી રૂપે {model} વપરાઈ રહ્યું છે.",
  quotaDisabledToday: "વધુ ટ્રાફિકને કારણે આ સુવિધા અસ્થાયી રૂપે બંધ છે.",
  quotaDisabledWait: "વધુ ટ્રાફિકને કારણે આ સુવિધા અસ્થાયી રૂપે બંધ છે ({wait} માં ફરી પ્રયાસ કરો).",
  chatInterruptedError: "જવાબ પૂરો થાય તે પહેલાં AI કનેક્શન તૂટી ગયું. કૃપા કરીને ફરી પ્રયાસ કરો.",
  chatServiceBusyError: "AI સેવા કનેક્શન અસ્થાયી રૂપે વિક્ષેપિત અથવા વ્યસ્ત છે. કૃપા કરીને ફરી પ્રયાસ કરો.",
  chatGenerateFailedError: "જવાબ બનાવતી વખતે કંઈક ખોટું થયું. કૃપા કરીને ફરી પ્રયાસ કરો.",
  chatSafetyBlockedError: "સુરક્ષા ફિલ્ટરને કારણે જવાબ અધવચ્ચે અટક્યો. કૃપા કરીને પ્રશ્ન બદલીને ફરી પૂછો.",
  chatBadRequestError: "આ વિનંતી પર પ્રક્રિયા થઈ શકી નથી. કૃપા કરીને પ્રશ્ન બદલીને ફરી પ્રયાસ કરો.",
  chatEmptyQuestionError: "મોકલતા પહેલા કૃપા કરીને પ્રશ્ન દાખલ કરો.",
  chatMessageTooLongError: "તમારો સંદેશ ખૂબ લાંબો છે. કૃપા કરીને ટૂંકો કરીને ફરી પ્રયાસ કરો.",
  serviceUnconfiguredError: "સર્વર ગોઠવણીને કારણે સહાયક સેવા હાલમાં ઉપલબ્ધ નથી.",
  rateLimitWaitSecondsError: "વધુ ટ્રાફિકને કારણે મર્યાદા પૂર્ણ થઈ — કૃપા કરીને {wait} રાહ જોઈ ફરી પ્રયાસ કરો.",
  rateLimitSoonError: "વધુ ટ્રાફિકને કારણે મર્યાદા પૂર્ણ થઈ — થોડી સેકંડ રાહ જોઈ ફરી પ્રયાસ કરો.",
  rateLimitDailyError: "વધુ ટ્રાફિકને કારણે દૈનિક મર્યાદા પૂર્ણ થઈ — કૃપા કરીને પછીથી ફરી પ્રયાસ કરો.",
  voiceAudioTooLargeError: "ઓડિયો રેકોર્ડિંગ ખૂબ મોટું છે. કૃપા કરીને 10 MB થી ઓછી ક્લિપ રાખો.",
  voiceUnsupportedFormatError: "અસમર્થિત ઓડિયો ફોર્મેટ. કૃપા કરીને અન્ય બ્રાઉઝર અથવા માઇક્રોફોન અજમાવો.",
};

const AR_STRINGS: UiStrings = {
  ...EN_STRINGS,
  brandName: "نيترا",
  backToHome: "العودة إلى الرئيسية",
  headerBadge: "دليل الأيورفيدا",
  headerContentPrefix: "المحتوى من",
  headerUnofficialDemo: "عرض تجريبي غير رسمي",
  responseLanguageLabel: "لغة الرد",
  toggleTheme: "تبديل المظهر",
  muteAutoVoice: "كتم الرد الصوتي التلقائي",
  enableAutoVoice: "تفعيل الرد الصوتي التلقائي",
  voiceRepliesFeature: "الردود الصوتية",
  chatFeature: "المحادثة",
  voiceInputFeature: "الإدخال الصوتي",
  retry: "إعادة المحاولة",
  dismissError: "إغلاق الخطأ",
  heroTitle: "تعرّف على نيترا",
  heroSubtitleBefore:
    "دليلك الأيورفيدي للعناية بالعيون والعلاجات والمنتجات وتراث المستشفى من",
  heroDisclaimer: "مشروع تعليمي مستقل · غير تابع رسمياً لـ Sreedhareeyam",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "رعاية العيون بالأيورفيدا",
      description: "علاجات نيترا تارپانا والعين",
      prompt: "ما هي علاجات العيون الأيورفيدية المتخصصة التي يقدمها مستشفى Sreedhareeyam لإجهاد العين وتحسين الرؤية؟",
    },
    {
      icon: "🌿",
      title: "قطرات سونيترا العشبية",
      description: "تركيبة نباتية لصفاء العين يومياً",
      prompt: "ما هي مكونات وفوائد قطرات Sunetra العشبية من Sreedhareeyam؟",
    },
    {
      icon: "🏥",
      title: "المستشفى والتراث",
      description: "كوثاتوكولام وتراث نيلياكاتو مانا",
      prompt: "حدثني عن تاريخ مستشفى Sreedhareeyam لطب العيون وموقعه في كيرالا وتراثه العائلي.",
    },
    {
      icon: "🩺",
      title: "أمراض العيون المزمنة",
      description: "اعتلال الشبكية السكري والزرق",
      prompt: "كيف يعالج Sreedhareeyam حالات مثل اعتلال الشبكية السكري والزرق والتنكس البقعي؟",
    },
  ],
  scrollToTop: "الانتقال إلى الأعلى",
  placeholderIdle: "اسأل نيترا عن العناية بالعيون والعلاجات...",
  placeholderRecording: "جارٍ الاستماع... توقف للإرسال التلقائي أو اضغط إرسال",
  placeholderTranscribing: "جارٍ تحويل الصوت إلى نص...",
  clearInput: "مسح النص",
  micHttpsHint: "يتطلب الإدخال الصوتي HTTPS (أو localhost).",
  sendMessage: "إرسال الرسالة",
  developedBy: "تطوير:",
  sources: "المصادر",
  copied: "تم النسخ!",
  interruptedNotice: "انقطع الرد قبل اكتماله — اضغط إعادة المحاولة بالأسفل.",
  resetTitle: "حذف المحادثة والبدء من جديد؟",
  resetDescription: "سيؤدي الرجوع إلى حذف رسائل المحادثة الحالية نهائياً.",
  resetCancel: "إلغاء",
  resetConfirm: "حذف والبدء من جديد",
  usingModel: "يتم استخدام {model}.",
  usingFallbackModel: "يتم استخدام {model} مؤقتاً بسبب ارتفاع الضغط.",
  quotaDisabledToday: "تم إيقاف هذه الميزة مؤقتاً بسبب ارتفاع الضغط.",
  quotaDisabledWait: "تم إيقاف هذه الميزة مؤقتاً بسبب الضغط (أعد المحاولة خلال {wait}).",
  chatInterruptedError: "انقطع اتصال الذكاء الاصطناعي قبل اكتمال الرد. يرجى إعادة المحاولة.",
  chatServiceBusyError: "انقطع اتصال خدمة الذكاء الاصطناعي مؤقتاً أو أنها مشغولة. يرجى المحاولة مرة أخرى.",
  chatGenerateFailedError: "حدث خطأ أثناء إنشاء الرد. يرجى إعادة المحاولة.",
  chatSafetyBlockedError: "توقف الرد مبكراً بسبب عوامل الأمان. يرجى إعادة صياغة سؤالك.",
  chatBadRequestError: "تعذرت معالجة هذا الطلب. يرجى إعادة صياغة سؤالك والمحاولة مرة أخرى.",
  chatEmptyQuestionError: "يرجى كتابة سؤال قبل الإرسال.",
  chatMessageTooLongError: "رسالتك طويلة جداً. يرجى تقصير السؤال وإعادة المحاولة.",
  serviceUnconfiguredError: "خدمة المساعد غير متوفرة حالياً بسبب إعدادات الخادم.",
  rateLimitWaitSecondsError: "تم الوصول إلى الحد المسموح بسبب ارتفاع الضغط — يرجى الانتظار {wait} والمحاولة مجدداً.",
  rateLimitSoonError: "تم الوصول إلى الحد المسموح بسبب كثرة الطلبات — يرجى الانتظار لبضع ثوانٍ وإعادة المحاولة.",
  rateLimitDailyError: "تم الوصول إلى الحد اليومي بسبب ارتفاع الضغط — يرجى المحاولة لاحقاً.",
  voiceAudioTooLargeError: "التسجيل الصوتي كبير جداً. يرجى إبقاء المقطع أقل من 10 ميجابايت.",
  voiceUnsupportedFormatError: "تنسيق صوتي غير مدعوم. يرجى تجربة متصفح أو ميكروفون آخر.",
};

const ES_STRINGS: UiStrings = {
  ...EN_STRINGS,
  brandName: "Netra",
  backToHome: "Volver al inicio",
  headerBadge: "Guía Ayurvédica",
  headerContentPrefix: "Contenido de",
  headerUnofficialDemo: "Demo no oficial",
  responseLanguageLabel: "Idioma de respuesta",
  toggleTheme: "Cambiar tema",
  muteAutoVoice: "Silenciar respuestas de voz automáticas",
  enableAutoVoice: "Activar respuestas de voz automáticas",
  voiceRepliesFeature: "Respuestas de voz",
  chatFeature: "Chat",
  voiceInputFeature: "Entrada de voz",
  retry: "Reintentar",
  dismissError: "Cerrar error",
  heroTitle: "Conoce a Netra",
  heroSubtitleBefore:
    "Tu guía ayurvédica de cuidado ocular (Netra Chikitsa) sobre tratamientos, productos y legado desde",
  heroDisclaimer: "Proyecto educativo RAG independiente · No afiliado oficialmente a Sreedhareeyam",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "Cuidado Ocular Ayurvédico",
      description: "Netra Tarpana y tratamientos oculares",
      prompt: "¿Qué tratamientos oculares ayurvédicos especializados ofrece Sreedhareeyam para la fatiga visual?",
    },
    {
      icon: "🌿",
      title: "Gotas Herbales Sunetra",
      description: "Fórmula botánica de uso diario",
      prompt: "¿Cuáles son los ingredientes y beneficios de las gotas herbales Sunetra de Sreedhareeyam?",
    },
    {
      icon: "🏥",
      title: "Hospital y Legado",
      description: "Koothattukulam y Nelliakkattu Mana",
      prompt: "Cuéntame sobre la historia del Hospital Oftalmológico Ayurvédico Sreedhareeyam, su ubicación en Kerala y su legado.",
    },
    {
      icon: "🩺",
      title: "Afecciones Oculares Crónicas",
      description: "Retinopatía diabética y glaucoma",
      prompt: "¿Cómo trata Sreedhareeyam afecciones como la retinopatía diabética, el glaucoma y la degeneración macular?",
    },
  ],
  scrollToTop: "Subir",
  placeholderIdle: "Pregunta a Netra sobre salud ocular y tratamientos...",
  placeholderRecording: "Escuchando... haz una pausa para enviar o pulsa enviar",
  placeholderTranscribing: "Transcribiendo voz...",
  clearInput: "Borrar texto",
  micHttpsHint: "La entrada de voz requiere HTTPS (o localhost).",
  sendMessage: "Enviar mensaje",
  developedBy: "Desarrollado por",
  sources: "Fuentes",
  copied: "¡Copiado!",
  interruptedNotice: "La respuesta se interrumpió antes de terminar — pulsa Reintentar abajo.",
  resetTitle: "¿Borrar el chat y empezar de nuevo?",
  resetDescription: "Volver atrás eliminará permanentemente los mensajes e historial de este chat.",
  resetCancel: "Cancelar",
  resetConfirm: "Borrar y reiniciar",
  usingModel: "Usando {model}.",
  usingFallbackModel: "Usando {model} temporalmente debido a alto tráfico.",
  quotaDisabledToday: "Esta función está desactivada temporalmente debido a alto tráfico.",
  quotaDisabledWait: "Esta función está desactivada temporalmente debido a alto tráfico (reintenta en {wait}).",
  chatInterruptedError: "La conexión con la IA se interrumpió antes de terminar. Inténtalo de nuevo.",
  chatServiceBusyError: "La conexión con el servicio de IA está ocupada o interrumpida temporalmente. Inténtalo de nuevo.",
  chatGenerateFailedError: "Algo salió mal al generar la respuesta. Inténtalo de nuevo.",
  chatSafetyBlockedError: "La respuesta se detuvo por filtros de seguridad. Intenta reformular tu pregunta.",
  chatBadRequestError: "No se pudo procesar esa solicitud. Reformula tu pregunta e inténtalo de nuevo.",
  chatEmptyQuestionError: "Escribe una pregunta antes de enviar.",
  chatMessageTooLongError: "Tu mensaje es demasiado largo. Acórtalo e inténtalo de nuevo.",
  serviceUnconfiguredError: "El servicio del asistente no está disponible por configuración del servidor.",
  rateLimitWaitSecondsError: "Límite alcanzado por alto tráfico — espera {wait} e inténtalo de nuevo.",
  rateLimitSoonError: "Límite alcanzado por muchas solicitudes — espera unos segundos e inténtalo de nuevo.",
  rateLimitDailyError: "Límite diario alcanzado por alto tráfico — vuelve a intentarlo más tarde.",
  voiceAudioTooLargeError: "La grabación de audio es demasiado grande. Mantén los clips por debajo de 10 MB.",
  voiceUnsupportedFormatError: "Formato de audio no compatible. Prueba con otro navegador o micrófono.",
};

const FR_STRINGS: UiStrings = {
  ...EN_STRINGS,
  brandName: "Netra",
  backToHome: "Retour à l'accueil",
  headerBadge: "Guide Ayurvédique",
  headerContentPrefix: "Contenu de",
  headerUnofficialDemo: "Démo non officielle",
  responseLanguageLabel: "Langue de réponse",
  toggleTheme: "Changer de thème",
  muteAutoVoice: "Couper la lecture vocale auto",
  enableAutoVoice: "Activer la lecture vocale auto",
  voiceRepliesFeature: "Réponses vocales",
  chatFeature: "Discussion",
  voiceInputFeature: "Saisie vocale",
  retry: "Réessayer",
  dismissError: "Fermer l'erreur",
  heroTitle: "Découvrez Netra",
  heroSubtitleBefore:
    "Votre guide ayurvédique pour les soins oculaires (Netra Chikitsa), produits et l'héritage de",
  heroDisclaimer: "Projet pédagogique RAG indépendant · Non affilié officiellement à Sreedhareeyam",
  suggestedPrompts: [
    {
      icon: "👁️",
      title: "Soins Oculaires Ayurvédiques",
      description: "Netra Tarpana et soins des yeux",
      prompt: "Quels traitements oculaires ayurvédiques spécialisés Sreedhareeyam propose-t-il pour la fatigue visuelle ?",
    },
    {
      icon: "🌿",
      title: "Gouttes Herbales Sunetra",
      description: "Formule botanique au quotidien",
      prompt: "Quels sont les ingrédients et les bienfaits des gouttes oculaires Sunetra de Sreedhareeyam ?",
    },
    {
      icon: "🏥",
      title: "Hôpital & Héritage",
      description: "Koothattukulam & Nelliakkattu Mana",
      prompt: "Parlez-moi de l'histoire de l'hôpital ophtalmologique ayurvédique Sreedhareeyam, de sa localisation au Kerala et de son héritage.",
    },
    {
      icon: "🩺",
      title: "Affections Oculaires Chroniques",
      description: "Rétinopathie diabétique & glaucome",
      prompt: "Comment Sreedhareeyam prend-il en charge la rétinopathie diabétique, le glaucome et la dégénérescence maculaire ?",
    },
  ],
  scrollToTop: "Haut de page",
  placeholderIdle: "Posez une question à Netra sur la santé des yeux...",
  placeholderRecording: "Écoute en cours... faites une pause pour envoyer",
  placeholderTranscribing: "Transcription vocale...",
  clearInput: "Effacer",
  micHttpsHint: "La saisie vocale nécessite HTTPS (ou localhost).",
  sendMessage: "Envoyer",
  developedBy: "Développé par",
  sources: "Sources",
  copied: "Copié !",
  interruptedNotice: "Réponse interrompue — appuyez sur Réessayer ci-dessous.",
  resetTitle: "Supprimer la discussion et recommencer ?",
  resetDescription: "Revenir en arrière supprimera définitivement l'historique de cette discussion.",
  resetCancel: "Annuler",
  resetConfirm: "Supprimer & recommencer",
  usingModel: "Modèle utilisé : {model}.",
  usingFallbackModel: "Utilisation temporaire de {model} en raison du trafic.",
  quotaDisabledToday: "Cette fonctionnalité est temporairement indisponible en raison du trafic.",
  quotaDisabledWait: "Cette fonctionnalité est temporairement indisponible en raison du trafic (réessayez dans {wait}).",
  chatInterruptedError: "La connexion avec l'IA a été interrompue avant la fin de la réponse. Veuillez réessayer.",
  chatServiceBusyError: "La connexion au service d'IA est temporairement interrompue ou occupée. Veuillez réessayer.",
  chatGenerateFailedError: "Une erreur s'est produite lors de la génération de la réponse. Veuillez réessayer.",
  chatSafetyBlockedError: "La réponse a été arrêtée par les filtres de sécurité. Essayez de reformuler votre question.",
  chatBadRequestError: "Cette requête n'a pas pu être traitée. Reformulez votre question et réessayez.",
  chatEmptyQuestionError: "Veuillez saisir une question avant d'envoyer.",
  chatMessageTooLongError: "Votre message est trop long. Veuillez le raccourcir et réessayer.",
  serviceUnconfiguredError: "Le service d'assistant est actuellement indisponible en raison de la configuration du serveur.",
  rateLimitWaitSecondsError: "Limite atteinte en raison du trafic — veuillez patienter {wait} et réessayer.",
  rateLimitSoonError: "Limite atteinte — trop de requêtes en ce moment. Patientez quelques secondes et réessayez.",
  rateLimitDailyError: "Quota quotidien atteint en raison du trafic — veuillez réessayer plus tard.",
  voiceAudioTooLargeError: "L'enregistrement audio est trop volumineux. Veuillez limiter la taille à moins de 10 Mo.",
  voiceUnsupportedFormatError: "Format audio non pris en charge. Essayez un autre navigateur ou microphone.",
};

const TRANSLATIONS: Record<string, UiStrings> = {
  auto: EN_STRINGS,
  en: EN_STRINGS,
  ml: ML_STRINGS,
  hi: HI_STRINGS,
  ta: TA_STRINGS,
  kn: KN_STRINGS,
  te: TE_STRINGS,
  mr: MR_STRINGS,
  bn: BN_STRINGS,
  gu: GU_STRINGS,
  ar: AR_STRINGS,
  es: ES_STRINGS,
  fr: FR_STRINGS,
};

export function getUiStrings(languageId?: string | null): UiStrings {
  const key = languageId?.trim().toLowerCase() ?? "en";
  return TRANSLATIONS[key] ?? EN_STRINGS;
}
