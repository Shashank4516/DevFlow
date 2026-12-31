import React from "react";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";

import ContributionShader from "./ContributionShader";

/** Sign-in and sign-up pages: the animated grid on the left, the form card on the right. */
const AuthSplitLayout = ({ children }: { children: React.ReactNode }) => (
  <div className="auth-split" data-bs-theme="dark">
    <div className="auth-split__frame">
      <div className="auth-split__art" aria-hidden="true">
        <ContributionShader className="auth-split__shader" />
      </div>
      <main className="auth-split__main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  </div>
);

export default AuthSplitLayout;
