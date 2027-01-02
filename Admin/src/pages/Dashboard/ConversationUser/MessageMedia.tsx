import React, { useState } from "react";
import {
  Download,
  File as FileIcon,
  FileArchive,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  type LucideIcon,
} from "lucide-react";

import LightBox from "../../../components/LightBox";
import { AttachmentTypes, ImageTypes } from "../../../data/messages";
import VoicePlayer from "./VoicePlayer";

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

export const Attachments = ({ attachments }: { attachments: AttachmentTypes[] }) => (
  <div className="om-msg__files">
    {attachments.map((attachment, index) =>
      attachment.type === "voice" ? (
        <div key={attachment.id ?? index} className="om-msg-voice">
          <VoicePlayer src={attachment.downloadLink} seconds={attachment.duration} />
        </div>
      ) : (
        <FileCard key={attachment.id ?? index} file={attachment} />
      ),
    )}
  </div>
);
