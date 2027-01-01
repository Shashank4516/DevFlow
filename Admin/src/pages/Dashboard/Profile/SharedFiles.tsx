import React, { useMemo, useState } from "react";
import { Download, FileText } from "lucide-react";

import LightBox from "../../../components/LightBox";
import { showErrorNotification } from "../../../helpers/notifications";
import { AttachedfileTypes, MediaTypes } from "../../../data/myProfile";

const IMAGES_SHOWN = 10;
const FILES_SHOWN = 4;

interface SharedFilesProps {
  media?: MediaTypes;
  files?: AttachedfileTypes;
}

/** Pictures and files this person has sent in chats. */
const SharedFiles = ({ media, files }: SharedFilesProps) => {
  const [allImages, setAllImages] = useState(false);
  const [allFiles, setAllFiles] = useState(false);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const images = media?.list || [];
  const documents = files?.list || [];
  const lightBoxImages = useMemo(
    () => (media?.list || []).map(item => ({ id: item.id, downloadLink: item.url })),
    [media],
  );
  if (!images.length && !documents.length) {
    return <p className="om-set-card om-shared__empty">Photos and files you send in chats show up here.</p>;
  }

  return (
    <div className="om-set-card om-shared">
      {images.length > 0 && (
        <div className="om-shared__images">
          {(allImages ? images : images.slice(0, IMAGES_SHOWN)).map((item, index) => (
            <button key={item.id} type="button" aria-label={`Open photo ${index + 1}`} onClick={() => setOpenIndex(index)}>
              <img src={item.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {!allImages && images.length > IMAGES_SHOWN && (
        <button type="button" className="om-shared__more" onClick={() => setAllImages(true)}>
          Show all {images.length} photos
        </button>
      )}
      {(allFiles ? documents : documents.slice(0, FILES_SHOWN)).map(file => (
        <a
          key={file.id}
          className="om-set-row om-shared__file"
          href={file.downloadUrl}
          download={file.fileName}
          onClick={event => {
            if (file.downloadUrl && file.downloadUrl !== "#") return;
            event.preventDefault();
            showErrorNotification("This is a sample file, so there is nothing to download.");
          }}
        >
          <FileText size={16} aria-hidden />
          <span className="om-shared__name">{file.fileName}</span>
          <span className="om-shared__size">{file.size}</span>
          <Download size={15} aria-label="Download" />
        </a>
      ))}
      {!allFiles && documents.length > FILES_SHOWN && (
        <button type="button" className="om-shared__more" onClick={() => setAllFiles(true)}>
          Show all {documents.length} files
        </button>
      )}
      {openIndex !== null && (
        <LightBox isOpen images={lightBoxImages} defaultIdx={openIndex} onClose={() => setOpenIndex(null)} />
      )}
    </div>
  );
};

export default SharedFiles;
