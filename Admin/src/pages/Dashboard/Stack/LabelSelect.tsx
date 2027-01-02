import React from "react";
import { Tag } from "lucide-react";

import { showErrorNotification } from "../../../helpers/notifications";
import { PillSelect } from "./PillSelect";

const COMMON_LABELS = ["Feature", "Bug", "Frontend", "Backend", "UI/UX", "Performance", "Testing", "Docs"];
/** The API's limits. */
const MAX_LABELS = 10;
const MAX_LENGTH = 30;

interface LabelSelectProps {
  value: string[];
  onChange: (value: string[]) => void;
  /** Labels already used on this board. */
  used: string[];
}

/** Pick labels from the list, or type a new one. */
export const LabelSelect = ({ value, onChange, used }: LabelSelectProps) => {
  // The same word in another case is one label; the task's own spelling wins.
  const byName = new Map<string, string>();
  [...value, ...used, ...COMMON_LABELS].forEach(label => {
    if (!byName.has(label.toLowerCase())) byName.set(label.toLowerCase(), label);
  });
  const labels = Array.from(byName.values()).sort((a, b) => a.localeCompare(b));

  const toggle = (label: string) => {
    if (value.includes(label)) {
      onChange(value.filter(l => l !== label));
    } else if (value.length >= MAX_LABELS) {
      showErrorNotification(`A task can have up to ${MAX_LABELS} labels.`);
    } else {
      onChange([...value, label]);
    }
  };

  return (
    <PillSelect<string>
      label="Labels"
      searchPlaceholder="Find or create a label…"
      createMaxLength={MAX_LENGTH}
      options={labels.map(label => ({ value: label, label }))}
      values={value}
      onChange={toggle}
      trigger={
        <>
          <Tag size={14} aria-hidden />
          <span className="tm-modal__select-text">{value.length ? value.join(", ") : "Labels"}</span>
        </>
      }
    />
  );
};
