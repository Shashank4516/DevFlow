import React from "react";
import {
  AtSign,
  Eye,
  GitBranch,
  Hash,
  MessageCircle,
  PhoneMissed,
  SquareCheck,
  SquareKanban,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

import type { NotificationType } from "../../../contexts/NotificationsContext";

const ICONS: Record<NotificationType, LucideIcon> = {
  message: MessageCircle,
  mention: AtSign,
  task_assigned: SquareCheck,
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
  return <Icon className={`om-notif__type is-${type}`} size={15} strokeWidth={1.75} aria-hidden="true" />;
};
