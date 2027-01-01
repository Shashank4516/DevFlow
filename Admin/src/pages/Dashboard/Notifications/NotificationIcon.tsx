import React from "react";
import {
  AtSign,
  Eye,
  GitBranch,
  Hash,
  MessageCircle,
  PhoneMissed,
  CircleCheck,
  SquareKanban,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

import type { NotificationType } from "../../../contexts/NotificationsContext";

const ICONS: Record<NotificationType, LucideIcon> = {
  message: MessageCircle,
  mention: AtSign,
  task_assigned: CircleCheck,
  review_requested: Eye,
  missed_call: PhoneMissed,
  github_push: GitBranch,
  channel_added: Hash,
  project_added: SquareKanban,
  friend_request: UserPlus,
};

/** What kind of notification a row is, shown before the words that say so. */
export const NotificationIcon = ({ type }: { type: NotificationType }) => {
  const Icon = ICONS[type];
  return (
    <span className={`om-notif__type is-${type}`} aria-hidden="true">
      <Icon size={14} strokeWidth={2.25} />
    </span>
  );
};
