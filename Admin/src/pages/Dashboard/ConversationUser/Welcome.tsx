import React from "react";

import { OPEN_PEOPLE_SEARCH } from "../../../layouts/Default/TopBar";
import logo from "../../../assets/login-icons/Devflow-Logo.png";

/**
 * Shown only when there is no chat to open, e.g. a new account with no conversations.
 * Otherwise the last chat (or the newest one) opens by itself. It fades in after a
 * moment, so it doesn't flash while that chat loads.
 */
const Welcome = () => (
  <div className="chat-welcome-section om-empty-chat">
    <div className="om-empty-chat__inner">
      <img src={logo} alt="" width={48} height={48} />
      <h2 className="om-empty-chat__title">No conversation open</h2>
      <p className="om-empty-chat__text">
        Pick a chat from your inbox, or find someone to start a new one.
      </p>
      <button
        type="button"
        className="om-empty-chat__btn"
        onClick={() => window.dispatchEvent(new Event(OPEN_PEOPLE_SEARCH))}
      >
        Find people
      </button>
    </div>
  </div>
);

export default Welcome;
