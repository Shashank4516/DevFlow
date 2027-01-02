import React from "react";
import classnames from "classnames";
import { format } from "date-fns";
import { PhoneIncoming, PhoneMissed, PhoneOff, PhoneOutgoing, Video } from "lucide-react";

import StatusBot from "../../../components/StatusBot";
import { CallItem } from "../../../data/calls";

/** Missed for the person called. For the caller, the same call just wasn't answered. */
export const isMissedCall = (call: CallItem) =>
  call.wasConnected === false && call.isIncomming && !call.wasDeclined;

/** What happened, in a word, with its icon. */
export const describeCall = (call: CallItem) => {
  if (call.wasDeclined) return { Icon: PhoneOff, label: "Declined" };
  if (isMissedCall(call)) return { Icon: PhoneMissed, label: "Missed" };
  if (call.wasConnected === false) return { Icon: PhoneOutgoing, label: "No answer" };
  return call.isIncomming
    ? { Icon: PhoneIncoming, label: "Incoming" }
    : { Icon: PhoneOutgoing, label: "Outgoing" };
};

export const nameOf = (person: { firstName?: string; lastName?: string }) =>
  `${person.firstName || ""} ${person.lastName || ""}`.trim();

const initialsOf = (person: { firstName?: string; lastName?: string }) =>
  `${person.firstName?.charAt(0) || ""}${person.lastName?.charAt(0) || ""}`.toUpperCase();

interface RowProps {
  person: { firstName: string; lastName: string; profileImage?: string };
  /** Their status, when they are a friend. */
  status?: string;
  time?: string;
  isMissed?: boolean;
  canCall: boolean;
  onOpenChat: () => void;
  onCall: () => void;
  children: React.ReactNode;
}

/** A person with a call button. Laid out like a row in Chats, so the two lists read the same. */
export const CallRow = ({ person, status, time, isMissed, canCall, onOpenChat, onCall, children }: RowProps) => {
  const name = nameOf(person);
  return (
    <li className={classnames("om-chatrow om-callrow", { "is-missed": isMissed })}>
      <button
        type="button"
        className="om-chatrow__main"
        title={`Open chat with ${name}`}
        disabled={!canCall}
        onClick={onOpenChat}
      >
        <span className="om-chatrow__avatar">
          {person.profileImage ? <img src={person.profileImage} alt="" referrerPolicy="no-referrer" /> : initialsOf(person)}
          {status && <StatusBot status={status} />}
        </span>
        <span className="om-chatrow__text">
          <span className="om-chatrow__line">
            <span className="om-chatrow__name">{name}</span>
            {time && (
              <time className="om-chatrow__time" dateTime={time}>
                {format(new Date(time), "h:mm a")}
              </time>
            )}
          </span>
          <span className="om-chatrow__line om-callrow__detail">{children}</span>
        </span>
      </button>
      <button
        type="button"
        className="om-head-btn om-callrow__call"
        aria-label={`Video call ${name}`}
        title={`Video call ${name}`}
        disabled={!canCall}
        onClick={onCall}
      >
        <Video size={20} strokeWidth={1.75} aria-hidden />
      </button>
    </li>
  );
};

interface CallProps {
  /** One call, or several in a row that went the same way. Newest first. */
  calls: CallItem[];
  status?: string;
  onOpenChat: (call: CallItem) => void;
  onCall: (call: CallItem) => void;
}

const Call = ({ calls, status, onOpenChat, onCall }: CallProps) => {
  const [call] = calls;
  const { Icon, label } = describeCall(call);
  const hasDuration = call.callDuration && call.callDuration !== "—";

  return (
    <CallRow
      person={call}
      status={status}
      time={call.callDate}
      isMissed={isMissedCall(call)}
      canCall={!!call.peerUserId}
      onOpenChat={() => onOpenChat(call)}
      onCall={() => onCall(call)}
    >
      <Icon size={13} aria-hidden />
      {label}
      {calls.length > 1 ? (
        <span>{calls.length} calls</span>
      ) : (
        hasDuration && <span className="om-callrow__duration">{call.callDuration}</span>
      )}
    </CallRow>
  );
};

export default Call;
