import React from "react";

interface NotificationBellProps {
  /** How many notifications are unread. */
  count: number;
  isActive?: boolean;
}

/** The bell in the sidebar and in the phone's tab bar, with the number of unread notifications. */
const NotificationBell = ({ count, isActive }: NotificationBellProps) => (
  <span className="om-bell">
    {/* Phosphor's bell (MIT, © 2023 Phosphor Icons), in two parts so that the clapper can swing. */}
    <svg
      className="om-bell__icon"
      width={22}
      height={22}
      viewBox="0 0 256 256"
      fill="none"
      stroke="currentColor"
      strokeWidth={16}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path className="om-bell__clapper" d="M96 192a32 32 0 0 0 64 0" />
      <path
        className={isActive ? "om-bell__body is-filled" : "om-bell__body"}
        d="M56 104a72 72 0 0 1 144 0c0 35.82 8.3 64.6 14.9 76a8 8 0 0 1-6.9 12H48a8 8 0 0 1-6.88-12C47.71 168.6 56 139.81 56 104Z"
      />
    </svg>
    {count > 0 && (
      // Keyed by the count, so that the number pops once each time it changes.
      <span key={count} className="om-bell__count" aria-hidden>
        {count > 10 ? "10+" : count}
      </span>
    )}
  </span>
);

export default NotificationBell;
