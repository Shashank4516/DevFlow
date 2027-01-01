import React from "react";
import { Bell } from "lucide-react";

interface NotificationBellProps {
  count: number;
}

/** The sidebar bell, with a red badge showing how many notifications are pending. */
const NotificationBell = ({ count }: NotificationBellProps) => (
  <>
    <Bell size={24} strokeWidth={1.75} className="side-menu-icon-img" aria-hidden />
    {count > 0 && (
      // Keyed by the count, so that the badge pops once each time it changes.
      <span key={count} className="notification-sidebar-badge">
        <span aria-hidden="true">{count > 9 ? "9+" : count}</span>
        <span className="visually-hidden">
          {count} new {count === 1 ? "notification" : "notifications"}
        </span>
      </span>
    )}
  </>
);

export default NotificationBell;
