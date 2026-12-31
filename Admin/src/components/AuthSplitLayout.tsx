import React from "react";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";

import LogoShader from "./LogoShader";

/** Sign-in and sign-up pages: the logo in animated dots on the left, the form card on the right. */
const AuthSplitLayout = ({ children }: { children: React.ReactNode }) => (
  <div className="auth-split" data-bs-theme="dark">
    <div className="auth-split__frame">
      <div className="auth-split__art" aria-hidden="true">
        <LogoShader className="auth-split__shader" />
      </div>
      <main className="auth-split__main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  </div>
);

export default AuthSplitLayout;
