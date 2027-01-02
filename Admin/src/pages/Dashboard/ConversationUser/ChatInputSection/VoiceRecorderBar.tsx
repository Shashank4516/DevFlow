import React from "react";
import { Mic, RotateCcw, Square, Trash2 } from "lucide-react";
import { VoiceBeam } from "voice-glow";

import SendDots from "../../../../components/SendDots";
import VoicePlayer, { voiceClock } from "../VoicePlayer";

/** White pixels, to match the app: no coloured edges on the line of light. */
const PIXEL_LINE = { core: "#ffffff", above: "#d4d4d4", mid: "#ffffff", below: "#a1a1a1" };

/** "MacBook Pro Microphone", without the "Default - " and "(Built-in)" some browsers add. */
const microphoneName = (stream: MediaStream | null) =>
  (stream?.getAudioTracks()[0]?.label || "").replace(/^Default - /, "").replace(/ \([^)]*\)$/, "");

interface VoiceRecorderBarProps {
  mode: "recording" | "preview";
  /** Seconds recorded so far, or the length of the finished recording. */
  seconds: number;
  /** The microphone while it records: the pixels follow it. */
  stream: MediaStream | null;
  previewUrl?: string;
  sending?: boolean;
  sendDisabled?: boolean;
  onCancel: () => void;
  onStop: () => void;
  onRecordAgain: () => void;
  onSend: () => void;
}

/** Takes the place of the text box while a voice message is recorded or reviewed. */
const VoiceRecorderBar = ({
  mode,
  seconds,
  stream,
  previewUrl,
  sending,
  sendDisabled,
  onCancel,
  onStop,
  onRecordAgain,
  onSend,
}: VoiceRecorderBarProps) => {
  const isRecording = mode === "recording";

  const microphone = microphoneName(stream);

  return (
    <div
      className="om-recorder"
      role="group"
      aria-label={isRecording ? "Recording a voice message" : "Voice message ready to send"}
    >
      <VoiceBeam
        look="dither"
        colorVariant="mono"
        bandColors={PIXEL_LINE}
        bandAberration={0}
        bandTail={0}
        pixelMagnet={0}
        sensitivity={4.5}
        stream={stream}
        active={isRecording}
        borderRadius={0}
      >
        <div className="om-recorder__stage">
          {isRecording ? (
            <div className="om-recorder__head">
              <span className="om-recorder__live">Recording</span>
              <span className="om-recorder__clock">{voiceClock(seconds)}</span>
              {microphone && (
                <span className="om-recorder__mic" title={microphone}>
                  <Mic size={13} aria-hidden />
                  <span>{microphone}</span>
                </span>
              )}
            </div>
          ) : (
            <VoicePlayer src={previewUrl} seconds={seconds} />
          )}
        </div>
      </VoiceBeam>

      <div className="om-recorder__bar">
        <button type="button" className="om-recorder__btn" onClick={onCancel} disabled={sending}>
          <Trash2 size={15} aria-hidden />
          {isRecording ? "Cancel" : "Delete"}
        </button>
        {isRecording ? (
          <button type="button" className="om-recorder__btn is-main" onClick={onStop}>
            <Square size={11} fill="currentColor" aria-hidden />
            Stop
          </button>
        ) : (
          <button type="button" className="om-recorder__btn is-main" onClick={onRecordAgain} disabled={sending}>
            <RotateCcw size={14} aria-hidden />
            Record again
          </button>
        )}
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
    </div>
  );
};

export default VoiceRecorderBar;
