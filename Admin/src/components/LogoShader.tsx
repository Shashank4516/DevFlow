import React, { useEffect, useRef } from "react";

/**
 * The DevFlow logo drawn as a grid of light dots by a WebGL fragment shader. A band of light
 * sweeps slowly across it, and faint waves drift through the dots around it.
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
uniform float u_dpr;

const vec3 BG = vec3(0.031, 0.035, 0.039);  // #08090a, the page colour
const float CELL = 9.0;                     // dot spacing, in CSS pixels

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

float layeredNoise(vec2 p) {
  float sum = 0.0;
  float amount = 0.5;
  for (int i = 0; i < 3; i++) {
    sum += amount * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    amount *= 0.5;
  }
  return sum;
}

// Distance to the two parts of the logo, in the units of Logo.tsx (492 wide); negative inside.
float frontSail(vec2 q) {
  return max(max(-q.x, -q.y), (q.x + q.y - 405.0) * 0.7071);
}
float backSail(vec2 q) {
  return max(
    max(max(110.0 - q.x, 57.0 - q.y), (q.x + q.y - 578.0) * 0.7071),
    (445.0 - q.x - q.y) * 0.7071
  );
}

void main() {
  vec2 size = u_resolution / u_dpr;
  vec2 frag = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y) / u_dpr;
  vec2 centre = (floor(frag / CELL) + 0.5) * CELL;
  float t = u_time;

  // Everything below is worked out once per dot, at its centre.
  float logoWidth = min(size.x, size.y) * 0.6;
  vec2 q = (centre - (size - logoWidth * vec2(1.0, 0.892)) * 0.5) / logoWidth * 492.0;
  float front = 1.0 - smoothstep(-6.0, 6.0, frontSail(q));
  float back = 1.0 - smoothstep(-6.0, 6.0, backSail(q));
  float backEdge = back * smoothstep(-26.0, -14.0, backSail(q));

  // Light travelling along the logo's own diagonal.
  float diagonal = (q.x + q.y) / 492.0;
  float sweep = pow(0.5 + 0.5 * sin(diagonal * 3.2 - t * 0.6), 2.0);

  // Drifting waves around the logo, fading out next to it so it stays crisp.
  vec2 p = centre / 330.0;
  float field = layeredNoise(p + layeredNoise(p * 1.2 + t * 0.04) * 1.4 + vec2(t * 0.03, -t * 0.02));
  float crest = pow(0.5 + 0.5 * sin(field * 17.0 - t * 0.45), 3.0);
  float clear = smoothstep(0.0, 150.0, min(frontSail(q), backSail(q)));
  float waves = 0.05 + crest * 0.36 * clear;

  float light = waves * (1.0 - front) * (1.0 - back);
  light += front * (0.5 + 0.5 * sweep);
  light += back * (0.1 + 0.12 * sweep) + backEdge * (0.4 + 0.25 * sweep);
  light = clamp(light, 0.0, 1.0);

  // Brighter dots are also bigger.
  float radius = mix(0.7, 3.6, light);
  float dot = 1.0 - smoothstep(radius - 0.6, radius + 0.6, length(frag - centre));
  gl_FragColor = vec4(BG + dot * mix(0.15, 0.93, light), 1.0);
}
`;

// Seconds in, where the light is on the front sail: the first frame is the only one with reduced motion.
const START_AT = 10.3;

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("LogoShader:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

interface LogoShaderProps {
  className?: string;
}

const LogoShader = ({ className }: LogoShaderProps) => {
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
      console.warn("LogoShader:", gl.getProgramInfoLog(program));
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
    const dprLocation = gl.getUniformLocation(program, "u_dpr");

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const startTime = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      gl.uniform1f(timeLocation, START_AT + (now - startTime) / 1000);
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
      gl.uniform1f(dprLocation, dpr);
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

export default LogoShader;
