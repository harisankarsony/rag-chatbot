/**
 * Top-level chat shell connecting Vercel AI SDK `useChat()` streaming to `/api/chat`,
 * automatic language detection + localized UI syncing, voice input, progressive PCM/WAV
 * speech playback, and live quota status indicators.
 */

"use client";

import { getUiStrings, loadUiStrings, type UiStrings } from "@/lib/i18n";
import { detectLanguageFromText } from "@/lib/language-detect";
import { DEFAULT_LANGUAGE_ID, SUPPORTED_LANGUAGES } from "@/lib/languages";
import {
  playStreamingPcmResponse,
  unlockPcmAudioContext,
} from "@/lib/pcm-player";
import {
  DEFAULT_FEATURE_STATUS_MAP,
  formatModelTooltip,
  formatQuotaDisabledMessage,
  localizeErrorMessage,
  parseQuotaStatusFromResponse,
  type ClientFeatureAvailability,
  type ClientFeatureStatusMap,
} from "@/lib/quota-client";
import { cn } from "@/lib/utils";
import { ChatMessage, Source, type TtsPlaybackStatus } from "@/types";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  AlertCircle,
  ArrowLeft,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import ChatInput from "./chat-input";
import LanguageSelect from "./language-select";
import MessageList from "./message-list";
import QuotaHint from "./quota-hint";
import ThemeToggle from "./theme-toggle";

const ResetChatDialog = dynamic(() => import("./reset-chat-dialog"), {
  ssr: false,
});

const LANGUAGE_STORAGE_KEY = "rag-chat-language";
const SOUND_STORAGE_KEY = "rag-chat-auto-sound";
const QUOTA_CACHE_KEY = "rag-chat-quota-cache";
const PREF_CHANGE_EVENT = "rag-chat-pref-change";
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

const fallbackPrefs: Record<string, string> = {
  [LANGUAGE_STORAGE_KEY]: DEFAULT_LANGUAGE_ID,
  [SOUND_STORAGE_KEY]: "1",
};

function isSupportedLanguageId(id: string | null | undefined): id is string {
  return Boolean(id && SUPPORTED_LANGUAGES.some((lang) => lang.id === id));
}

function subscribePreferences(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (
      !event.key ||
      event.key === LANGUAGE_STORAGE_KEY ||
      event.key === SOUND_STORAGE_KEY
    ) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(PREF_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PREF_CHANGE_EVENT, callback);
  };
}

function readPreference(
  key: string,
  validate?: (value: string) => boolean,
): string {
  const defaultValue = fallbackPrefs[key] ?? "";
  if (typeof window === "undefined") return defaultValue;
  try {
    const saved = window.localStorage.getItem(key);
    if (saved !== null && (!validate || validate(saved))) {
      return saved;
    }
  } catch {
    // Ignore storage read failures in restricted browser modes
  }
  return defaultValue;
}

function writePreference(key: string, value: string) {
  fallbackPrefs[key] = value;
  if (typeof window !== "undefined") {
    if (key === LANGUAGE_STORAGE_KEY && typeof document !== "undefined") {
      const root = document.documentElement;
      root.dataset.chatLang = value;
      root.lang = value === "auto" ? "en" : value;
      root.dir = value === "ar" ? "rtl" : "ltr";
    } else if (key === SOUND_STORAGE_KEY && typeof document !== "undefined") {
      document.documentElement.dataset.chatSound = value;
    }
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage write failures (e.g. private browsing quota)
    }
    window.dispatchEvent(new Event(PREF_CHANGE_EVENT));
  }
}

function getLanguagePreferenceSnapshot(): string {
  return readPreference(LANGUAGE_STORAGE_KEY, isSupportedLanguageId);
}

function persistDetectedLanguage(detectedLang: string): boolean {
  const normalized = detectedLang.trim().toLowerCase();
  if (!isSupportedLanguageId(normalized) || normalized === "auto") return false;
  if (getLanguagePreferenceSnapshot() !== normalized) {
    writePreference(LANGUAGE_STORAGE_KEY, normalized);
  }
  return true;
}

function removeCancelledTurnMessages(
  prev: UIMessage[],
  userMsgId: string | null,
  abortedAssistantId?: string,
): UIMessage[] {
  let next = prev;
  if (userMsgId) {
    const userIdx = next.findIndex((m) => m.id === userMsgId);
    if (userIdx !== -1) {
      next = next.slice(0, userIdx);
    }
  } else if (abortedAssistantId) {
    const assistantIdx = next.findIndex((m) => m.id === abortedAssistantId);
    if (assistantIdx !== -1) {
      const hasPrecedingUser = next[assistantIdx - 1]?.role === "user";
      next = next.slice(
        0,
        hasPrecedingUser ? assistantIdx - 1 : assistantIdx,
      );
    }
  }

  let end = next.length;
  while (end > 0 && next[end - 1]?.role === "user") {
    end -= 1;
  }
  return end === next.length ? next : next.slice(0, end);
}

function getSoundPreferenceSnapshot(): string {
  return readPreference(
    SOUND_STORAGE_KEY,
    (val) => val === "1" || val === "0",
  );
}

function getUIMessageText(msg: UIMessage): string {
  if (!msg.parts || msg.parts.length === 0) return "";
  return msg.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("");
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function getUIMessageSources(msg: UIMessage): Source[] {
  if (!msg.parts || msg.parts.length === 0) return [];

  const seen = new Set<string>();
  const sources: Source[] = [];

  for (const part of msg.parts) {
    if (part.type !== "source-url") continue;
    const url = part.url?.trim();
    if (!url || !isSafeHttpUrl(url) || seen.has(url)) continue;
    seen.add(url);
    sources.push({
      url,
      title: part.title?.trim() ?? "",
    });
  }

  return sources;
}

function formatClientErrorMessage(err: Error, ui: UiStrings): string {
  const raw = err.message?.trim();
  if (!raw) return ui.genericError;

  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown };
      if (typeof parsed.error === "string" && parsed.error.trim()) {
        return localizeErrorMessage(parsed.error, ui);
      }
    } catch {
      // Fall through to plain-text handling
    }
  }

  return localizeErrorMessage(raw, ui);
}

export default function ChatContainer() {
  const [inputText, setInputText] = useState("");
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);
  const [interruptedMessageId, setInterruptedMessageId] = useState<
    string | null
  >(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [activeTtsMessageId, setActiveTtsMessageId] = useState<string | null>(
    null,
  );
  const [ttsStatus, setTtsStatus] = useState<TtsPlaybackStatus>("idle");
  const [featureStatus, setFeatureStatus] = useState<ClientFeatureStatusMap>(
    DEFAULT_FEATURE_STATUS_MAP,
  );

  const lastPromptRef = useRef("");
  const activeTurnUserIdRef = useRef<string | null>(null);
  const isCancellingRef = useRef(false);
  const rawMessagesRef = useRef<UIMessage[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pcmAudioCtxRef = useRef<AudioContext | null>(null);
  const pcmSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsRequestTokenRef = useRef(0);
  const autoSpokenIdsRef = useRef<Set<string>>(new Set());

  const language = useSyncExternalStore(
    subscribePreferences,
    getLanguagePreferenceSnapshot,
    () => DEFAULT_LANGUAGE_ID,
  );
  const autoSound =
    useSyncExternalStore(
      subscribePreferences,
      getSoundPreferenceSnapshot,
      () => "1",
    ) === "1";

  const [loadedLocales, setLoadedLocales] = useState<
    Partial<Record<string, UiStrings>>
  >({});

  const ui = useMemo(
    () => getUiStrings(language, loadedLocales),
    [language, loadedLocales],
  );
  const isRtl = language === "ar";

  const languageRef = useRef(language);
  const autoSoundRef = useRef(autoSound);
  const ttsStatusRef = useRef(ttsStatus);
  const featureStatusRef = useRef(featureStatus);
  const uiRef = useRef(ui);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    autoSoundRef.current = autoSound;
  }, [autoSound]);

  useEffect(() => {
    ttsStatusRef.current = ttsStatus;
  }, [ttsStatus]);

  useEffect(() => {
    featureStatusRef.current = featureStatus;
  }, [featureStatus]);

  useEffect(() => {
    uiRef.current = ui;
  }, [ui]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      root.dataset.chatLang = language;
      root.dataset.chatSound = autoSound ? "1" : "0";
      root.lang = language === "auto" ? "en" : language;
      root.dir = isRtl ? "rtl" : "ltr";
    }
    if (language === "en" || language === "auto") return;
    let active = true;
    void loadUiStrings(language).then((strings) => {
      if (!active) return;
      setLoadedLocales((prev) =>
        prev[language] === strings ? prev : { ...prev, [language]: strings },
      );
    });
    return () => {
      active = false;
    };
  }, [language, autoSound, isRtl]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const rafId = window.requestAnimationFrame(() => {
      document.documentElement.dataset.chatReady = "1";
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const root = document.documentElement;
    const ttsBlocked = !featureStatus.tts.available;
    const ttsFallback = !ttsBlocked && Boolean(featureStatus.tts.usingFallback);
    if (ttsBlocked) {
      root.dataset.ttsBlocked = "1";
      delete root.dataset.ttsFallback;
    } else {
      delete root.dataset.ttsBlocked;
      if (ttsFallback) {
        root.dataset.ttsFallback = "1";
      } else {
        delete root.dataset.ttsFallback;
      }
    }
    if (!featureStatus.transcribe.available) {
      root.dataset.micBlocked = "1";
    } else {
      delete root.dataset.micBlocked;
    }
    try {
      const now = Date.now();
      window.sessionStorage.setItem(
        QUOTA_CACHE_KEY,
        JSON.stringify({
          ttsBlockedUntil: ttsBlocked
            ? now + Math.max(1, featureStatus.tts.retryAfterSeconds) * 1000
            : 0,
          ttsUsingFallback: ttsFallback,
          micBlockedUntil: !featureStatus.transcribe.available
            ? now +
              Math.max(1, featureStatus.transcribe.retryAfterSeconds) * 1000
            : 0,
        }),
      );
    } catch {
      // Ignore sessionStorage errors in restricted browser modes
    }
  }, [featureStatus]);

  const applyDetectedLanguage = useCallback((detectedLang: string) => {
    if (!persistDetectedLanguage(detectedLang)) return;
    const normalized = detectedLang.trim().toLowerCase();
    languageRef.current = normalized;
  }, []);

  const refreshFeatureLimits = useCallback(async () => {
    try {
      const res = await fetch("/api/limits", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        features?: Partial<ClientFeatureStatusMap>;
      };
      if (data?.features) {
        setFeatureStatus((prev) => ({
          chat: data.features?.chat ?? prev.chat,
          transcribe: data.features?.transcribe ?? prev.transcribe,
          tts: data.features?.tts ?? prev.tts,
        }));
      }
    } catch {
      // Ignore silent quota refresh errors when offline
    }
  }, []);

  useEffect(() => {
    // Defer non-critical quota snapshot until browser idle so first paint stays unblocked.
    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(
        () => {
          void refreshFeatureLimits();
        },
        { timeout: 1000 },
      );
      return () => window.cancelIdleCallback(idleId);
    }
    const timer = window.setTimeout(() => {
      void refreshFeatureLimits();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [refreshFeatureLimits]);

  // Automatically re-check server quota once the shortest cooldown expires
  useEffect(() => {
    const blocked = (
      Object.values(featureStatus) as ClientFeatureAvailability[]
    ).filter((item) => !item.available);

    if (blocked.length === 0) return;

    const shortestWaitSeconds = Math.min(
      ...blocked.map((item) => Math.max(1, item.retryAfterSeconds)),
    );
    const delayMs = Math.min(shortestWaitSeconds + 1, 3600) * 1000;

    const timer = window.setTimeout(() => {
      void refreshFeatureLimits();
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [featureStatus, refreshFeatureLimits]);

  const stopTtsPlayback = useCallback(() => {
    ttsRequestTokenRef.current += 1;
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    for (const source of pcmSourcesRef.current) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-stopped AudioBufferSourceNode
      }
    }
    pcmSourcesRef.current.clear();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
    }
    setActiveTtsMessageId(null);
    setTtsStatus("idle");
  }, []);

  const revokeTtsCache = useCallback(() => {
    for (const objectUrl of ttsCacheRef.current.values()) {
      URL.revokeObjectURL(objectUrl);
    }
    ttsCacheRef.current.clear();
  }, []);

  // Synchronously unlock both HTMLAudioElement and AudioContext inside user gestures (iOS Safari)
  const unlockAudioElement = useCallback(() => {
    if (typeof window === "undefined") return;
    unlockPcmAudioContext(pcmAudioCtxRef, 24_000);
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    if (ttsStatusRef.current !== "idle") return;

    const audio = audioRef.current;
    const tokenAtUnlock = ttsRequestTokenRef.current;
    audio.muted = true;
    audio.src = SILENT_WAV_DATA_URI;
    audio
      .play()
      .then(() => {
        if (
          ttsRequestTokenRef.current === tokenAtUnlock &&
          ttsStatusRef.current === "idle"
        ) {
          audio.pause();
          audio.muted = false;
        }
      })
      .catch(() => {
        audio.muted = false;
      });
  }, []);

  const handleBeforeVoiceOrSend = useCallback(() => {
    stopTtsPlayback();
    unlockAudioElement();
  }, [stopTtsPlayback, unlockAudioElement]);

  const startTtsPlayback = useCallback(
    async (
      messageId: string,
      content: string,
      options: { isAuto?: boolean } = {},
    ) => {
      const isAuto = Boolean(options.isAuto);
      if (
        isAuto &&
        (!autoSoundRef.current || !featureStatusRef.current.tts.available)
      ) {
        return;
      }

      stopTtsPlayback();
      if (!isAuto) {
        setVoiceError(null);
        unlockPcmAudioContext(pcmAudioCtxRef, 24_000);
      }

      ttsRequestTokenRef.current += 1;
      const requestToken = ttsRequestTokenRef.current;

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;

      if (!isAuto) {
        audio.muted = true;
        audio.src = SILENT_WAV_DATA_URI;
        audio
          .play()
          .then(() => {
            if (ttsRequestTokenRef.current === requestToken) {
              audio.pause();
              audio.muted = false;
            }
          })
          .catch(() => {
            audio.muted = false;
          });
      }

      const currentLang =
        getLanguagePreferenceSnapshot() ||
        languageRef.current ||
        DEFAULT_LANGUAGE_ID;
      const cacheKey = `${messageId}:${currentLang}:${content.length}`;
      let objectUrl = ttsCacheRef.current.get(cacheKey);

      setActiveTtsMessageId(messageId);
      setTtsStatus("loading");

      try {
        if (!objectUrl) {
          const controller = new AbortController();
          ttsAbortRef.current = controller;

          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: content, language: currentLang }),
            signal: controller.signal,
          });

          const parsedQuota = parseQuotaStatusFromResponse(res);
          if (parsedQuota) {
            setFeatureStatus((prev) => ({ ...prev, tts: parsedQuota }));
          }

          if (ttsRequestTokenRef.current !== requestToken) return;

          if (!res.ok) {
            const errJson = (await res.json().catch(() => null)) as {
              error?: string;
            } | null;
            if (!isAuto && res.status !== 429) {
              setVoiceError(errJson?.error || uiRef.current.ttsPlayError);
            }
            setActiveTtsMessageId(null);
            setTtsStatus("idle");
            return;
          }

          const contentType =
            res.headers.get("content-type")?.toLowerCase() ?? "";
          const sampleRate =
            Number.parseInt(
              res.headers.get("X-Audio-Sample-Rate") || "24000",
              10,
            ) || 24_000;
          const channels =
            Number.parseInt(res.headers.get("X-Audio-Channels") || "1", 10) ||
            1;
          const audioCtx =
            pcmAudioCtxRef.current ??
            unlockPcmAudioContext(pcmAudioCtxRef, sampleRate);

          if (contentType.includes("audio/l16") && audioCtx) {
            await playStreamingPcmResponse({
              response: res,
              audioContext: audioCtx,
              sampleRate,
              channels,
              signal: controller.signal,
              activeSources: pcmSourcesRef.current,
              onFirstAudioScheduled: () => {
                if (ttsRequestTokenRef.current === requestToken) {
                  setTtsStatus("playing");
                }
              },
              onWavReady: (wavBlob) => {
                const existing = ttsCacheRef.current.get(cacheKey);
                if (existing) URL.revokeObjectURL(existing);
                ttsCacheRef.current.set(
                  cacheKey,
                  URL.createObjectURL(wavBlob),
                );
              },
            });

            if (ttsRequestTokenRef.current === requestToken) {
              setActiveTtsMessageId(null);
              setTtsStatus("idle");
            }
            return;
          }

          const blob = await res.blob();
          if (ttsRequestTokenRef.current !== requestToken) return;

          objectUrl = URL.createObjectURL(blob);
          ttsCacheRef.current.set(cacheKey, objectUrl);
        }

        if (ttsRequestTokenRef.current !== requestToken || !objectUrl) return;

        audio.pause();
        audio.muted = false;
        audio.defaultPlaybackRate = 1;
        audio.playbackRate = 1;
        audio.currentTime = 0;
        audio.src = objectUrl;
        audio.onended = () => {
          if (ttsRequestTokenRef.current === requestToken) {
            setActiveTtsMessageId(null);
            setTtsStatus("idle");
          }
        };
        audio.onerror = () => {
          if (ttsRequestTokenRef.current === requestToken) {
            setActiveTtsMessageId(null);
            setTtsStatus("idle");
            if (!isAuto) {
              setVoiceError(uiRef.current.ttsDeviceError);
            }
          }
        };

        await audio.play();
        if (ttsRequestTokenRef.current === requestToken) {
          setTtsStatus("playing");
        }
      } catch (err) {
        const errName = (err as { name?: string })?.name;
        if (errName === "AbortError") return;
        if (ttsRequestTokenRef.current === requestToken) {
          setActiveTtsMessageId(null);
          setTtsStatus("idle");
          if (isAuto && errName === "NotAllowedError") {
            // Browser prevented ungestured autoplay; Listen button stays ready
            return;
          }
          if (!isAuto) {
            setVoiceError(uiRef.current.ttsRetryNotice);
          }
        }
      } finally {
        if (ttsRequestTokenRef.current === requestToken) {
          ttsAbortRef.current = null;
        }
      }
    },
    [stopTtsPlayback],
  );

  const chatTransport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        fetch: async (input, init) => {
          const res = await window.fetch(input, init);
          const serverDetected = res.headers.get("X-Detected-Language");
          if (serverDetected) {
            persistDetectedLanguage(serverDetected);
          }
          const chatQuota = parseQuotaStatusFromResponse(res);
          if (chatQuota) {
            setFeatureStatus((prev) => ({ ...prev, chat: chatQuota }));
          }
          return res;
        },
      }),
    [],
  );

  const {
    messages: rawMessages,
    sendMessage,
    status,
    stop,
    setMessages: setRawMessages,
    error,
    clearError,
  } = useChat({
    transport: chatTransport,
    onFinish: ({ message, isAbort, isDisconnect, isError }) => {
      lastPromptRef.current = "";
      void refreshFeatureLimits();

      if (isAbort || isCancellingRef.current) {
        isCancellingRef.current = false;
        const cancelledUserId = activeTurnUserIdRef.current;
        activeTurnUserIdRef.current = null;
        setInterruptedMessageId(null);
        setFailedPrompt(null);
        setRawMessages((prev) =>
          removeCancelledTurnMessages(prev, cancelledUserId, message?.id),
        );
        return;
      }

      if (!isError && !isDisconnect) {
        activeTurnUserIdRef.current = null;
      }

      if (
        !isDisconnect &&
        !isError &&
        message?.role === "assistant" &&
        autoSoundRef.current &&
        featureStatusRef.current.tts.available &&
        !autoSpokenIdsRef.current.has(message.id)
      ) {
        setInterruptedMessageId(null);
        const replyText = getUIMessageText(message).trim();
        if (replyText) {
          autoSpokenIdsRef.current.add(message.id);
          void startTtsPlayback(message.id, replyText, { isAuto: true });
        }
      }
    },
    onError: (err) => {
      if (isCancellingRef.current) {
        isCancellingRef.current = false;
        const cancelledUserId = activeTurnUserIdRef.current;
        activeTurnUserIdRef.current = null;
        lastPromptRef.current = "";
        setFailedPrompt(null);
        setInterruptedMessageId(null);
        clearError();
        setRawMessages((prev) =>
          removeCancelledTurnMessages(prev, cancelledUserId),
        );
        return;
      }

      console.error("Chat streaming error:", err);
      void refreshFeatureLimits();

      const latestTail =
        rawMessagesRef.current[rawMessagesRef.current.length - 1];
      if (latestTail?.role === "assistant" && getUIMessageText(latestTail)) {
        setInterruptedMessageId(latestTail.id);
      } else {
        setInterruptedMessageId(null);
        activeTurnUserIdRef.current = null;
      }

      // Roll back only an incomplete failed turn once (preserving prior turns
      // and any partial assistant response that already started streaming).
      setRawMessages((prev) => {
        const tail = prev[prev.length - 1];
        if (tail?.role === "assistant" && !getUIMessageText(tail)) {
          return prev.slice(0, -2);
        }
        if (tail?.role === "user") {
          return prev.slice(0, -1);
        }
        return prev;
      });

      if (lastPromptRef.current) {
        const promptToRetry = lastPromptRef.current;
        setFailedPrompt(promptToRetry);
        setInputText((current) => current || promptToRetry);
        lastPromptRef.current = "";
      }
    },
  });

  const isLoading = status === "submitted" || status === "streaming";
  useEffect(() => {
    rawMessagesRef.current = rawMessages;
  }, [rawMessages]);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const chatPushedRef = useRef(false);
  const hasConversationRef = useRef(false);
  const skipNextPopConfirmRef = useRef(false);

  // Convert AI SDK UIMessages into our ChatMessage structure
  const messages: ChatMessage[] = useMemo(() => {
    return rawMessages
      .filter((m) => {
        if (m.role !== "user" && m.role !== "assistant") return false;
        // Keep assistant messages only once they have started streaming text
        if (m.role === "assistant" && !getUIMessageText(m)) return false;
        return true;
      })
      .map((m) => {
        const sources =
          m.role === "assistant" ? getUIMessageSources(m) : undefined;
        return {
          id: m.id,
          role: m.role as "user" | "assistant",
          content: getUIMessageText(m),
          ...(sources && sources.length > 0 ? { sources } : {}),
        };
      });
  }, [rawMessages]);

  const hasConversation = messages.length > 0;

  useEffect(() => {
    hasConversationRef.current = hasConversation;
  }, [hasConversation]);

  const resetConversationState = useCallback(() => {
    isCancellingRef.current = true;
    activeTurnUserIdRef.current = null;
    stop();
    isCancellingRef.current = false;
    stopTtsPlayback();
    revokeTtsCache();
    autoSpokenIdsRef.current.clear();
    setRawMessages([]);
    clearError();
    setFailedPrompt(null);
    setInterruptedMessageId(null);
    setVoiceError(null);
    setInputText("");
    lastPromptRef.current = "";

    if (typeof window !== "undefined") {
      window.getSelection()?.removeAllRanges();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }
  }, [stop, stopTtsPlayback, revokeTtsCache, setRawMessages, clearError]);

  const handleStop = useCallback(async () => {
    isCancellingRef.current = true;
    const cancelledUserId = activeTurnUserIdRef.current;
    lastPromptRef.current = "";
    setFailedPrompt(null);
    setInterruptedMessageId(null);
    clearError();

    try {
      await stop();
    } finally {
      isCancellingRef.current = false;
      if (activeTurnUserIdRef.current === cancelledUserId) {
        activeTurnUserIdRef.current = null;
      }
      if (cancelledUserId) {
        setRawMessages((prev) =>
          removeCancelledTurnMessages(prev, cancelledUserId),
        );
      }
    }
  }, [clearError, setRawMessages, stop]);

  function handleBackClick() {
    if (!hasConversation) return;
    setConfirmResetOpen(true);
  }

  function handleConfirmReset() {
    setConfirmResetOpen(false);
    resetConversationState();
    if (typeof window !== "undefined" && chatPushedRef.current) {
      chatPushedRef.current = false;
      skipNextPopConfirmRef.current = true;
      window.history.back();
    }
  }

  // Handle browser back button (popstate)
  useEffect(() => {
    if (typeof window !== "undefined" && window.history.state?.chat) {
      window.history.replaceState(null, "");
    }

    function handlePopState() {
      if (skipNextPopConfirmRef.current) {
        skipNextPopConfirmRef.current = false;
        return;
      }

      chatPushedRef.current = false;
      if (hasConversationRef.current) {
        setConfirmResetOpen(true);
        return;
      }

      resetConversationState();
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      stop();
      stopTtsPlayback();
      revokeTtsCache();
      if (pcmAudioCtxRef.current) {
        const ctx = pcmAudioCtxRef.current;
        pcmAudioCtxRef.current = null;
        void ctx.close().catch(() => {});
      }
    };
  }, [stop, stopTtsPlayback, revokeTtsCache, resetConversationState]);

  // Warn via browser's built-in beforeunload confirmation on refresh or tab close
  // only while a conversation is active (preserving bfcache when empty).
  useEffect(() => {
    if (!hasConversation) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasConversation]);

  async function handleSend(text: string, languageOverride?: string) {
    const trimmed = text.trim();
    if (!trimmed || isLoading || !featureStatusRef.current.chat.available) {
      return;
    }

    let effectiveLanguage = languageRef.current || DEFAULT_LANGUAGE_ID;
    if (
      languageOverride &&
      isSupportedLanguageId(languageOverride) &&
      languageOverride !== "auto"
    ) {
      applyDetectedLanguage(languageOverride);
      effectiveLanguage = languageOverride;
    } else {
      const detectedFromText = detectLanguageFromText(trimmed);
      if (detectedFromText && detectedFromText !== "auto") {
        applyDetectedLanguage(detectedFromText);
        effectiveLanguage = detectedFromText;
      }
    }

    stopTtsPlayback();
    unlockAudioElement();
    lastPromptRef.current = trimmed;
    setFailedPrompt(null);
    setInterruptedMessageId(null);
    setVoiceError(null);
    setInputText("");

    if (!chatPushedRef.current && typeof window !== "undefined") {
      window.history.pushState({ chat: true }, "");
      chatPushedRef.current = true;
    }

    clearError();
    const userMsgId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `user-${crypto.randomUUID()}`
        : `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    activeTurnUserIdRef.current = userMsgId;

    await sendMessage(
      {
        id: userMsgId,
        role: "user",
        parts: [{ type: "text", text: trimmed }],
      },
      { body: { language: effectiveLanguage } },
    );
  }

  const handleToggleSpeak = useCallback(
    async (messageId: string, content: string) => {
      if (activeTtsMessageId === messageId && ttsStatus !== "idle") {
        stopTtsPlayback();
        return;
      }
      if (!featureStatusRef.current.tts.available) return;
      await startTtsPlayback(messageId, content, { isAuto: false });
    },
    [activeTtsMessageId, startTtsPlayback, stopTtsPlayback, ttsStatus],
  );

  function handleToggleAutoSound(showDisabledHint?: () => void) {
    if (ttsDisabledHint) {
      showDisabledHint?.();
      return;
    }
    const next = !autoSound;
    writePreference(SOUND_STORAGE_KEY, next ? "1" : "0");
    if (!next) {
      stopTtsPlayback();
    } else {
      stopTtsPlayback();
    unlockAudioElement();
    }
  }

  async function handleRetry() {
    if (!failedPrompt || isLoading) return;
    const promptToSend = failedPrompt;
    if (interruptedMessageId) {
      setRawMessages((prev) => {
        const tail = prev[prev.length - 1];
        if (tail?.id === interruptedMessageId) {
          const hasPrecedingUser = prev[prev.length - 2]?.role === "user";
          return prev.slice(0, hasPrecedingUser ? -2 : -1);
        }
        return prev;
      });
    }
    await handleSend(promptToSend);
  }

  function handleDismissError() {
    clearError();
    setFailedPrompt(null);
    setInterruptedMessageId(null);
    setVoiceError(null);
  }

  const ttsDisabledHint = formatQuotaDisabledMessage(
    ui.voiceRepliesFeature,
    featureStatus.tts,
    ui,
  );
  const ttsUsingFallback = Boolean(
    !ttsDisabledHint && featureStatus.tts.usingFallback,
  );
  const ttsTooltip = !ttsDisabledHint
    ? formatModelTooltip(featureStatus.tts, "Gemini 3.8 Flash TTS", ui)
    : null;
  const alertMessage = error ? formatClientErrorMessage(error, ui) : voiceError;

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="flex flex-col h-dvh w-full">
      {/* Frosted Modern Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 sm:gap-3 border-b border-border/60 px-3 sm:px-6 lg:px-8 py-3 backdrop-blur-md bg-background-overlay">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={hasConversation ? handleBackClick : undefined}
            tabIndex={hasConversation ? 0 : -1}
            className={cn(
              "relative flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 shadow-xs outline-none shrink-0 overflow-hidden select-none",
              hasConversation
                ? "hover:bg-emerald-500/20 transition-colors cursor-pointer"
                : "cursor-default pointer-events-none",
            )}
            title={hasConversation ? ui.backToHome : ""}
            aria-label={hasConversation ? ui.backToHome : ui.brandName}
          >
            <span
              className={`text-lg select-none transition-all duration-300 ease-in-out ${
                hasConversation
                  ? "scale-0 -rotate-90 opacity-0"
                  : "scale-100 rotate-0 opacity-100"
              }`}
              aria-hidden
            >
              🌿
            </span>
            <ArrowLeft
              className={`absolute h-4 w-4 stroke-[2.25] transition-all duration-300 ease-in-out ${
                hasConversation
                  ? "scale-100 rotate-0 opacity-100"
                  : "scale-0 rotate-90 opacity-0"
              } ${isRtl ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 align-middle">
              <span className="text-base font-semibold tracking-tight text-emerald-700 dark:text-emerald-400 outline-none truncate">
                {ui.brandName}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                {ui.headerBadge}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.75 leading-snug sm:truncate">
              {ui.headerContentPrefix}{" "}
              <a
                href="https://www.sreedhareeyam.com"
                target="_blank"
                rel="noopener noreferrer"
                className="cursor-pointer underline underline-offset-2 hover:text-emerald-600 dark:hover:text-emerald-400 transition-none hover:transition-colors hover:duration-150"
              >
                sreedhareeyam.com
              </a>
              <span className="hidden min-[400px]:inline"> · {ui.headerUnofficialDemo}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <LanguageSelect
            value={language}
            label={ui.responseLanguageLabel}
          />
          <QuotaHint
            hint={ttsDisabledHint ?? ttsTooltip}
            tone={
              ttsDisabledHint || ttsUsingFallback
                ? "warning"
                : "neutral"
            }
            placement="bottom"
            align="end"
          >
            {({ tooltipId, showTouchHint }) => {
              const soundBlocked = Boolean(ttsDisabledHint);
              const activeSoundHint = ttsDisabledHint ?? ttsTooltip;
              return (
                <button
                  type="button"
                  onClick={() => handleToggleAutoSound(showTouchHint)}
                  aria-disabled={soundBlocked || undefined}
                  aria-describedby={activeSoundHint ? tooltipId : undefined}
                  aria-pressed={soundBlocked ? undefined : autoSound}
                  aria-label={
                    soundBlocked
                      ? ui.voiceRepliesPausedAria
                      : autoSound
                        ? ttsTooltip
                          ? `${ui.muteAutoVoice} — ${ttsTooltip}`
                          : ui.muteAutoVoice
                        : ttsTooltip
                          ? `${ui.enableAutoVoice} — ${ttsTooltip}`
                          : ui.enableAutoVoice
                  }
                  className="sound-toggle-btn relative inline-flex items-center justify-center h-9 w-9 lg:h-8 lg:w-8 rounded-full border shadow-xs select-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                >
                  <Volume2 className="sound-icon-on size-4" aria-hidden="true" />
                  <VolumeX className="sound-icon-off size-4" aria-hidden="true" />
                  <span
                    className="sound-status-dot absolute -top-0.5 -right-0.5 size-2 rounded-full"
                    aria-hidden="true"
                  />
                </button>
              );
            }}
          </QuotaHint>
          <ThemeToggle label={ui.toggleTheme} />
        </div>
      </header>

      {/* Scrollable message area */}
      <MessageList
        messages={messages}
        isLoading={isLoading}
        interruptedMessageId={interruptedMessageId}
        onSelectPrompt={handleSend}
        activeTtsMessageId={activeTtsMessageId}
        ttsStatus={ttsStatus}
        ttsDisabledHint={ttsDisabledHint}
        ttsTooltip={ttsTooltip}
        ttsUsingFallback={ttsUsingFallback}
        onToggleSpeak={handleToggleSpeak}
        ui={ui}
      />

      {/* Persistent assertive live region for API / rate-limit / voice / network errors */}
      <div role="alert">
        {alertMessage && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mb-2 p-3 rounded-2xl bg-destructive/10 border border-destructive/25 text-destructive text-sm flex items-center justify-between gap-3 shadow-xs animate-message-appear">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5 sm:mt-0 text-destructive"
                aria-hidden="true"
              />
              <p className="font-medium leading-snug break-words">
                {alertMessage}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {error && failedPrompt && (
                <button
                  type="button"
                  onClick={handleRetry}
                  disabled={isLoading || !featureStatus.chat.available}
                  className="inline-flex items-center gap-1.5 min-h-7 px-2.5 py-1 rounded-lg bg-destructive/15 hover:bg-destructive/25 text-destructive text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{ui.retry}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDismissError}
                className="inline-flex items-center justify-center min-h-7 min-w-7 p-1 rounded-lg hover:bg-destructive/15 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                aria-label={ui.dismissError}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Input Dock */}
      <div className="shrink-0">
        <ChatInput
          value={inputText}
          onChange={setInputText}
          onSend={handleSend}
          onStop={handleStop}
          isLoading={isLoading}
          language={language}
          ui={ui}
          onDetectedLanguage={applyDetectedLanguage}
          onVoiceError={setVoiceError}
          onBeforeVoiceOrSend={handleBeforeVoiceOrSend}
          onTranscribeQuotaUpdate={(next) =>
            setFeatureStatus((prev) => ({ ...prev, transcribe: next }))
          }
          transcribeAvailability={featureStatus.transcribe}
          chatAvailability={featureStatus.chat}
        />
      </div>

      {confirmResetOpen && (
        <ResetChatDialog
          open={confirmResetOpen}
          onCancel={() => setConfirmResetOpen(false)}
          onConfirm={handleConfirmReset}
          ui={ui}
        />
      )}
    </div>
  );
}
