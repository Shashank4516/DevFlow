import React from "react";
import classNames from "classnames";
import { Collapse } from "reactstrap";

import { SETTINGS_COLLAPSES } from "../../../constants";
import { SettingsTypes } from "../../../data/settings";

import PersonalInfo from "../Settings/PersonalInfo";
import ThemeSettings from "../Settings/ThemeSettings";
import Privacy from "../Settings/Privacy";
import Security from "../Settings/Security";
import Sounds from "../Settings/Sounds";
import Help from "../Settings/Help";

interface ProfileSettingsProps {
  settings: SettingsTypes;
  onChangeData: (field: string, value: any) => void;
  open: SETTINGS_COLLAPSES | null;
  onToggle: (section: SETTINGS_COLLAPSES | null) => void;
}

const ProfileSettings = ({ settings, onChangeData, open, onToggle }: ProfileSettingsProps) => {
  const sections = [
    {
      id: SETTINGS_COLLAPSES.PROFILE,
      label: "Personal Info",
      icon: "bx bxs-user",
      tint: "blue",
      body: <PersonalInfo basicDetails={settings.basicDetails} onChangeData={onChangeData} />,
    },
    {
      id: SETTINGS_COLLAPSES.THEME,
      label: "Themes",
      icon: "bx bxs-palette",
      tint: "purple",
      body: <ThemeSettings theme={settings.theme} onChangeData={onChangeData} />,
    },
    {
      id: SETTINGS_COLLAPSES.PRIVACY,
      label: "Privacy",
      icon: "bx bxs-lock-alt",
      tint: "teal",
      body: <Privacy privacy={settings.privacy} onChangeSettings={onChangeData} />,
    },
    {
      id: SETTINGS_COLLAPSES.SECURITY,
      label: "Security",
      icon: "bx bxs-check-shield",
      tint: "green",
      body: <Security security={settings.security} onChangeSettings={onChangeData} />,
    },
    {
      id: SETTINGS_COLLAPSES.SOUNDS,
      label: "Sounds",
      icon: "bx bxs-volume-full",
      tint: "pink",
      body: <Sounds />,
    },
    {
      id: SETTINGS_COLLAPSES.HELP,
      label: "Help",
      icon: "bx bxs-help-circle",
      tint: "orange",
      body: <Help />,
    },
  ];

  return (
    <section className="my-profile__section" id="my-profile-settings">
      <h6>Settings</h6>
      <div className="my-profile__group">
        {sections.map(section => {
          const isOpen = open === section.id;
          return (
            <div
              key={section.id}
              id={`my-profile-${section.id}`}
              className={classNames("my-profile__setting", { "is-open": isOpen })}
            >
              <button
                type="button"
                className="my-profile__row"
                aria-expanded={isOpen}
                onClick={() => onToggle(isOpen ? null : section.id)}
              >
                <span className={`my-profile__row-icon my-profile__row-icon--${section.tint}`}>
                  <i className={section.icon} />
                </span>
                <span className="my-profile__row-text">
                  <span>{section.label}</span>
                </span>
                <i className="bx bx-chevron-down my-profile__row-end my-profile__chevron" />
              </button>
              <Collapse isOpen={isOpen}>
                <div className="my-profile__setting-body">{section.body}</div>
              </Collapse>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default ProfileSettings;
