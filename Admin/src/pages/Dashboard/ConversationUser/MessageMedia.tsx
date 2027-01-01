import React, { useEffect, useRef, useState } from "react";
import {
  Download,
  File as FileIcon,
  FileArchive,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  Pause,
  Play,
  type LucideIcon,
} from "lucide-react";

import LightBox from "../../../components/LightBox";
import { AttachmentTypes, ImageTypes } from "../../../data/messages";
import { useWaveform } from "./useWaveform";

/** Photos in a message. A click opens them full size. */
export const Images = ({ images }: { images: ImageTypes[] }) => {
  const [opened, setOpened] = useState<number | null>(null);
  return (
    <div className="om-msg__images">
      {images.map((image, index) => (
        <button
          key={image.id ?? index}
          type="button"
          onClick={() => setOpened(index)}
          aria-label={images.length > 1 ? `Open photo ${index + 1} of ${images.length}` : "Open photo"}
        >
          <img src={image.downloadLink} alt="" />
        </button>
      ))}
      {opened !== null && (
        <LightBox isOpen images={images} onClose={() => setOpened(null)} defaultIdx={opened} />
      )}
    </div>
  );
};

const extensionOf = (name?: string) => /\.([a-z0-9]{1,5})$/i.exec(name || "")?.[1].toLowerCase() || "";

const FILE_ICONS: [LucideIcon, string[]][] = [
  [FileText, ["pdf", "doc", "docx", "txt", "md", "rtf"]],
  [FileArchive, ["zip", "rar", "7z", "gz", "tar"]],
  [FileImage, ["png", "jpg", "jpeg", "gif", "svg", "webp", "fig"]],
  [FileSpreadsheet, ["xls", "xlsx", "csv"]],
  [FileCode, ["js", "jsx", "ts", "tsx", "css", "scss", "html", "json", "sql", "sh", "yml", "yaml"]],
];

export const fileIconFor = (name?: string): LucideIcon =>
  FILE_ICONS.find(([, extensions]) => extensions.includes(extensionOf(name)))?.[0] || FileIcon;

const FileCard = ({ file }: { file: AttachmentTypes }) => {
  const Icon = fileIconFor(file.name);
  const details = [extensionOf(file.name).toUpperCase(), file.desc].filter(Boolean).join(" · ");
  return (
    <a
      className="om-msg-file"
      href={file.downloadLink || undefined}
      download
      target="_blank"
      rel="noreferrer"
      aria-label={`Download ${file.name}`}
    >
      <span className="om-msg-file__icon">
        <Icon size={18} strokeWidth={1.75} aria-hidden />
      </span>
      <span className="om-msg-file__text">
        <span className="om-msg-file__name" title={file.name}>
          {file.name}
        </span>
        {details && <span className="om-msg-file__meta">{details}</span>}
      </span>
      <Download className="om-msg-file__download" size={16} strokeWidth={1.75} aria-hidden />
    </a>
  );
};

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const WaveBars = ({ levels }: { levels: number[] }) => (
  <span className="om-msg-voice__bars" aria-hidden>
    {levels.map((level, index) => (
      <i key={index} style={{ height: `${Math.round(3 + level * 21)}px` }} />
    ))}
  </span>
);

const VoiceNote = ({ note }: { note: AttachmentTypes }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const waveform = useWaveform(note.downloadLink);
  const [savedDuration, setSavedDuration] = useState(note.duration || 0);
  const duration = waveform.duration || savedDuration;
  const [position, setPosition] = useState(0);
  const progress = duration > 0 ? Math.min(1, position / duration) : 0;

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
    <div className="om-msg-voice">
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? "Pause voice message" : "Play voice message"}
      >
        {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
      </button>
      <span className="om-msg-voice__wave" style={{ "--progress": `${progress * 100}%` } as React.CSSProperties}>
        <WaveBars levels={waveform.levels} />
        <WaveBars levels={waveform.levels} />
        {/* Invisible over the wave: click, drag or use the arrow keys to move through the sound. */}
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(position, duration || 1)}
          aria-label="Position in the voice message"
          aria-valuetext={`${clock(position)} of ${clock(duration)}`}
          onChange={e => {
            const next = Number(e.target.value);
            if (audioRef.current) audioRef.current.currentTime = next;
            setPosition(next);
          }}
        />
      </span>
      <span className="om-msg-voice__time">{clock(isPlaying || position > 0 ? position : duration)}</span>
      <audio
        ref={audioRef}
        preload="metadata"
        src={note.downloadLink}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setPosition(0);
        }}
        onLoadedMetadata={e => {
          // Recorded files often report no length (Infinity); keep the one saved with the message.
          const length = e.currentTarget.duration;
          if (Number.isFinite(length) && length > 0) setSavedDuration(length);
        }}
      />
    </div>
  );
};

export const Attachments = ({ attachments }: { attachments: AttachmentTypes[] }) => (
  <div className="om-msg__files">
    {attachments.map((attachment, index) =>
      attachment.type === "voice" ? (
        <VoiceNote key={attachment.id ?? index} note={attachment} />
      ) : (
        <FileCard key={attachment.id ?? index} file={attachment} />
      ),
    )}
  </div>
);
