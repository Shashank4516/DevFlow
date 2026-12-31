import React, { useEffect, useRef } from "react";

/**
 * The DevFlow logo drawn as a grid of light dots by a WebGL fragment shader, with a band of
 * light sweeping slowly across it. The canvas is see-through: it darkens whatever is behind
 * the logo, fading out around it, so the dots stay readable on a busy background.
 * Draws one still frame for people who prefer reduced motion, and nothing where WebGL is
 * unavailable.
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

  float light = front * (0.68 + 0.32 * sweep);
  light += back * (0.1 + 0.12 * sweep) + backEdge * (0.5 + 0.25 * sweep);
  light = clamp(light, 0.0, 1.0);

  // Brighter dots are also bigger.
  float radius = mix(0.7, 3.6, light);
  float dot = 1.0 - smoothstep(radius - 0.6, radius + 0.6, length(frag - centre));
  dot *= max(front, back);

  // The dark backing, solid under the logo and gone a little way out.
  vec2 here = (frag - (size - logoWidth * vec2(1.0, 0.892)) * 0.5) / logoWidth * 492.0;
  float outside = max(min(frontSail(here), backSail(here)), 0.0);
  float veil = 0.98 * (1.0 - smoothstep(20.0, 150.0, outside));

  // Premultiplied alpha.
  gl_FragColor = vec4(BG * veil + dot * mix(0.15, 0.93, light), max(veil, dot));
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
    const gl = canvas.getContext("webgl", { antialias: false, alpha: true });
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
