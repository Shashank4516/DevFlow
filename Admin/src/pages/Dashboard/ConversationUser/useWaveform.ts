import { useEffect, useState } from "react";

/** Enough for the widest wave; narrower ones average several together. */
const BARS = 240;
/** Shown while the sound loads, and kept if it can't be read: a flat line, not an invented wave. */
const FLAT: number[] = Array(BARS).fill(0);

export interface Waveform {
  /** Loudness from start to end, each between 0 and 1. */
  levels: number[];
  /** Exact length in seconds, or 0 when unknown. */
  duration: number;
}

const measure = async (url: string): Promise<Waveform> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Voice file: ${response.status}`);
  const data = await response.arrayBuffer();
  const sound = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data);
  const samples = sound.getChannelData(0);
  const size = samples.length / BARS;
  const loudness = FLAT.map((_, bar) => {
    const start = Math.floor(bar * size);
    const end = Math.max(start + 1, Math.floor((bar + 1) * size));
    let sum = 0;
    for (let i = start; i < end; i += 1) sum += (samples[i] || 0) ** 2;
    return Math.sqrt(sum / (end - start));
  });
  // Scaled to the loudest part, so quiet recordings still show their shape. Silence stays flat.
  const loudest = Math.max(...loudness);
  return {
    levels: loudest < 0.002 ? FLAT : loudness.map(level => (level / loudest) ** 0.7),
    duration: sound.duration,
  };
};

/** One measurement per file, shared by every time the message is shown. */
const measured = new Map<string, Promise<Waveform>>();

/** The real shape of a voice recording. */
export const useWaveform = (url?: string): Waveform => {
  const [waveform, setWaveform] = useState<Waveform>({ levels: FLAT, duration: 0 });
  useEffect(() => {
    if (!url || url === "#") return undefined;
    let isCurrent = true;
    let pending = measured.get(url);
    if (!pending) {
      pending = measure(url);
      measured.set(url, pending);
      // Not remembered, so a dropped connection is tried again next time.
      pending.catch(() => measured.delete(url));
    }
    pending.then(
      result => isCurrent && setWaveform(result),
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [url]);
  return waveform;
};
