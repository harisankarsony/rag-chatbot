/**
 * Shared Gemini API client wrapper covering embeddings, query translation, language
 * detection, transcript script normalization, speech-to-text, and streaming PCM TTS.
 */
import { ChatApiError } from "@/lib/chat-errors";
import { normalizeProviderLanguageName } from "@/lib/language-detect";
import { GoogleGenAI } from "@google/genai";

const EMBED_TIMEOUT_MS = 8_000;
const TRANSLATE_TIMEOUT_MS = 2_500;
const TRANSCRIBE_TIMEOUT_MS = 25_000;
const TTS_TIMEOUT_MS = 25_000;
const TTS_STREAM_CHUNK_TIMEOUT_MS = 15_000;

const DEFAULT_TRANSCRIBE_MODEL = "gemini-3.5-transcribe";
const DEFAULT_TTS_MODEL = "gemini-3.8-flash-tts";
const DEFAULT_TTS_FALLBACK_MODEL = "gemini-3.8-flash-lite-tts";
const DEFAULT_TRANSLATE_MODEL = "gemini-flash-lite-latest";
const DEFAULT_TTS_VOICE = "en-in-csagent-5";
const DEFAULT_TTS_SAMPLE_RATE = 24_000;
const DEFAULT_TTS_SEED = 42;

export function getGeminiTtsModels(): {
  primary: string;
  fallback: string | null;
} {
  const primary = process.env.GEMINI_TTS_MODEL?.trim() || DEFAULT_TTS_MODEL;
  const rawFallback = process.env.GEMINI_TTS_FALLBACK_MODEL?.trim();
  if (
    rawFallback &&
    /^(?:none|off|false|disabled)$/i.test(rawFallback)
  ) {
    return { primary, fallback: null };
  }
  const fallback = rawFallback || DEFAULT_TTS_FALLBACK_MODEL;
  return {
    primary,
    fallback: fallback === primary ? null : fallback,
  };
}

const SREEDHAREEYAM_CUSTOM_VOCABULARY = [
  "Netra",
  "Sreedhareeyam",
  "Koothattukulam",
  "Nelliakkattu Mana",
  "Netra Chikitsa",
  "Shalakya Tantra",
  "Netra Tarpana",
  "Aschyothana",
  "Seka",
  "Anjana",
  "Pratimarsa Nasya",
  "Pindi",
  "Bidalaka",
  "Panchakarma",
  "Triphala Ghrita",
  "Alochaka Pitta",
  "Tarpaka Kapha",
  "Sunetra",
  "Sreemed",
  "Farmherbs",
  "Jalaukavacharana",
];

let cachedGenAI: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

export function getGenAI(): GoogleGenAI {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if (!apiKey) {
    throw new ChatApiError("GOOGLE_GENERATIVE_AI_API_KEY is not set", {
      status: 503,
      code: "SERVICE_UNCONFIGURED",
    });
  }
  if (!cachedGenAI || cachedApiKey !== apiKey) {
    cachedGenAI = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta" },
    });
    cachedApiKey = apiKey;
  }
  return cachedGenAI;
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timerId = setTimeout(
          () => reject(new Error(`${label} timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);
  }
}

/**
 * Generates a 768-dimensional embedding vector for the given text
 * using Gemini gemini-embedding-001 with outputDimensionality=768.
 */
export async function embedText(text: string): Promise<number[]> {
  const response = await withTimeout(
    getGenAI().models.embedContent({
      model: "gemini-embedding-001",
      contents: text,
      config: {
        outputDimensionality: 768,
      },
    }),
    EMBED_TIMEOUT_MS,
    "Gemini embedContent",
  );
  const values = response.embeddings?.[0]?.values;
  if (!values || values.length === 0) {
    throw new Error("Gemini embedContent returned an empty embedding vector");
  }
  return values;
}

/**
 * Translates non-English user queries into concise English search phrasing
 * while preserving Ayurvedic & Sreedhareeyam proper terms for English vector search.
 */
export async function translateQueryToEnglish(query: string): Promise<string> {
  const response = await withTimeout(
    getGenAI().models.generateContent({
      model:
        process.env.GEMINI_TRANSLATE_MODEL?.trim() || DEFAULT_TRANSLATE_MODEL,
      contents: query,
      config: {
        systemInstruction:
          "Translate the user query into a concise, natural English search query for searching Sreedhareeyam Ayurvedic Eye Hospital's knowledge base. Preserve proper names like Sreedhareeyam, Sunetra, Sreemed, Netra Tarpana, Koothattukulam. Output ONLY the English text with no quotes or explanation.",
        temperature: 0,
        maxOutputTokens: 80,
      },
    }),
    TRANSLATE_TIMEOUT_MS,
    "Gemini query translation",
  );

  const translated = response.text?.trim();
  return translated || query;
}

/**
 * Identifies the intended language ID (even for romanized Manglish / Hinglish / Tanglish)
 * using Gemini Flash-Lite when local heuristics are ambiguous.
 */
export async function detectLanguageWithGemini(
  text: string,
  fallbackLanguage?: string,
): Promise<string> {
  const trimmed = text.trim();
  const safeFallback =
    fallbackLanguage && fallbackLanguage !== "auto" ? fallbackLanguage : "en";
  if (!trimmed) return safeFallback;

  const response = await withTimeout(
    getGenAI().models.generateContent({
      model:
        process.env.GEMINI_TRANSLATE_MODEL?.trim() || DEFAULT_TRANSLATE_MODEL,
      contents: trimmed,
      config: {
        systemInstruction:
          "Identify the primary language of the user text—including romanized Indian languages like Manglish (ml), Hinglish (hi), Tanglish (ta), Kanglish (kn), Telugish (te), or English (en), Marathi (mr), Bengali (bn), Gujarati (gu), Arabic (ar), Spanish (es), French (fr). Reply with ONLY the single 2-letter ISO code from: en, ml, hi, ta, kn, te, mr, bn, gu, ar, es, fr. If the input is only a proper noun, product name, or number with no language cue, reply unknown.",
        temperature: 0,
        maxOutputTokens: 12,
      },
    }),
    2_000,
    "Gemini language detection",
  );

  const raw = response.text?.trim().toLowerCase() ?? "";
  if (raw.includes("unknown")) return safeFallback;
  const match = raw.match(/\b(en|ml|hi|ta|kn|te|mr|bn|gu|ar|es|fr)\b/i);
  if (match) return match[1].toLowerCase();
  return normalizeProviderLanguageName(raw) ?? safeFallback;
}

/**
 * Converts romanized transliteration (e.g., Manglish / Hinglish) into
 * natural native script when speech in a non-Latin language was transcribed in Latin letters.
 */
export async function normalizeTranscriptScript(
  transcript: string,
  targetLanguageName: string,
): Promise<string> {
  const trimmed = transcript.trim();
  if (!trimmed) return "";

  const response = await withTimeout(
    getGenAI().models.generateContent({
      model:
        process.env.GEMINI_TRANSLATE_MODEL?.trim() || DEFAULT_TRANSLATE_MODEL,
      contents: trimmed,
      config: {
        systemInstruction: `Convert this romanized phonetic voice transcript faithfully into natural ${targetLanguageName} native script (transliteration only, not translation of another language). Preserve proper nouns like Sreedhareeyam, Netra, Sunetra, and Sreemed. Output ONLY the converted text with no quotes or explanation.`,
        temperature: 0,
        maxOutputTokens: 160,
      },
    }),
    TRANSLATE_TIMEOUT_MS,
    "Gemini transcript normalization",
  );

  return response.text?.trim() || trimmed;
}

/**
 * Transcribes spoken audio across languages using Gemini 3.5 Transcribe.
 * Limits English domain custom_vocabulary to explicit English requests so
 * Indic/auto audio is not biased toward Latin transliteration (Manglish/Hinglish).
 */
export async function transcribeAudio(
  base64Audio: string,
  mimeType: string,
  languageCode?: string,
): Promise<string> {
  const useEnglishVocab = languageCode?.toLowerCase().startsWith("en");
  const response = await withTimeout(
    getGenAI().interactions.create(
      {
        model:
          process.env.GEMINI_TRANSCRIBE_MODEL?.trim() ||
          DEFAULT_TRANSCRIBE_MODEL,
        store: false,
        input: [
          {
            type: "audio",
            data: base64Audio,
            mime_type: mimeType,
          },
        ],
        generation_config: {
          transcription_config: {
            mode: "smart",
            ...(useEnglishVocab
              ? { custom_vocabulary: SREEDHAREEYAM_CUSTOM_VOCABULARY }
              : {}),
            ...(languageCode ? { language_codes: [languageCode] } : {}),
          },
        },
      },
      { retries: { strategy: "none" } },
    ),
    TRANSCRIBE_TIMEOUT_MS,
    "Gemini transcribe",
  );

  return response.output_text?.trim() ?? "";
}

/**
 * Synthesizes natural spoken audio (WAV by default on unary Interactions requests)
 * using Gemini 3.8 Flash TTS across 130+ automatically detected languages.
 */
export async function synthesizeSpeech(text: string): Promise<{
  audioBuffer: Buffer;
  mimeType: string;
}> {
  const response = await withTimeout(
    getGenAI().interactions.create(
      {
        model: process.env.GEMINI_TTS_MODEL?.trim() || DEFAULT_TTS_MODEL,
        store: false,
        input: [
          {
            type: "user_input",
            content: [
              {
                type: "text",
                text,
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        // Pin a deterministic seed alongside the fixed voice so narrator timbre and speed
        // stay consistent across repeated replies.
        generation_config: {
          seed: DEFAULT_TTS_SEED,
          speech_config: [
            { voice: process.env.GEMINI_TTS_VOICE?.trim() || DEFAULT_TTS_VOICE },
          ],
        },
      },
      { retries: { strategy: "none" } },
    ),
    TTS_TIMEOUT_MS,
    "Gemini TTS",
  );

  const base64Data = response.output_audio?.data;
  if (!base64Data) {
    throw new Error("Gemini TTS returned empty audio data");
  }

  return {
    audioBuffer: Buffer.from(base64Data, "base64"),
    mimeType: response.output_audio?.mime_type || "audio/wav",
  };
}

export interface SpeechPcmStream {
  sampleRate: number;
  channels: number;
  firstChunk: Uint8Array;
  pullNextChunk: () => Promise<Uint8Array | null>;
}

export interface OpenGeminiSpeechStreamOptions {
  model?: string;
  voice?: string;
  languageName?: string;
  signal?: AbortSignal;
}

/**
 * Opens a streaming Gemini TTS interaction returning raw 24 kHz mono 16-bit PCM chunks
 * as soon as synthesis begins, awaiting only the first audio chunk up front so errors
 * and failover tiers still surface cleanly before committing the HTTP 200 response.
 */
export async function openSpeechStream(
  text: string,
  options: OpenGeminiSpeechStreamOptions | AbortSignal = {},
): Promise<SpeechPcmStream> {
  const normalizedOptions =
    options instanceof AbortSignal ? { signal: options } : options;
  const model =
    normalizedOptions.model?.trim() ||
    process.env.GEMINI_TTS_MODEL?.trim() ||
    DEFAULT_TTS_MODEL;
  const voice =
    normalizedOptions.voice?.trim() ||
    process.env.GEMINI_TTS_VOICE?.trim() ||
    DEFAULT_TTS_VOICE;
  const signal = normalizedOptions.signal;

  const interactionStream = await withTimeout(
    getGenAI().interactions.create(
      {
        model,
        store: false,
        input: [
          {
            type: "user_input",
            content: [
              {
                type: "text",
                text,
              },
            ],
          },
        ],
        response_format: {
          type: "audio",
          mime_type: "audio/l16",
          sample_rate: DEFAULT_TTS_SAMPLE_RATE,
        },
        // Pin a deterministic seed alongside the fixed voice so narrator timbre and speed
        // stay consistent across repeated replies.
        generation_config: {
          seed: DEFAULT_TTS_SEED,
          speech_config: [
            {
              voice,
            },
          ],
        },
        stream: true,
      },
      {
        retries: { strategy: "none" },
        ...(signal ? { signal } : {}),
      },
    ),
    TTS_STREAM_CHUNK_TIMEOUT_MS,
    `Gemini TTS (${model}) stream init`,
  );

  const iterator = interactionStream[Symbol.asyncIterator]();
  let sampleRate = DEFAULT_TTS_SAMPLE_RATE;
  let channels = 1;

  async function pullNextChunk(): Promise<Uint8Array | null> {
    while (true) {
      const next = await withTimeout(
        iterator.next(),
        TTS_STREAM_CHUNK_TIMEOUT_MS,
        "Gemini TTS stream chunk",
      );
      if (next.done) return null;

      const event = next.value;
      if (event.event_type === "step.delta" && event.delta.type === "audio") {
        if (event.delta.sample_rate && event.delta.sample_rate > 0) {
          sampleRate = event.delta.sample_rate;
        }
        if (event.delta.channels && event.delta.channels > 0) {
          channels = event.delta.channels;
        }
        if (event.delta.data) {
          const bytes = Buffer.from(event.delta.data, "base64");
          if (bytes.length > 0) {
            return new Uint8Array(bytes);
          }
        }
      } else if (event.event_type === "error") {
        throw new Error(event.error?.message || "Gemini TTS stream failed");
      }
    }
  }

  const firstChunk = await pullNextChunk();
  if (!firstChunk) {
    throw new Error("Gemini TTS stream produced no audio chunks");
  }

  return {
    sampleRate,
    channels,
    firstChunk,
    pullNextChunk,
  };
}
