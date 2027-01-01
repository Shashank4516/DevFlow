import React, { useEffect, useState } from "react";
import { X } from "lucide-react";

import { fileIconFor } from "../MessageMedia";

const Thumbnail = ({ file }: { file: File }) => {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? <img src={url} alt="" /> : null;
};

interface PickedFilesProps {
  images: File[];
  files: File[];
  isSending: boolean;
  onRemoveImage: (index: number) => void;
  onRemoveFile: (index: number) => void;
}

/** Photos and files waiting to be sent, each with its own remove button. */
const PickedFiles = ({ images, files, isSending, onRemoveImage, onRemoveFile }: PickedFilesProps) => {
  if (!images.length && !files.length) return null;
  const chip = (file: File, index: number, isImage: boolean) => {
    const Icon = fileIconFor(file.name);
    return (
      <li key={`${isImage ? "image" : "file"}-${index}-${file.name}`}>
        {isImage ? <Thumbnail file={file} /> : <Icon size={15} strokeWidth={1.75} aria-hidden />}
        <span title={file.name}>{file.name}</span>
        <button
          type="button"
          disabled={isSending}
          onClick={() => (isImage ? onRemoveImage(index) : onRemoveFile(index))}
          aria-label={`Remove ${file.name}`}
        >
          <X size={13} />
        </button>
      </li>
    );
  };
  return (
    <ul className="om-composer__files" aria-label="Attachments">
      {images.map((file, index) => chip(file, index, true))}
      {files.map((file, index) => chip(file, index, false))}
    </ul>
  );
};

export default PickedFiles;
