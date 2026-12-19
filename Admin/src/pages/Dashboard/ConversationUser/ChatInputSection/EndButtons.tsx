import React from "react";
import classnames from "classnames";

import { Button } from "reactstrap";
interface EndButtonsProps {
  onSubmit: () => void;
  disabled: boolean;
  onToggleRecording: () => void;
  isRecording: boolean;
  recordingDisabled?: boolean;
  /** Text or attachments are waiting. On phones the mic shows only while the box is empty. */
  hasContent?: boolean;
}
const EndButtons = ({
  onSubmit,
  disabled,
  onToggleRecording,
  isRecording,
  recordingDisabled,
  hasContent,
}: EndButtonsProps) => {
  return (
    <div className="chat-input-links ms-2 gap-md-1">
      {/* Phones have room for one button: the mic when the box is empty, Send otherwise. */}
      <div className={classnames("links-list-item", { "d-none d-sm-block": hasContent })}>
        <Button
          color="none"
          type="button"
          className="btn btn-link text-decoration-none btn-lg waves-effect chat-mic"
          onClick={onToggleRecording}
          disabled={!!recordingDisabled}
          title={isRecording ? "Stop voice recording" : "Record voice message"}
          aria-label={isRecording ? "Stop voice recording" : "Record voice message"}
        >
          <i className="bx bx-microphone align-middle"></i>
        </Button>
      </div>
      <div className={classnames("links-list-item", { "d-none d-sm-block": !hasContent })}>
        <Button
          color="primary"
          type="submit"
          disabled={disabled}
          className="btn btn-primary btn-lg chat-send waves-effect waves-light"
          onClick={onSubmit}
        >
          <i className="bx bx-up-arrow-alt align-middle"></i>
        </Button>
      </div>
    </div>
  );
};

export default EndButtons;
