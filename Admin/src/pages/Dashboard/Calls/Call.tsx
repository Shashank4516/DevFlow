import React from "react";
import classnames from "classnames";
import { format } from "date-fns";

import { CallItem } from "../../../data/calls";

/** Missed for the person called. For the caller, the same call just wasn't answered. */
export const isMissedCall = (call: CallItem) =>
  call.wasConnected === false && call.isIncomming && !call.wasDeclined;

const describeCall = (call: CallItem) => {
  if (call.wasDeclined) {
    return {
      icon: call.isIncomming ? "bx bx-phone-incoming" : "bx bx-phone-outgoing",
      label: "Declined",
    };
  }
  if (isMissedCall(call)) return { icon: "bx bx-phone-incoming", label: "Missed" };
  if (call.wasConnected === false) return { icon: "bx bx-phone-outgoing", label: "No answer" };
  return call.isIncomming
    ? { icon: "bx bx-phone-incoming", label: "Incoming" }
    : { icon: "bx bx-phone-outgoing", label: "Outgoing" };
};

/** A video camera in the design's 1.5px line style. */
const VideoIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M12.53 20.42H6.21C3.05 20.42 2 18.32 2 16.21V7.79C2 4.63 3.05 3.58 6.21 3.58h6.32c3.16 0 4.21 1.05 4.21 4.21v8.42c0 3.16-1.06 4.21-4.21 4.21Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="m19.52 17.1-2.78-1.95V8.85l2.78-1.95c1.36-.95 2.48-.37 2.48 1.3v7.61c0 1.67-1.12 2.25-2.48 1.29Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M11.5 11a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

interface CallProps {
  call: CallItem;
  onOpenChat: (call: CallItem) => void;
  onCall: (call: CallItem) => void;
}

const Call = ({ call, onOpenChat, onCall }: CallProps) => {
  const fullName = `${call.firstName} ${call.lastName}`.trim();
  const initials = `${call.firstName.charAt(0)}${call.lastName.charAt(0)}`.toUpperCase();
  const missed = isMissedCall(call);
  const { icon, label } = describeCall(call);
  const hasDuration = call.callDuration && call.callDuration !== "—";

  return (
    <li className={classnames("om-call", { "is-missed": missed })}>
      <button
        type="button"
        className="om-call__main"
        title={`Open chat with ${fullName}`}
        disabled={!call.peerUserId}
        onClick={() => onOpenChat(call)}
      >
        {call.profileImage ? (
          <img src={call.profileImage} alt="" className="om-call__avatar" />
        ) : (
          <span className="om-call__avatar om-call__avatar--initials">{initials}</span>
        )}
        <span className="om-call__body">
          <span className="om-call__name">{fullName}</span>
          <span className="om-call__detail">
            <i className={icon} aria-hidden />
            {label}
            {hasDuration && <span className="om-call__duration"> · {call.callDuration}</span>}
          </span>
        </span>
        <time className="om-call__time">{format(new Date(call.callDate), "hh:mm a")}</time>
      </button>
      <button
        type="button"
        className="om-call__action"
        aria-label={`Video call ${fullName}`}
        title={`Video call ${fullName}`}
        disabled={!call.peerUserId}
        onClick={() => onCall(call)}
      >
        <VideoIcon />
      </button>
    </li>
  );
};

export default Call;
