import React from "react";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";

import TwinkleGrid from "./TwinkleGrid";

/** Sign-in and sign-up pages: the twinkling grid on the left, the form card on the right. */
const AuthSplitLayout = ({ children }: { children: React.ReactNode }) => (
  <div className="auth-split" data-bs-theme="dark">
    <div className="auth-split__frame">
      <div className="auth-split__art" aria-hidden="true">
        <TwinkleGrid
          className="auth-split__shader"
          color="#6b6b73"
          highlight="#ffffff"
          denseEdge="left"
          reach={1}
        />
      </div>
      <main className="auth-split__main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  </div>
);

export default AuthSplitLayout;
