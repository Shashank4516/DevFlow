import React, { useEffect, useRef } from "react";

/**
 * An animated contribution grid, in the style of GitHub's, drawn by a WebGL fragment shader:
 * rounded squares in DevFlow blues, slowly changing like weeks of activity.
 * Draws one still frame for people who prefer reduced motion, and falls back to the
 * plain background colour where WebGL is unavailable.
 */

const VERTEX_SHADER = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_cell;

// Dark navy page and empty day, then four blues rising to the DevFlow logo blue.
const vec3 BG = vec3(0.039, 0.059, 0.102);       // #0a0f1a
const vec3 LEVEL0 = vec3(0.078, 0.106, 0.165);   // #141b2a
const vec3 LEVEL1 = vec3(0.047, 0.176, 0.361);   // #0c2d5c
const vec3 LEVEL2 = vec3(0.071, 0.290, 0.588);   // #124a96
const vec3 LEVEL3 = vec3(0.114, 0.408, 0.824);   // #1d68d2
const vec3 LEVEL4 = vec3(0.165, 0.522, 1.000);   // #2a85ff, the logo

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

vec3 paletteAt(float index) {
  if (index < 0.5) return LEVEL0;
  if (index < 1.5) return LEVEL1;
  if (index < 2.5) return LEVEL2;
  if (index < 3.5) return LEVEL3;
  return LEVEL4;
}

// A level between 0 and 4, faded softly from one blue to the next.
vec3 levelColour(float level) {
  float lower = floor(level);
  float blend = smoothstep(0.3, 0.7, fract(level));
  return mix(paletteAt(lower), paletteAt(lower + 1.0), blend);
}

void main() {
  vec2 frag = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y);
  vec2 cell = floor(frag / u_cell);
  vec2 local = fract(frag / u_cell) - 0.5;
  float t = u_time;

  // The everyday pattern: clusters of busy weeks, crossfading slowly to a new pattern.
  float clusters = noise(cell * vec2(0.13, 0.19) + vec2(t * 0.025, 0.0));
  float epoch = t / 9.0 + hash(cell) * 0.6;
  float days = mix(
    hash(cell + floor(epoch) * 13.1),
    hash(cell + (floor(epoch) + 1.0) * 13.1),
    smoothstep(0.0, 1.0, fract(epoch))
  );
  float everyday = max(0.0, clusters * 0.55 + days * 0.6 - 0.42) / 0.73;
  everyday = pow(everyday, 1.4) * 3.2;
  // Weekends (the first and last row of each week) are quieter.
  float weekday = mod(cell.y, 7.0);
  if (weekday < 0.5 || weekday > 5.5) everyday *= 0.55;

  float level = clamp(everyday, 0.0, 3.999);
  vec3 colour = levelColour(level);

  // Rounded square.
  float radius = 0.16;
  float half_size = 0.36;
  vec2 d = abs(local) - vec2(half_size - radius);
  float sdf = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - radius;
  float pixel = 1.0 / u_cell;
  float square = 1.0 - smoothstep(-pixel, pixel, sdf);

  vec3 result = mix(BG, colour, square);

  // Fades into the background towards the edges.
  vec2 uv = frag / u_resolution;
  float edge = smoothstep(0.0, 0.14, uv.x) * smoothstep(0.0, 0.14, 1.0 - uv.x)
             * smoothstep(0.0, 0.12, uv.y) * smoothstep(0.0, 0.12, 1.0 - uv.y);
  result = mix(BG, result, 0.3 + 0.7 * edge);

  gl_FragColor = vec4(result, 1.0);
}
`;

const CELL_CSS_PX = 18;

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("ContributionShader:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

interface ContributionShaderProps {
  className?: string;
}

const ContributionShader = ({ className }: ContributionShaderProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
    if (!gl) return undefined;

    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vertex || !fragment) return undefined;
    const program = gl.createProgram();
    if (!program) return undefined;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("ContributionShader:", gl.getProgramInfoLog(program));
      return undefined;
    }
    gl.useProgram(program);

    // One triangle that covers the whole canvas.
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const resolutionLocation = gl.getUniformLocation(program, "u_resolution");
    const timeLocation = gl.getUniformLocation(program, "u_time");
    const cellLocation = gl.getUniformLocation(program, "u_cell");

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const startTime = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      gl.uniform1f(timeLocation, (now - startTime) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.uniform2f(resolutionLocation, width, height);
      gl.uniform1f(cellLocation, CELL_CSS_PX * dpr);
      if (reduceMotion) draw(performance.now());
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    if (reduceMotion) {
      draw(performance.now());
    } else {
      const loop = (now: number) => {
        draw(now);
        frame = requestAnimationFrame(loop);
      };
      frame = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
};

export default ContributionShader;
