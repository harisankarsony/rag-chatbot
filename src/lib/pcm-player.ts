/**
 * Progressive Web Audio player for streaming 16-bit signed little-endian linear PCM (`audio/l16`),
 * with odd-byte carryover alignment, gapless scheduled playback, and RIFF WAV Blob caching.
 */

export function getAudioContextConstructor():
  | typeof AudioContext
  | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  );
}

/**
 * Unlocks a shared AudioContext synchronously inside a user tap/click gesture
 * so subsequent async TTS chunk scheduling succeeds cleanly on iOS Safari.
 */
export function unlockPcmAudioContext(
  ctxRef: { current: AudioContext | null },
  preferredSampleRate = 24_000,
): AudioContext | null {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return null;

  if (!ctxRef.current || ctxRef.current.state === "closed") {
    try {
      ctxRef.current = new AudioCtx({ sampleRate: preferredSampleRate });
    } catch {
      ctxRef.current = new AudioCtx();
    }
  }

  const ctx = ctxRef.current;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  try {
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore synchronous unlock failures on restricted devices
  }

  return ctx;
}

/**
 * Wraps raw signed 16-bit little-endian PCM chunks in a playable 44-byte RIFF WAV Blob
 * so completed streams cache locally and replay offline with zero extra TTS calls.
 */
export function encodePcmChunksToWavBlob(
  chunks: Uint8Array[],
  sampleRate: number,
  channels: number,
): Blob {
  let totalDataBytes = 0;
  for (const chunk of chunks) {
    totalDataBytes += chunk.byteLength;
  }

  const alignedBytes = totalDataBytes - (totalDataBytes % (2 * channels));
  const buffer = new ArrayBuffer(44 + alignedBytes);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  const blockAlign = channels * 2;
  const byteRate = sampleRate * blockAlign;

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + alignedBytes, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // Linear PCM format
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, "data");
  view.setUint32(40, alignedBytes, true);

  const dest = new Uint8Array(buffer, 44);
  let offset = 0;
  for (const chunk of chunks) {
    if (offset >= alignedBytes) break;
    const copyLen = Math.min(chunk.byteLength, alignedBytes - offset);
    dest.set(chunk.subarray(0, copyLen), offset);
    offset += copyLen;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export interface StreamPcmPlaybackOptions {
  response: Response;
  audioContext: AudioContext;
  sampleRate: number;
  channels: number;
  signal: AbortSignal;
  activeSources: Set<AudioBufferSourceNode>;
  onFirstAudioScheduled?: () => void;
  onWavReady?: (blob: Blob) => void;
}

function isAudioContextRunning(ctx: AudioContext): boolean {
  return ctx.state === "running";
}

/**
 * Reads streaming `audio/l16` bytes from `response.body`, schedules gapless Web Audio buffers
 * immediately as chunks arrive, caches the full WAV Blob as soon as the stream completes,
 * and waits for the final scheduled chunk to finish playing.
 */
export async function playStreamingPcmResponse({
  response,
  audioContext,
  sampleRate,
  channels,
  signal,
  activeSources,
  onFirstAudioScheduled,
  onWavReady,
}: StreamPcmPlaybackOptions): Promise<Blob | null> {
  if (!response.body) {
    throw new Error("Empty streaming audio response body");
  }

  if (audioContext.state === "suspended") {
    await Promise.race([
      audioContext.resume().catch(() => {}),
      new Promise<void>((resolve) => setTimeout(resolve, 350)),
    ]);
    if (!isAudioContextRunning(audioContext)) {
      const autoplayErr = new Error("Audio playback requires user interaction");
      autoplayErr.name = "NotAllowedError";
      throw autoplayErr;
    }
  }

  const reader = response.body.getReader();
  const rawChunks: Uint8Array[] = [];
  const bytesPerFrame = 2 * channels;
  let leftover = new Uint8Array(0);
  let nextStartTime = audioContext.currentTime + 0.03;
  let scheduledFirstChunk = false;
  let lastSource: AudioBufferSourceNode | null = null;
  let completedReading = false;

  const abortListener = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", abortListener, { once: true });

  try {
    while (true) {
      if (signal.aborted) break;
      const { value, done } = await reader.read();
      if (done) {
        completedReading = true;
        break;
      }
      if (!value || value.byteLength === 0) continue;

      rawChunks.push(value);

      // Carry over trailing unaligned bytes so every frame starts cleanly on a 16-bit PCM boundary.
      let combined: Uint8Array;
      if (leftover.byteLength > 0) {
        combined = new Uint8Array(leftover.byteLength + value.byteLength);
        combined.set(leftover, 0);
        combined.set(value, leftover.byteLength);
      } else {
        combined = value;
      }

      const usableBytes =
        combined.byteLength - (combined.byteLength % bytesPerFrame);
      leftover =
        usableBytes < combined.byteLength
          ? combined.slice(usableBytes)
          : new Uint8Array(0);

      if (usableBytes === 0) continue;

      const frameCount = usableBytes / bytesPerFrame;
      const audioBuffer = audioContext.createBuffer(
        channels,
        frameCount,
        sampleRate,
      );
      const view = new DataView(
        combined.buffer,
        combined.byteOffset,
        usableBytes,
      );

      for (let ch = 0; ch < channels; ch++) {
        const channelData = audioBuffer.getChannelData(ch);
        for (let frame = 0; frame < frameCount; frame++) {
          const byteIndex = (frame * channels + ch) * 2;
          channelData[frame] = view.getInt16(byteIndex, true) / 32768;
        }
      }

      if (signal.aborted) break;

      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);

      const startAt = Math.max(audioContext.currentTime + 0.02, nextStartTime);
      source.start(startAt);
      nextStartTime = startAt + audioBuffer.duration;

      activeSources.add(source);
      lastSource = source;
      source.addEventListener("ended", () => {
        activeSources.delete(source);
      });

      if (!scheduledFirstChunk) {
        scheduledFirstChunk = true;
        onFirstAudioScheduled?.();
      }
    }
  } finally {
    signal.removeEventListener("abort", abortListener);
  }

  if (signal.aborted || !completedReading) {
    return null;
  }

  const cachedWav =
    rawChunks.length > 0
      ? encodePcmChunksToWavBlob(rawChunks, sampleRate, channels)
      : null;

  if (cachedWav) {
    onWavReady?.(cachedWav);
  }

  // Wait until the final scheduled buffer finishes playing cleanly
  if (lastSource && activeSources.has(lastSource)) {
    const tailSource = lastSource;
    await new Promise<void>((resolve) => {
      if (!activeSources.has(tailSource) || signal.aborted) {
        resolve();
        return;
      }
      const finish = () => {
        signal.removeEventListener("abort", finish);
        tailSource.removeEventListener("ended", finish);
        resolve();
      };
      tailSource.addEventListener("ended", finish, { once: true });
      signal.addEventListener("abort", finish, { once: true });
    });
  }

  return cachedWav;
}
