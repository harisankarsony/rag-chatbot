import { ChatApiError } from "@/lib/chat-errors";
import { GoogleGenAI } from "@google/genai";

const EMBED_TIMEOUT_MS = 8_000;
const TRANSLATE_TIMEOUT_MS = 6_000;
const TRANSCRIBE_TIMEOUT_MS = 25_000;
const TTS_TIMEOUT_MS = 25_000;
const TTS_STREAM_CHUNK_TIMEOUT_MS = 15_000;

const DEFAULT_TRANSCRIBE_MODEL = "gemini-3.5-transcribe";
const DEFAULT_TTS_MODEL = "gemini-3.8-flash-lite-tts";
const DEFAULT_TRANSLATE_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_TTS_VOICE = "Sulafat";
const DEFAULT_TTS_SAMPLE_RATE = 24_000;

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
    getGenAI().interactions.create(
      {
        model: process.env.GEMINI_MODEL?.trim() || DEFAULT_TRANSLATE_MODEL,
        store: false,
        system_instruction:
          "Translate the user query into a concise, natural English search query for searching Sreedhareeyam Ayurvedic Eye Hospital's knowledge base. Preserve proper names like Sreedhareeyam, Sunetra, Sreemed, Netra Tarpana, Koothattukulam. Output ONLY the English text with no quotes or explanation.",
        input: query,
      },
      { retries: { strategy: "none" } },
    ),
    TRANSLATE_TIMEOUT_MS,
    "Gemini query translation",
  );

  const translated = response.output_text?.trim();
  return translated || query;
}

/**
 * Transcribes spoken audio across languages using Gemini 3.5 Transcribe
 * in smart mode with Sreedhareeyam domain vocabulary biasing.
 */
export async function transcribeAudio(
  base64Audio: string,
  mimeType: string,
  languageCode?: string,
): Promise<string> {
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
            custom_vocabulary: SREEDHAREEYAM_CUSTOM_VOCABULARY,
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
 * using Gemini 3.8 Flash-Lite TTS across 100+ automatically detected languages.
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
                annotations: [
                  {
                    type: "speech_metadata",
                    style: "warm, calm, clear, and empathetic guide",
                  },
                ],
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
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

/**
 * Opens a streaming Gemini TTS interaction returning raw 24 kHz mono 16-bit PCM chunks
 * as soon as synthesis begins, awaiting only the first audio chunk up front so errors
 * still surface cleanly before committing the HTTP 200 response.
 */
export async function openSpeechStream(
  text: string,
  signal?: AbortSignal,
): Promise<SpeechPcmStream> {
  const interactionStream = await withTimeout(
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
                annotations: [
                  {
                    type: "speech_metadata",
                    style: "warm, calm, clear, and empathetic guide",
                  },
                ],
              },
            ],
          },
        ],
        response_format: {
          type: "audio",
          mime_type: "audio/l16",
          sample_rate: DEFAULT_TTS_SAMPLE_RATE,
        },
        generation_config: {
          speech_config: [
            {
              voice: process.env.GEMINI_TTS_VOICE?.trim() || DEFAULT_TTS_VOICE,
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
    "Gemini TTS stream init",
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
