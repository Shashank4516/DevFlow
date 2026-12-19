import React, { useEffect, useRef, useState } from "react";
import classnames from "classnames";
import { Button } from "reactstrap";

export const formatVoiceClock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

/** Bar heights in px for levels between 0 and 1. */
const barHeight = (level: number) => Math.round(4 + Math.min(1, Math.max(0, level)) * 20);

interface VoiceRecorderBarProps {
  mode: "recording" | "preview";
  /** Seconds recorded so far, or the length of the finished recording. */
  seconds: number;
  /** Loudness samples, newest last, each between 0 and 1. */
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
        <i className="bx bx-trash" />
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
            <i className={isPlaying ? "bx bx-pause" : "bx bx-play"} />
          </button>
        )}

        <span className="voice-recorder__clock" aria-live={isRecording ? "off" : undefined}>
          {clock}
        </span>

        <div className={classnames("voice-recorder__wave", { "is-live": isRecording })} aria-hidden="true">
          {levels.map((level, index) => (
            <span
              key={index}
              className={classnames({
                "is-played": !isRecording && (index + 1) / levels.length <= progress,
              })}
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
          <i className="bx bx-stop" />
        </button>
      ) : null}

      <div className="chat-input-links">
        <div className="links-list-item">
          <Button
            color="primary"
            type="button"
            disabled={!!sendDisabled || !!sending}
            className="btn btn-primary btn-lg chat-send waves-effect waves-light"
            onClick={onSend}
            title="Send voice message"
            aria-label="Send voice message"
          >
            {sending ? (
              <span className="spinner-border spinner-border-sm" role="status" />
            ) : (
              <i className="bx bx-up-arrow-alt align-middle"></i>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default VoiceRecorderBar;
