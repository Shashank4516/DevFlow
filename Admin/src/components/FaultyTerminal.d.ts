import type { HTMLAttributes } from "react";

/** Animated terminal glyphs that react to the pointer (WebGL 2). Transparent where nothing is lit. */
export interface FaultyTerminalProps extends HTMLAttributes<HTMLDivElement> {
  scale?: number;
  gridMul?: [number, number];
  digitSize?: number;
  timeScale?: number;
  pause?: boolean;
  scanlineIntensity?: number;
  glitchAmount?: number;
  flickerAmount?: number;
  noiseAmp?: number;
  chromaticAberration?: number;
  dither?: number | boolean;
  curvature?: number;
  /** Hex colour of the glyphs. */
  tint?: string;
  mouseReact?: boolean;
  mouseStrength?: number;
  pageLoadAnimation?: boolean;
  brightness?: number;
  glyphs?: "blocks" | "dots" | "characters";
  glow?: number;
  persistence?: number;
  scramble?: number;
  mouseGlow?: number;
  vignette?: number;
  clickEffect?: "none" | "glitch" | "degauss";
  /** Fixes the starting pattern; random when left out. */
  variation?: number;
  lightMode?: boolean;
  dpr?: number;
}

export default function FaultyTerminal(props: FaultyTerminalProps): JSX.Element;
