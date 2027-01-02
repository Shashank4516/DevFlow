import React, { useEffect, useRef, useState } from "react";
import classnames from "classnames";
import { Pause, Play, Square, Trash2 } from "lucide-react";
import { VoiceBeam } from "voice-glow";

import SendDots from "../../../../components/SendDots";

export const formatVoiceClock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

/** Bar heights in px for levels between 0 and 1. */
const barHeight = (level: number) => Math.round(4 + Math.min(1, Math.max(0, level)) * 20);

/** White pixels, to match the app: no coloured edges on the line of light. */
const PIXEL_LINE = { core: "#ffffff", above: "#d4d4d4", mid: "#ffffff", below: "#a1a1a1" };

interface VoiceRecorderBarProps {
  mode: "recording" | "preview";
  /** Seconds recorded so far, or the length of the finished recording. */
  seconds: number;
  /** The microphone while it records: the pixels follow it. */
  stream: MediaStream | null;
  /** Loudness of the finished recording, from start to end, each between 0 and 1. */
  levels: number[];
  previewUrl?: string;
  sending?: boolean;
  sendDisabled?: boolean;
  onCancel: () => void;
  onStop: () => void;
  onSend: () => void;
}

/** Takes the place of the text box while a voice message is recorded or reviewed. */
const VoiceRecorderBar = ({
  mode,
  seconds,
  stream,
  levels,
  previewUrl,
  sending,
  sendDisabled,
  onCancel,
  onStop,
  onSend,
}: VoiceRecorderBarProps) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playedSeconds, setPlayedSeconds] = useState(0);

  useEffect(() => {
    setIsPlaying(false);
    setPlayedSeconds(0);
  }, [previewUrl]);

  const onTogglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const isRecording = mode === "recording";
  // The recorded length is known exactly; a recorded webm file often reports no duration.
  const progress = seconds > 0 ? Math.min(1, playedSeconds / seconds) : 0;
  const clock = isRecording
    ? formatVoiceClock(seconds)
    : formatVoiceClock(isPlaying || playedSeconds > 0 ? playedSeconds : seconds);

  return (
    <VoiceBeam
      className="voice-recorder-beam"
      look="dither"
      colorVariant="mono"
      bandColors={PIXEL_LINE}
      bandAberration={0}
      stream={stream}
      active={isRecording}
      borderRadius={10}
    >
      <div
        className={classnames("voice-recorder", { "voice-recorder--recording": isRecording })}
        role="group"
        aria-label={isRecording ? "Recording a voice message" : "Voice message ready to send"}
      >
        <button
          type="button"
          className="voice-recorder__icon-btn voice-recorder__discard"
          onClick={onCancel}
          disabled={sending}
          title="Delete recording"
          aria-label="Delete recording"
        >
          <Trash2 size={16} />
        </button>

        <div className="voice-recorder__track">
          {isRecording ? (
            <span className="voice-recorder__dot" aria-hidden="true" />
          ) : (
            <button
              type="button"
              className="voice-recorder__play"
              onClick={onTogglePlay}
              aria-label={isPlaying ? "Pause recording" : "Play recording"}
            >
              {isPlaying ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
            </button>
          )}

          <span className="voice-recorder__clock" aria-live={isRecording ? "off" : undefined}>
            {clock}
          </span>

          {/* While recording, the pixels take the place of the wave. */}
          <div className="voice-recorder__wave" aria-hidden="true">
            {!isRecording &&
              levels.map((level, index) => (
                <span
                  key={index}
                  className={classnames({ "is-played": (index + 1) / levels.length <= progress })}
                  style={{ height: barHeight(level) }}
                />
              ))}
          </div>

          {!isRecording && previewUrl ? (
            <audio
              ref={audioRef}
              src={previewUrl}
              preload="auto"
              onTimeUpdate={e => setPlayedSeconds(e.currentTarget.currentTime)}
              onEnded={() => {
                setIsPlaying(false);
                setPlayedSeconds(0);
              }}
            />
          ) : null}
        </div>

        {isRecording ? (
          <button
            type="button"
            className="voice-recorder__icon-btn voice-recorder__stop"
            onClick={onStop}
            title="Stop and listen"
            aria-label="Stop recording and listen"
          >
            <Square size={12} fill="currentColor" />
          </button>
        ) : null}

        <button
          type="button"
          className="om-composer__send"
          disabled={!!sendDisabled || !!sending}
          onClick={onSend}
          title="Send voice message"
          aria-label="Send voice message"
        >
          <SendDots isSending={sending} />
        </button>
      </div>
    </VoiceBeam>
  );
};

export default VoiceRecorderBar;
