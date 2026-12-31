import React from "react";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";

import FaultyTerminal from "./FaultyTerminal";
import LogoShader from "./LogoShader";

/** Sign-in and sign-up pages: the logo in dots over an animated terminal on the left, the form card on the right. */
const AuthSplitLayout = ({ children }: { children: React.ReactNode }) => (
  <div className="auth-split" data-bs-theme="dark">
    <div className="auth-split__frame">
      <div className="auth-split__art" aria-hidden="true">
        <FaultyTerminal
          className="auth-split__shader"
          tint="#ffffff"
          glyphs="blocks"
          scale={1.5}
          digitSize={1.2}
          timeScale={0.5}
          brightness={0.35}
          glow={0.5}
          persistence={0.5}
          mouseStrength={0.5}
          mouseGlow={0.6}
          curvature={0}
          vignette={0.25}
          clickEffect="glitch"
          scramble={0.5}
          scanlineIntensity={0.5}
          glitchAmount={1}
          flickerAmount={0}
          noiseAmp={1}
          chromaticAberration={0}
          mouseReact
          pageLoadAnimation
        />
        <LogoShader className="auth-split__shader" />
      </div>
      <main className="auth-split__main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  </div>
);

export default AuthSplitLayout;
