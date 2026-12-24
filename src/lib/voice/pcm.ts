// src/lib/voice/pcm.ts
export interface DecodedPcmAudio {
  pcmBytes: Uint8Array;
  durationMs: number;
  sampleRate: number;
}

/**
 * Decodes an MP3/WAV Blob into 16kHz, mono, 16-bit signed little-endian PCM
 * compatible with both Anam Audio Passthrough and Simli sendAudioData().
 */
export async function decodeAudioBlobToPcm16kMono(
  blob: Blob,
  targetSampleRate = 16000
): Promise<DecodedPcmAudio> {
  const arrayBuffer = await blob.arrayBuffer();

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;

  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    decodeCtx.close().catch(() => {});
  }

  // Resample and downmix to mono 16kHz using OfflineAudioContext
  const targetFrameCount = Math.max(
    1,
    Math.ceil(decoded.duration * targetSampleRate)
  );
  const offlineCtx = new OfflineAudioContext(
    1,
    targetFrameCount,
    targetSampleRate
  );
  const source = offlineCtx.createBufferSource();
  source.buffer = decoded;
  source.connect(offlineCtx.destination);
  source.start(0);

  const rendered = await offlineCtx.startRendering();
  const float32Samples = rendered.getChannelData(0);

  // Convert Float32 [-1, 1] -> Int16 little-endian PCM
  const pcmBuffer = new ArrayBuffer(float32Samples.length * 2);
  const view = new DataView(pcmBuffer);

  for (let i = 0; i < float32Samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32Samples[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(i * 2, Math.round(int16), true);
  }

  return {
    pcmBytes: new Uint8Array(pcmBuffer),
    durationMs: Math.round(rendered.duration * 1000),
    sampleRate: targetSampleRate,
  };
}

/**
 * Splits PCM16 bytes into clean even-byte chunks (default 6400 bytes = 200ms @ 16kHz mono).
 */
export function chunkPcmBytes(
  pcmBytes: Uint8Array,
  chunkSizeBytes = 6400
): Uint8Array[] {
  const safeSize = chunkSizeBytes % 2 === 0 ? chunkSizeBytes : chunkSizeBytes + 1;
  const chunks: Uint8Array[] = [];
  for (let offset = 0; offset < pcmBytes.length; offset += safeSize) {
    chunks.push(pcmBytes.subarray(offset, offset + safeSize));
  }
  return chunks;
}