import { differenceInMinutes, formatDistanceToNowStrict } from "date-fns";

/** "now", "5m", "3h", "2d", "4mo" */
export const shortTime = (time: string) => {
  if (differenceInMinutes(new Date(), new Date(time)) < 1) return "now";
  const text = formatDistanceToNowStrict(new Date(time));
  const [amount, unit] = text.split(" ");
  return `${amount}${unit.startsWith("mo") ? "mo" : unit.charAt(0)}`;
};
