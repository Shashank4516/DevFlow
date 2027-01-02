import React from "react";
import { Square, Trash2 } from "lucide-react";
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
  onSend,
}: VoiceRecorderBarProps) => {
  const isRecording = mode === "recording";

  return (
    <div
      className="om-recorder"
      role="group"
      aria-label={isRecording ? "Recording a voice message" : "Voice message ready to send"}
    >
      <button
        type="button"
        className="om-head-btn"
        onClick={onCancel}
        disabled={sending}
        title="Delete recording"
        aria-label="Delete recording"
      >
        <Trash2 size={16} />
      </button>

      {isRecording ? (
        <>
          <span className="om-recorder__clock" title={microphoneName(stream)}>
            {voiceClock(seconds)}
          </span>
          {/* The pixels have a lane of their own, so they never run under the buttons. */}
          <VoiceBeam
            className="om-recorder__lane"
            look="dither"
            colorVariant="mono"
            bandColors={PIXEL_LINE}
            bandAberration={0}
            bandTail={0}
            pixelMagnet={0}
            sensitivity={4.5}
            scale={0.8}
            stream={stream}
            borderRadius={0}
          >
            <div />
          </VoiceBeam>
          <button
            type="button"
            className="om-head-btn"
            onClick={onStop}
            title="Stop and listen"
            aria-label="Stop recording and listen"
          >
            <Square size={13} fill="currentColor" />
          </button>
        </>
      ) : (
        <VoicePlayer src={previewUrl} seconds={seconds} />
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
  );
};

export default VoiceRecorderBar;
