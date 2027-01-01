import React from "react";

import type { NotificationType } from "../../../contexts/NotificationsContext";

/** Line icons on a 16px grid, kept simple because they show at 12px. */
const SHAPES: Record<NotificationType, React.ReactNode> = {
  message: (
    <path d="M13.75 7.5c0 2.8-2.5 5-5.75 5-.8 0-1.6-.15-2.3-.4L2.5 13.25l.95-2.65C2.65 9.75 2.25 8.65 2.25 7.5c0-2.8 2.5-5 5.75-5s5.75 2.2 5.75 5z" />
  ),
  mention: (
    <>
      <circle cx="8" cy="8" r="2.5" />
      <path d="M10.5 5.5v3.25c0 1 .7 1.75 1.6 1.75 1 0 1.65-.95 1.65-2.5A5.75 5.75 0 1 0 11.25 12.75" />
    </>
  ),
  task_assigned: (
    <>
      <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="3" />
      <path d="M5.25 8.25l1.9 1.9 3.6-4" />
    </>
  ),
  review_requested: (
    <>
      <path d="M1.5 8S3.75 3.5 8 3.5 14.5 8 14.5 8 12.25 12.5 8 12.5 1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="1.75" />
    </>
  ),
  missed_call: (
    <>
      <path
        d="M14.65 11.3v2a1.33 1.33 0 0 1-1.45 1.33 13.2 13.2 0 0 1-5.75-2.05 13 13 0 0 1-4-4A13.2 13.2 0 0 1 1.4 2.8 1.33 1.33 0 0 1 2.75 1.35h2a1.33 1.33 0 0 1 1.33 1.15c.1.63.25 1.26.47 1.87a1.33 1.33 0 0 1-.3 1.4l-.85.85a10.67 10.67 0 0 0 4 4l.85-.85a1.33 1.33 0 0 1 1.4-.3c.6.22 1.24.38 1.87.47a1.33 1.33 0 0 1 1.13 1.36z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M10.25 2l3.75 3.75M14 2l-3.75 3.75" />
    </>
  ),
  github_push: (
    <>
      <circle cx="8" cy="8" r="2.75" />
      <path d="M1.25 8h4M10.75 8h4" />
    </>
  ),
  channel_added: <path d="M6.5 2.25l-1.5 11.5M11 2.25L9.5 13.75M2.5 5.75h11.25M2.25 10.25H13.5" />,
  project_added: (
    <>
      <rect x="2.25" y="2.25" width="4.5" height="11.5" rx="1.25" />
      <rect x="9.75" y="2.25" width="4" height="7" rx="1.25" />
    </>
  ),
  friend_request: (
    <>
      <circle cx="6.25" cy="5" r="2.75" />
      <path d="M1.25 13.5c.3-2.6 2.2-4 5-4s4.7 1.4 5 4M13 4.75v4M11 6.75h4" />
    </>
  ),
};

/** What kind of notification a row is, as a small badge on the person's photo. */
export const NotificationIcon = ({ type }: { type: NotificationType }) => (
  <span className={`om-notif__type is-${type}`} aria-hidden="true">
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SHAPES[type]}
    </svg>
  </span>
);
