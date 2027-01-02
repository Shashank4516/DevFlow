import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

import { useWaveform } from "./useWaveform";

/** One pixel of the wave and the gap after it, in px. */
const CELL = 2;
const STEP = 3;
/** Rows of pixels at the loudest point. Odd, so that every column is centred. */
const ROWS = 9;
const HEIGHT = ROWS * STEP - 1;

export const voiceClock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

/** Draws the loudness as columns of pixels: one pixel for silence, all rows for the loudest part. */
const pixelPath = (levels: number[], width: number) => {
  const columns = Math.max(1, Math.floor((width + STEP - CELL) / STEP));
  const heights = Array.from({ length: columns }, (_, column) => {
    const start = Math.floor((column / columns) * levels.length);
    const end = Math.max(start + 1, Math.floor(((column + 1) / columns) * levels.length));
    const group = levels.slice(start, end);
    return group.reduce((sum, value) => sum + value, 0) / group.length;
  });
  const loudest = Math.max(...heights) || 1;
  let path = "";
  for (let column = 0; column < columns; column += 1) {
    const arm = Math.round((heights[column] / loudest) * ((ROWS - 1) / 2)); // pixels above and below the middle one
    for (let row = (ROWS - 1) / 2 - arm; row <= (ROWS - 1) / 2 + arm; row += 1) {
      path += `M${column * STEP} ${row * STEP}h${CELL}v${CELL}h-${CELL}z`;
    }
  }
  return path;
};

/** The note that is playing. Starting another one pauses it. */
let playing: HTMLAudioElement | null = null;

interface VoicePlayerProps {
  src?: string;
  /** Length in seconds, shown until the file itself has been read. */
  seconds?: number | null;
}

/** Play button, pixel wave and time: the same for a note in the chat and one about to be sent. */
const VoicePlayer = ({ src, seconds }: VoicePlayerProps) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const waveRef = useRef<HTMLSpanElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [width, setWidth] = useState(0);
  const waveform = useWaveform(src);
  const duration = waveform.duration || seconds || 0;
  const progress = duration > 0 ? Math.min(1, position / duration) : 0;
  const path = useMemo(() => pixelPath(waveform.levels, width), [waveform.levels, width]);

  useLayoutEffect(() => {
    const wave = waveRef.current;
    if (!wave) return undefined;
    setWidth(wave.clientWidth);
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => setWidth(wave.clientWidth));
    observer.observe(wave);
    return () => observer.disconnect();
  }, []);

  // Follows the sound on every frame while playing; the player's own updates come only a few times a second.
  useEffect(() => {
    if (!isPlaying) return undefined;
    let frame = 0;
    const follow = () => {
      if (audioRef.current) setPosition(audioRef.current.currentTime);
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [isPlaying]);

  const onTogglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) audio.play().catch(() => setIsPlaying(false));
    else audio.pause();
  };

  return (
    <div className="om-voice">
      <button
        type="button"
        className="om-voice__play"
        onClick={onTogglePlay}
        aria-label={isPlaying ? "Pause voice message" : "Play voice message"}
      >
        {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>
      <span className="om-voice__wave" ref={waveRef}>
        {/* Two copies: grey underneath, and the played part on top. */}
        <svg width={width} height={HEIGHT} aria-hidden>
          <path d={path} />
        </svg>
        <svg
          width={width}
          height={HEIGHT}
          style={{ clipPath: `inset(0 ${(1 - progress) * 100}% 0 0)` }}
          aria-hidden
        >
          <path d={path} />
        </svg>
        {/* Invisible over the wave: click, drag or use the arrow keys to move through the sound. */}
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(position, duration || 1)}
          aria-label="Position in the voice message"
          aria-valuetext={`${voiceClock(position)} of ${voiceClock(duration)}`}
          onChange={e => {
            const next = Number(e.target.value);
            if (audioRef.current) audioRef.current.currentTime = next;
            setPosition(next);
          }}
        />
      </span>
      <span className="om-voice__time">
        {voiceClock(isPlaying || position > 0 ? position : Math.round(duration))}
      </span>
      <audio
        ref={audioRef}
        preload="metadata"
        src={src}
        onPlay={e => {
          if (playing !== e.currentTarget) playing?.pause();
          playing = e.currentTarget;
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setPosition(0);
        }}
      />
    </div>
  );
};

export default VoicePlayer;
