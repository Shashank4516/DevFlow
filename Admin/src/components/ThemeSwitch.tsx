import React from "react";
import classnames from "classnames";

import { ThemePref, setThemePref, useThemePref } from "../helpers/theme";

const OPTIONS: { value: ThemePref; label: string; icon: string }[] = [
  { value: "system", label: "System", icon: "bx bx-desktop" },
  { value: "light", label: "Light", icon: "bx bx-sun" },
  { value: "dark", label: "Dark", icon: "bx bx-moon" },
];

/** "Theme" row for the account menu: three small icon buttons, the current one raised. */
const ThemeSwitch = () => {
  const pref = useThemePref();
  return (
    <div className="om-theme">
      <span className="om-theme__label">
        <i className="bx bx-palette" aria-hidden="true" />
        Theme
      </span>
      <div className="om-theme__switch" role="radiogroup" aria-label="Theme">
        {OPTIONS.map(option => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={pref === option.value}
            aria-label={option.label}
            title={option.label}
            className={classnames("om-theme__option", { "is-active": pref === option.value })}
            onClick={e => {
              // Keep the menu open, so the change can be seen and undone.
              e.stopPropagation();
              setThemePref(option.value);
            }}
          >
            <i className={option.icon} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
};

export default ThemeSwitch;
