import React from "react";
import classnames from "classnames";

import GroupBot, { type BotMood } from "./GroupBot";
import { STATUS_TYPES } from "../constants";

const LOOKS: Record<string, { mood: BotMood; label: string }> = {
  [STATUS_TYPES.ACTIVE]: { mood: "active", label: "Active" },
  [STATUS_TYPES.AWAY]: { mood: "away", label: "Away" },
  [STATUS_TYPES.DO_NOT_DISTURB]: { mood: "busy", label: "Do not disturb" },
};

/** How a person's status looks. Someone we know nothing about counts as offline, so asleep. */
export const statusLook = (status?: string) => LOOKS[status || ""] || { mood: "away", label: "Offline" };

interface StatusBotProps {
  status?: string;
  /** The status is already written next to it, so screen readers can skip the bot. */
  isDecorative?: boolean;
  className?: string;
}

/** A person's status as a small bot: awake, asleep or not to be disturbed. */
const StatusBot = ({ status, isDecorative, className }: StatusBotProps) => {
  const { mood, label } = statusLook(status);
  return (
    <span
      className={classnames("om-status-bot", className)}
      {...(isDecorative ? { "aria-hidden": true } : { role: "img", "aria-label": label, title: label })}
    >
      <GroupBot mood={mood} />
    </span>
  );
};

export default StatusBot;
