import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PhoneOff, Video, Volume2, VolumeX } from "lucide-react";

import { STATUS_TYPES } from "../constants";
import { playCallSound, startRingtone } from "../helpers/callSounds";
import { useRedux } from "../hooks";
import GroupBot from "./GroupBot";

/** An unanswered call stops ringing after this long. */
const RINGS_FOR_MS = 60_000;

interface IncomingCallProps {
  /** The person, or the group, that the call comes from. */
  name: string;
  detail: string;
  photo?: string;
  /** Set for a group call: shows the group's bot in place of a photo. */
  groupId?: string | number;
  onAccept: () => void;
  onDecline: () => void;
  /** Nobody answered in time. */
  onTimeout: () => void;
}

/** Someone is calling: a card over the page that rings until it is answered. */
const IncomingCall = ({ name, detail, photo, groupId, onAccept, onDecline, onTimeout }: IncomingCallProps) => {
  const { useAppSelector } = useRedux();
  const isDoNotDisturb = useAppSelector(
    (state: any) => state.Settings?.settings?.status === STATUS_TYPES.DO_NOT_DISTURB,
  );
  const [isMuted, setIsMuted] = useState(isDoNotDisturb);
  const [isPhotoBroken, setIsPhotoBroken] = useState(false);

  useEffect(() => (isMuted ? undefined : startRingtone()), [isMuted]);

  const timeoutRef = useRef(onTimeout);
  timeoutRef.current = onTimeout;
  useEffect(() => {
    const timer = window.setTimeout(() => timeoutRef.current(), RINGS_FOR_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const accept = () => {
    if (!isMuted) playCallSound("accepted");
    onAccept();
  };
  const decline = () => {
    if (!isMuted) playCallSound("declined");
    onDecline();
  };

  return createPortal(
    <section className="om-ring" role="alertdialog" aria-labelledby="om-ring-name" aria-describedby="om-ring-detail">
      <button
        type="button"
        className="om-ring__mute"
        aria-pressed={isMuted}
        aria-label="Mute ringtone"
        title={isMuted ? "Turn sound on" : "Mute ringtone"}
        onClick={() => setIsMuted(!isMuted)}
      >
        {isMuted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
      </button>
      <div className="om-ring__stage">
        <span className="om-ring__wave" aria-hidden />
        <span className="om-ring__wave" aria-hidden />
        {groupId != null ? (
          <span className="om-ring__bot">
            <GroupBot id={groupId} isBusy />
          </span>
        ) : photo && !isPhotoBroken ? (
          <img
            className="om-ring__photo"
            src={photo}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setIsPhotoBroken(true)}
          />
        ) : (
          <span className="om-ring__photo">{name.charAt(0).toUpperCase()}</span>
        )}
      </div>
      <h2 id="om-ring-name">{name}</h2>
      <p id="om-ring-detail">{detail}</p>
      <div className="om-ring__actions">
        <button type="button" className="is-decline" onClick={decline}>
          <PhoneOff size={17} aria-hidden /> Decline
        </button>
        <button type="button" className="is-accept" onClick={accept}>
          <Video size={18} aria-hidden /> Accept
        </button>
      </div>
    </section>,
    document.body,
  );
};

export default IncomingCall;
