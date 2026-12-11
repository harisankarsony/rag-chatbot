"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getUiStrings, type UiStrings } from "@/lib/i18n";
import {
  formatModelTooltip,
  formatQuotaDisabledMessage,
  localizeErrorMessage,
  parseQuotaStatusFromResponse,
  type ClientFeatureAvailability,
} from "@/lib/quota-client";
import { cn } from "@/lib/utils";
import { ArrowRight, Loader2, Mic, Square, X } from "lucide-react";
import {
  FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import QuotaHint from "./quota-hint";

type VoiceStatus = "idle" | "recording" | "transcribing";

const MAX_RECORDING_SECONDS = 45;
const VAD_CALIBRATION_MS = 350;
const VAD_BASE_THRESHOLD = 0.008;
const VAD_SILENCE_MS = 1850;
const VAD_NO_SPEECH_TIMEOUT_MS = 7500;

const RECORDER_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/aac",
] as const;

function subscribeNoop() {
  return () => {};
}

function getRecorderSupportSnapshot(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined"
  );
}

function getSecureContextSnapshot(): boolean {
  return typeof window === "undefined" || window.isSecureContext;
}

function pickSupportedAudioMimeType(): string {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function"
  ) {
    return "";
  }
  return (
    RECORDER_MIME_CANDIDATES.find((mime) =>
      MediaRecorder.isTypeSupported(mime),
    ) ?? ""
  );
}

function extensionForMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("webm")) return "webm";
  if (lower.includes("ogg")) return "ogg";
  if (lower.includes("wav")) return "wav";
  return "m4a";
}

function formatRecordingDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function describeMicError(err: unknown, ui: UiStrings): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return ui.micPermDenied;
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return ui.micNotFound;
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return ui.micBusy;
  }
  return ui.micUnavailable;
}

interface PendingStopAction {
  upload: boolean;
  autoSend: boolean;
  forceUpload: boolean;
  notice?: string | null;
}

/**
 * Chat composer supporting keyboard submit, MediaRecorder voice capture with Web Audio VAD
 * silence auto-send, `/api/transcribe` uploads, stop/cancel controls, and quota hints.
 */
interface ChatInputProps {
  onSend: (message: string, languageOverride?: string) => void;
  onStop?: () => void;
  isLoading?: boolean;
  value?: string;
  onChange?: (val: string) => void;
  language?: string;
  ui?: UiStrings;
  onDetectedLanguage?: (langId: string) => void;
  onVoiceError?: (message: string | null) => void;
  onBeforeVoiceOrSend?: () => void;
  onTranscribeQuotaUpdate?: (status: ClientFeatureAvailability) => void;
  transcribeAvailability?: ClientFeatureAvailability;
  chatAvailability?: ClientFeatureAvailability;
}

export default function ChatInput({
  onSend,
  onStop,
  isLoading = false,
  value: controlledValue,
  onChange: controlledOnChange,
  language = "auto",
  ui = getUiStrings(language),
  onDetectedLanguage,
  onVoiceError,
  onBeforeVoiceOrSend,
  onTranscribeQuotaUpdate,
  transcribeAvailability,
  chatAvailability,
}: ChatInputProps) {
  const [internalValue, setInternalValue] = useState("");
  const isControlled = controlledValue !== undefined;
  const value = isControlled ? controlledValue : internalValue;

  const setValue = useCallback(
    (val: string) => {
      if (isControlled) {
        controlledOnChange?.(val);
      } else {
        setInternalValue(val);
      }
    },
    [isControlled, controlledOnChange],
  );

  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>("idle");
  const [isComposing, setIsComposing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [speechDetected, setSpeechDetected] = useState(false);
  const recorderSupported = useSyncExternalStore(
    subscribeNoop,
    getRecorderSupportSnapshot,
    () => true,
  );
  const secureContext = useSyncExternalStore(
    subscribeNoop,
    getSecureContextSnapshot,
    () => true,
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const prevLoadingRef = useRef(isLoading);
  const valueRef = useRef(value);
  const languageRef = useRef(language);
  const isLoadingRef = useRef(isLoading);
  const onSendRef = useRef(onSend);
  const onVoiceErrorRef = useRef(onVoiceError);
  const onTranscribeQuotaUpdateRef = useRef(onTranscribeQuotaUpdate);
  const onDetectedLanguageRef = useRef(onDetectedLanguage);
  const uiRef = useRef(ui);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const pendingStopRef = useRef<PendingStopAction>({
    upload: false,
    autoSend: true,
    forceUpload: false,
  });
  const hasSpokenRef = useRef(false);
  const transcribeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    isLoadingRef.current = isLoading;
  }, [isLoading]);

  useEffect(() => {
    onSendRef.current = onSend;
  }, [onSend]);

  useEffect(() => {
    onVoiceErrorRef.current = onVoiceError;
  }, [onVoiceError]);

  useEffect(() => {
    onTranscribeQuotaUpdateRef.current = onTranscribeQuotaUpdate;
  }, [onTranscribeQuotaUpdate]);

  useEffect(() => {
    onDetectedLanguageRef.current = onDetectedLanguage;
  }, [onDetectedLanguage]);

  useEffect(() => {
    uiRef.current = ui;
  }, [ui]);

  const chatDisabledHint = formatQuotaDisabledMessage(
    ui.chatFeature,
    chatAvailability,
    ui,
  );
  const rawTranscribeHint = formatQuotaDisabledMessage(
    ui.voiceInputFeature,
    transcribeAvailability,
    ui,
  );
  const recorderUnavailableHint = !secureContext
    ? ui.micHttpsHint
    : !recorderSupported
      ? ui.micUnsupportedHint
      : null;
  const micDisabledHint =
    rawTranscribeHint ?? chatDisabledHint ?? recorderUnavailableHint;
  const micModelTooltip =
    !micDisabledHint && voiceStatus === "idle"
      ? formatModelTooltip(transcribeAvailability, "Gemini 3.5 Transcribe", ui)
      : null;

  const clearRecordingTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cleanupVadAndStream = useCallback(() => {
    if (vadRafRef.current !== null) {
      window.cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.disconnect();
      } catch {
        // Ignore disconnect error on closed graph
      }
      audioSourceRef.current = null;
    }
    if (audioContextRef.current) {
      const ctx = audioContextRef.current;
      audioContextRef.current = null;
      void ctx.close().catch(() => {});
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  }, []);

  // Release microphone tracks, VAD graph, and pending uploads on unmount
  useEffect(() => {
    return () => {
      clearRecordingTimer();
      pendingStopRef.current = {
        upload: false,
        autoSend: false,
        forceUpload: false,
      };
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore recorder shutdown error on unmount
        }
      }
      cleanupVadAndStream();
      transcribeAbortRef.current?.abort();
    };
  }, [clearRecordingTimer, cleanupVadAndStream]);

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

  const uploadAndSubmitTranscription = useCallback(
    async (blob: Blob, mimeType: string, autoSend: boolean) => {
      setVoiceStatus("transcribing");
      transcribeAbortRef.current?.abort();
      const controller = new AbortController();
      transcribeAbortRef.current = controller;

      try {
        const ext = extensionForMime(mimeType);
        const formData = new FormData();
        formData.append("audio", blob, `voice-input.${ext}`);
        formData.append("language", languageRef.current || "auto");

        const res = await fetch("/api/transcribe", {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });

        const parsedQuota = parseQuotaStatusFromResponse(res);
        if (parsedQuota) {
          onTranscribeQuotaUpdateRef.current?.(parsedQuota);
        }

        const data = (await res.json().catch(() => null)) as {
          transcript?: string;
          detectedLanguage?: string;
          error?: string;
        } | null;

        if (!res.ok) {
          onVoiceErrorRef.current?.(
            data?.error
              ? localizeErrorMessage(data.error, uiRef.current)
              : uiRef.current.voiceTranscriptionFailed,
          );
          return;
        }

        const transcript = data?.transcript?.trim() ?? "";
        if (!transcript) {
          onVoiceErrorRef.current?.(uiRef.current.voiceNoSpeech);
          return;
        }

        const detected =
          data?.detectedLanguage ||
          res.headers.get("X-Detected-Language") ||
          undefined;
        if (detected && detected !== "auto") {
          onDetectedLanguageRef.current?.(detected);
        }

        const existing = valueRef.current.trim();
        const combined = existing ? `${existing} ${transcript}` : transcript;

        if (autoSend && !isLoadingRef.current) {
          onVoiceErrorRef.current?.(null);
          setValue("");
          onSendRef.current(
            combined,
            detected && detected !== "auto" ? detected : undefined,
          );
          return;
        }

        setValue(combined);
        const isDesktop =
          typeof window !== "undefined" &&
          !window.matchMedia("(pointer: coarse)").matches &&
          window.innerWidth >= 1024;
        if (isDesktop) {
          setTimeout(() => {
            inputRef.current?.focus();
          }, 20);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        onVoiceErrorRef.current?.(uiRef.current.voiceConnectionRetry);
      } finally {
        if (transcribeAbortRef.current === controller) {
          transcribeAbortRef.current = null;
        }
        setVoiceStatus("idle");
        setSpeechDetected(false);
      }
    },
    [setValue],
  );

  const finishRecording = useCallback(
    (action: PendingStopAction) => {
      clearRecordingTimer();
      pendingStopRef.current = action;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
        return;
      }
      cleanupVadAndStream();
      setVoiceStatus("idle");
      setSpeechDetected(false);
    },
    [cleanupVadAndStream, clearRecordingTimer],
  );

  const startVadLoop = useCallback(
    (stream: MediaStream, existingContext: AudioContext | null) => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx && !existingContext) return;

        const ctx = existingContext ?? new AudioCtx!();
        audioContextRef.current = ctx;
        if (ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);
        audioSourceRef.current = source;

        const buffer = new Float32Array(analyser.fftSize);
        const startedAt = performance.now();
        let ambientSum = 0;
        let ambientSamples = 0;
        let lastSpeechAt = startedAt;
        let wasSpeaking = false;

        const tick = () => {
          if (
            !mediaRecorderRef.current ||
            mediaRecorderRef.current.state !== "recording"
          ) {
            return;
          }

          analyser.getFloatTimeDomainData(buffer);
          let sumSquares = 0;
          for (let i = 0; i < buffer.length; i++) {
            const sample = buffer[i] ?? 0;
            sumSquares += sample * sample;
          }
          const rms = Math.sqrt(sumSquares / buffer.length);
          const now = performance.now();

          if (now - startedAt < VAD_CALIBRATION_MS) {
            if (rms < 0.02) {
              ambientSum += rms;
              ambientSamples += 1;
            }
            if (rms >= 0.025) {
              lastSpeechAt = now;
              if (!hasSpokenRef.current) {
                hasSpokenRef.current = true;
              }
              if (!wasSpeaking) {
                wasSpeaking = true;
                setSpeechDetected(true);
              }
            }
          } else {
            const baseline =
              ambientSamples > 0 ? ambientSum / ambientSamples : 0;
            const threshold = Math.min(
              0.035,
              Math.max(VAD_BASE_THRESHOLD, baseline * 1.9),
            );

            if (rms >= threshold) {
              lastSpeechAt = now;
              if (!hasSpokenRef.current) {
                hasSpokenRef.current = true;
              }
              if (!wasSpeaking) {
                wasSpeaking = true;
                setSpeechDetected(true);
              }
            } else if (wasSpeaking && now - lastSpeechAt > 350) {
              wasSpeaking = false;
              setSpeechDetected(false);
            }

            if (
              hasSpokenRef.current &&
              now - lastSpeechAt >= VAD_SILENCE_MS
            ) {
              finishRecording({
                upload: true,
                autoSend: true,
                forceUpload: false,
              });
              return;
            }

            if (
              !hasSpokenRef.current &&
              now - startedAt >= VAD_NO_SPEECH_TIMEOUT_MS
            ) {
              finishRecording({
                upload: false,
                autoSend: false,
                forceUpload: false,
                notice: "No speech heard — tap the microphone when ready to speak.",
              });
              return;
            }
          }

          vadRafRef.current = window.requestAnimationFrame(tick);
        };

        vadRafRef.current = window.requestAnimationFrame(tick);
      } catch {
        // Fallback smoothly to manual send button and max duration timer
      }
    },
    [finishRecording],
  );

  const startRecording = useCallback(async () => {
    if (isLoading || voiceStatus !== "idle" || !recorderSupported) return;
    onVoiceErrorRef.current?.(null);

    // Pre-create AudioContext inside synchronous tap gesture so iOS Safari allows VAD
    let preCreatedCtx: AudioContext | null = null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        preCreatedCtx = new AudioCtx();
      }
    } catch {
      preCreatedCtx = null;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch (constraintErr) {
        if (
          constraintErr instanceof DOMException &&
          (constraintErr.name === "OverconstrainedError" ||
            constraintErr.name === "NotFoundError")
        ) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          throw constraintErr;
        }
      }
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      hasSpokenRef.current = false;
      pendingStopRef.current = {
        upload: true,
        autoSend: true,
        forceUpload: false,
      };

      const mimeType = pickSupportedAudioMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64_000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 64_000 });
      } catch {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
      }
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        clearRecordingTimer();
        cleanupVadAndStream();
        mediaRecorderRef.current = null;
        audioChunksRef.current = [];
        setVoiceStatus("idle");
        setSpeechDetected(false);
        onVoiceErrorRef.current?.(uiRef.current.voiceRecordingFailed);
      };

      recorder.onstop = () => {
        clearRecordingTimer();
        cleanupVadAndStream();
        mediaRecorderRef.current = null;
        setSpeechDetected(false);

        const action = pendingStopRef.current;
        const spoke = hasSpokenRef.current;

        if (!action.upload || (!spoke && !action.forceUpload)) {
          audioChunksRef.current = [];
          setVoiceStatus("idle");
          if (action.notice) {
            onVoiceErrorRef.current?.(action.notice);
          }
          return;
        }

        const resolvedMime = recorder.mimeType || mimeType || "audio/mp4";
        const blob = new Blob(audioChunksRef.current, { type: resolvedMime });
        audioChunksRef.current = [];

        if (blob.size < 256) {
          setVoiceStatus("idle");
          onVoiceErrorRef.current?.(uiRef.current.voiceTooShort);
          return;
        }

        void uploadAndSubmitTranscription(blob, resolvedMime, action.autoSend);
      };

      recorder.start();
      setRecordingSeconds(0);
      setSpeechDetected(false);
      setVoiceStatus("recording");
      startVadLoop(stream, preCreatedCtx);

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            finishRecording({
              upload: true,
              autoSend: true,
              forceUpload: true,
            });
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      if (preCreatedCtx) {
        void preCreatedCtx.close().catch(() => {});
      }
      cleanupVadAndStream();
      setVoiceStatus("idle");
      setSpeechDetected(false);
      onVoiceErrorRef.current?.(describeMicError(err, uiRef.current));
    }
  }, [
    cleanupVadAndStream,
    clearRecordingTimer,
    finishRecording,
    isLoading,
    recorderSupported,
    startVadLoop,
    uploadAndSubmitTranscription,
    voiceStatus,
  ]);

  function handleMicClick(showDisabledHint?: () => void) {
    if (micDisabledHint) {
      showDisabledHint?.();
      return;
    }
    onBeforeVoiceOrSend?.();
    if (voiceStatus === "recording") {
      finishRecording({
        upload: false,
        autoSend: false,
        forceUpload: false,
      });
    } else if (voiceStatus === "idle") {
      void startRecording();
    }
  }

  function handleSubmit(e: FormEvent, showChatDisabledHint?: () => void) {
    e.preventDefault();
    if (chatDisabledHint) {
      showChatDisabledHint?.();
      return;
    }
    if (isLoading || voiceStatus === "transcribing") return;

    onBeforeVoiceOrSend?.();

    // Allow manual Send at any moment while the microphone is listening
    if (voiceStatus === "recording") {
      finishRecording({
        upload: true,
        autoSend: true,
        forceUpload: true,
      });
      return;
    }

    const trimmed = value.trim();
    if (!trimmed) return;
    onVoiceErrorRef.current?.(null);
    onSend(trimmed);
    setValue("");
  }

  const inputDisabled = isLoading || voiceStatus !== "idle";
  const sendDisabled =
    voiceStatus === "transcribing" ||
    (voiceStatus === "idle" && !value.trim());
  const desktopPlaceholder =
    voiceStatus === "recording"
      ? ui.placeholderRecording
      : voiceStatus === "transcribing"
        ? ui.placeholderTranscribing
        : ui.placeholderIdle;
  const mobilePlaceholder =
    voiceStatus === "recording"
      ? ui.placeholderRecordingMobile
      : voiceStatus === "transcribing"
        ? ui.placeholderTranscribingMobile
        : ui.placeholderIdleMobile;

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
        className={cn(
          "relative flex items-center gap-2 rounded-2xl border-2 px-3.5 sm:px-4 py-2.5 lg:py-1.5 shadow-md transition-all duration-300 ease-out",
          voiceStatus === "recording"
            ? "border-emerald-500/75 dark:border-emerald-400/75 bg-emerald-50/95 dark:bg-[#172b22] ring-4 ring-emerald-500/15 shadow-lg shadow-emerald-500/15"
            : "border-emerald-500/35 dark:border-emerald-400/35 bg-emerald-50/80 dark:bg-[#15231d] shadow-emerald-500/5 dark:shadow-black/40 hover:border-emerald-500/50 dark:hover:border-emerald-400/50 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 focus-within:ring-4 focus-within:ring-emerald-500/20 focus-within:shadow-lg focus-within:shadow-emerald-500/10",
        )}
      >
        <div className="relative flex-1 min-w-0 flex items-center">
          <Input
            id="chat-input"
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.nativeEvent.isComposing) {
                e.preventDefault();
              }
              if (e.key === "Escape" && voiceStatus === "recording") {
                e.preventDefault();
                finishRecording({
                  upload: false,
                  autoSend: false,
                  forceUpload: false,
                });
              }
            }}
            placeholder=""
            aria-label={desktopPlaceholder}
            disabled={inputDisabled}
            className="w-full border-0 bg-transparent dark:bg-transparent disabled:bg-transparent dark:disabled:bg-transparent px-1 py-1 text-base font-medium shadow-none focus-visible:ring-0 caret-emerald-500 dark:caret-emerald-400"
          />
          {!value && !isComposing && (
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2 truncate text-base md:text-sm font-normal text-muted-foreground select-none",
                inputDisabled && "opacity-50",
              )}
            >
              <span className="sm:hidden">{mobilePlaceholder}</span>
              <span className="hidden sm:inline">{desktopPlaceholder}</span>
            </span>
          )}
        </div>
        {voiceStatus === "recording" && (
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200 text-xs font-semibold tabular-nums shrink-0"
          >
            <span
              className={cn(
                "size-2 rounded-full bg-emerald-600 dark:bg-emerald-400",
                speechDetected ? "animate-ping" : "animate-pulse",
              )}
              aria-hidden="true"
            />
            {formatRecordingDuration(recordingSeconds)}
          </span>
        )}
        <div
          className={`flex items-center justify-center overflow-hidden transition-all duration-300 ease-in-out ${
            value && voiceStatus === "idle"
              ? "w-8.5 lg:w-7 opacity-100 scale-100 rotate-0"
              : "w-0 opacity-0 scale-50 -rotate-90"
          }`}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            tabIndex={value && voiceStatus === "idle" ? 0 : -1}
            onMouseDown={(e) => {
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
            aria-label={ui.clearInput}
            title={ui.clearInput}
          >
            <X className="size-5 lg:size-4 stroke-[2.25]" aria-hidden="true" />
          </Button>
        </div>
        {!isLoading && (
          <QuotaHint
            hint={
              voiceStatus === "idle"
                ? (micDisabledHint ?? micModelTooltip)
                : null
            }
            tone={
              micDisabledHint || transcribeAvailability?.usingFallback
                ? "warning"
                : "neutral"
            }
            placement="top"
            align="end"
          >
            {({ tooltipId, showTouchHint }) => {
              const micBlocked =
                voiceStatus === "idle" && Boolean(micDisabledHint);
              const micOnBackup =
                voiceStatus === "idle" &&
                !micBlocked &&
                Boolean(transcribeAvailability?.usingFallback);
              const usesQuotaHint =
                voiceStatus === "idle" &&
                Boolean(micDisabledHint ?? micModelTooltip);
              return (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => handleMicClick(showTouchHint)}
                  disabled={voiceStatus === "transcribing"}
                  aria-disabled={micBlocked || undefined}
                  aria-describedby={usesQuotaHint ? tooltipId : undefined}
                  aria-pressed={voiceStatus === "recording"}
                  className={cn(
                    "mic-toggle-btn relative h-9 w-9 lg:h-8 lg:w-8 rounded-xl border transition-all shrink-0 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
                    micBlocked
                      ? "border-amber-500/30 bg-amber-500/10 text-muted-foreground/60 cursor-not-allowed dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-zinc-500"
                      : voiceStatus === "recording"
                        ? "border-emerald-600/60 bg-emerald-600/20 text-emerald-800 hover:bg-emerald-600/30 dark:border-emerald-400/60 dark:bg-emerald-500/25 dark:text-emerald-200 dark:hover:bg-emerald-500/35 ring-2 ring-emerald-500/30 animate-pulse cursor-pointer"
                        : "border-transparent text-muted-foreground hover:bg-emerald-500/20 hover:text-emerald-800 hover:border-emerald-500/40 dark:text-zinc-400 dark:hover:bg-emerald-500/25 dark:hover:text-emerald-200 dark:hover:border-emerald-400/50 cursor-pointer disabled:opacity-50 disabled:cursor-wait",
                  )}
                  data-mic-idle={voiceStatus === "idle" ? "1" : "0"}
                  aria-label={
                    micBlocked
                      ? ui.micBlockedAria
                      : voiceStatus === "recording"
                        ? ui.micRecordingAria
                        : voiceStatus === "transcribing"
                          ? ui.micTranscribingAria
                          : micModelTooltip
                            ? `${ui.micStartAria} — ${micModelTooltip}`
                            : ui.micStartAria
                  }
                  title={
                    usesQuotaHint
                      ? undefined
                      : voiceStatus === "recording"
                        ? ui.micRecordingTitle
                        : ui.micTranscribingTitle
                  }
                >
                  {voiceStatus === "transcribing" ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : voiceStatus === "recording" ? (
                    <X
                      className="h-4 w-4 stroke-[2.25]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  )}
                  {voiceStatus === "idle" && (
                    <span
                      className={cn(
                        "mic-status-dot absolute -top-0.5 -right-0.5 size-2 rounded-full",
                        micBlocked
                          ? "bg-amber-500"
                          : micOnBackup
                            ? "bg-emerald-700 dark:bg-emerald-500"
                            : "hidden",
                      )}
                      aria-hidden="true"
                    />
                  )}
                </Button>
              );
            }}
          </QuotaHint>
        )}
        {isLoading && onStop ? (
          <Button
            type="button"
            size="icon"
            onClick={onStop}
            className="h-9 w-9 lg:h-8 lg:w-8 rounded-xl border border-red-800/40 bg-red-700 text-white hover:bg-red-800 hover:border-red-900/60 hover:text-white hover:shadow-md hover:shadow-red-950/20 dark:border-red-700/60 dark:bg-red-800 dark:text-white dark:hover:bg-red-600 dark:hover:border-red-500 dark:hover:text-white dark:hover:shadow-md dark:hover:shadow-red-950/50 transition-all shrink-0 cursor-pointer shadow-xs focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            aria-label={ui.stopGenerating}
            title={ui.stopGenerating}
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          </Button>
        ) : (
          <QuotaHint hint={chatDisabledHint} placement="top" align="end">
            {({ tooltipId, showTouchHint }) => {
              const chatBlocked = Boolean(chatDisabledHint);
              return (
                <Button
                  type={chatBlocked ? "button" : "submit"}
                  size="icon"
                  disabled={!chatBlocked && sendDisabled}
                  aria-disabled={chatBlocked || undefined}
                  aria-describedby={chatBlocked ? tooltipId : undefined}
                  onClick={
                    chatBlocked
                      ? () => showTouchHint()
                      : undefined
                  }
                  className={cn(
                    "relative h-9 w-9 lg:h-8 lg:w-8 rounded-xl transition-all shrink-0 shadow-xs focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
                    chatBlocked
                      ? "bg-muted text-muted-foreground/60 border border-amber-500/35 cursor-not-allowed"
                      : "bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-zinc-950 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed",
                  )}
                  aria-label={
                    chatBlocked
                      ? ui.sendBlockedAria
                      : voiceStatus === "recording"
                        ? ui.sendVoiceNow
                        : ui.sendMessage
                  }
                  title={
                    chatBlocked
                      ? undefined
                      : voiceStatus === "recording"
                        ? ui.sendVoiceNow
                        : ui.sendMessage
                  }
                >
                  <ArrowRight
                    className="h-4 w-4 stroke-[2.5]"
                    aria-hidden="true"
                  />
                  {chatBlocked && (
                    <span
                      className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-amber-500"
                      aria-hidden="true"
                    />
                  )}
                </Button>
              );
            }}
          </QuotaHint>
        )}
      </form>
      <p className="mt-3 text-center text-xs text-muted-foreground tracking-tight">
        {ui.developedBy}{" "}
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
