import React, { useState } from "react";
import classnames from "classnames";
import { Modal, ModalBody } from "reactstrap";

// interface
import { CallItem } from "../data/calls";

//images
import imagePlaceholder from "../assets/images/users/user-dummy-img.jpg";

interface AudioCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: CallItem | null;
}

/** Voice call card, in the same style as the rest of the app: one card, square buttons, a red end button. */
const AudioCallModal = ({ isOpen, onClose, user }: AudioCallModalProps) => {
  const [muted, setMuted] = useState(false);
  const [speakerOff, setSpeakerOff] = useState(false);
  const name = user ? `${user.firstName} ${user.lastName}`.trim() : "";

  return (
    <Modal
      isOpen={isOpen}
      toggle={onClose}
      tabIndex={-1}
      centered
      className="om-voice-call"
      contentClassName="om-voice-call__card"
    >
      <ModalBody className="p-0">
        <header className="om-voice-call__head">
          <span className="om-voice-call__label">Voice call</span>
          <button type="button" className="om-square-btn om-square-btn--outline" aria-label="Close" onClick={onClose}>
            <i className="bx bx-x" />
          </button>
        </header>

        <div className="om-voice-call__who">
          <img
            src={user && user.profileImage ? user.profileImage : imagePlaceholder}
            alt=""
            className="om-voice-call__avatar"
          />
          <h5 className="om-voice-call__name" title={name}>
            {name}
          </h5>
          <span className="om-voice-call__status">Calling…</span>
        </div>

        <footer className="om-voice-call__controls">
          <button
            type="button"
            className={classnames("om-call-btn", { "is-off": muted })}
            aria-pressed={muted}
            onClick={() => setMuted(m => !m)}
          >
            <i className={muted ? "bx bx-microphone-off" : "bx bx-microphone"} />
            <span>{muted ? "Unmute" : "Mute"}</span>
          </button>
          <button
            type="button"
            className={classnames("om-call-btn", { "is-off": speakerOff })}
            aria-pressed={speakerOff}
            onClick={() => setSpeakerOff(s => !s)}
          >
            <i className={speakerOff ? "bx bx-volume-mute" : "bx bx-volume-full"} />
            <span>Speaker</span>
          </button>
          <button type="button" className="om-call-btn is-end" onClick={onClose}>
            <i className="mdi mdi-phone-hangup" />
            <span>End call</span>
          </button>
        </footer>
      </ModalBody>
    </Modal>
  );
};

export default AudioCallModal;
