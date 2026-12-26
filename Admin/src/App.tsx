import React, { useEffect } from "react";

// scss
import "./assets/scss/theme.scss";

//Route
import Routes from "./routes";
import { SessionRestoreProvider } from "./contexts/SessionRestore.Context";

// Initialize Firebase (modular SDK: app + analytics)
import "./config/firebase";
import { initFirebaseBackend } from "./helpers/firebase_helper";
import { firebaseConfig } from "./config/firebase";

import fakeBackend from "./helpers/fakeBackend";
import { isDemoMode } from "./demo";
import { watchTheme } from "./helpers/theme";

// Disable axios mock backend for real data sources.
// If you still need it for other pages, gate it behind an env flag.
if (import.meta.env.VITE_USE_FAKE_BACKEND === "true") {
  fakeBackend();
}

// Init Firebase auth backend (compat layer for login/register). Demo mode skips it
// because its listener clears `authUser` when no Firebase user is signed in.
if (!isDemoMode) {
  initFirebaseBackend(firebaseConfig);
}

const App = () => {
  document.title = "DevFlow";

  // Light, dark, or the device's choice (Profile menu → Theme).
  useEffect(() => watchTheme(), []);

  return (
    <SessionRestoreProvider>
      <Routes />
    </SessionRestoreProvider>
  );
};

export default App;
