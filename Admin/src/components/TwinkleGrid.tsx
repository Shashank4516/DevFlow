import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

export interface TwinkleGridProps {
  /** Resting color. Any CSS color, including var(--token). */
  color?: string;
  /** Color of squares at the peak of a twinkle. */
  highlight?: string;
  /** Edge where the grid is densest. */
  denseEdge?: "right" | "left" | "top" | "bottom";
  /** Distance between squares, in CSS pixels. */
  cell?: number;
  /** Square size as a fraction of the cell, 0-1. */
  fill?: number;
  /** How far the grid reaches from the dense edge, 0-1. */
  reach?: number;
  /** Higher values thin the grid out faster. */
  thinning?: number;
  /** Animation speed. 0 freezes it. */
  speed?: number;
  /** Width of the drifting light clusters, in cells. */
  clusterSize?: number;
  /** Opacity of a square at its dimmest, 0-1. */
  floor?: number;
  /** Brighten squares near the pointer. */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

const VERT = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 u_res;
uniform vec2 u_pointer;
uniform float u_glow, u_time, u_pitch, u_size, u_reach, u_thin, u_cluster, u_floor;
uniform int u_edge;
uniform vec3 u_color, u_high;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// x = distance from the dense edge, y = position along it
vec2 orient(vec2 p) {
  if (u_edge == 0) return vec2(u_res.x - p.x, p.y);
  if (u_edge == 1) return p;
  if (u_edge == 2) return vec2(u_res.y - p.y, p.x);
  return vec2(p.y, p.x);
}

void main() {
  vec2 p = orient(gl_FragCoord.xy);
  float len = u_edge < 2 ? u_res.x : u_res.y;
  vec2 id = floor(p / u_pitch);
  vec2 local = p - id * u_pitch;

  // Whole-pixel squares, so edges stay crisp without antialiasing
  float inset = floor((u_pitch - u_size) * 0.5);
  vec2 inside = step(vec2(inset), local) * step(local, vec2(inset + u_size));

  // Each cell has a fixed threshold; density falls away from the edge
  float d = (id.x + 0.5) * u_pitch / (len * max(u_reach, 0.001));
  float density = pow(clamp(1.0 - d, 0.0, 1.0), u_thin) * 1.2;
  float on = step(hash(id + 11.0), density) * step(d, 1.0);

  // Neighbours share a slow noise field, plus a small offset of their own
  vec2 q = id / u_cluster;
  float field = noise(q + vec2(u_time * 0.10, u_time * 0.04))
              + 0.5 * noise(q * 2.1 - vec2(u_time * 0.07, 0.0) + 40.0);
  float own = hash(id + 57.0);
  float wave = 0.5 + 0.5 * sin(6.2832 * (field * 1.7 + own * 0.22) + u_time);
  float light = pow(wave, 3.2) * mix(0.6, 1.0, hash(id + 91.0));

  float near = length((id + 0.5) * u_pitch - orient(u_pointer)) / (u_pitch * 9.0);
  light = clamp(light + u_glow * 0.65 * exp(-near * near), 0.0, 1.0);

  float base = u_floor + 0.24 * hash(id + 23.0);
  float alpha = mix(base, 1.0, light) * on * inside.x * inside.y;
  vec3 rgb = mix(u_color, u_high, smoothstep(0.15, 0.85, light));
  gl_FragColor = vec4(rgb * alpha, alpha);
}`;

const EDGES = { right: 0, left: 1, top: 2, bottom: 3 } as const;
const UNIFORMS = [
  "res", "pointer", "glow", "time", "pitch", "size", "reach",
  "thin", "cluster", "floor", "edge", "color", "high",
] as const;
type Uniform = (typeof UNIFORMS)[number];
type RGB = [number, number, number];

function buildProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, FRAG],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (!gl.isContextLost()) console.error("TwinkleGrid:", gl.getProgramInfoLog(program));
    return null;
  }
  return program;
}

/** Lets the browser resolve any CSS color, custom properties included. */
function resolveColor(host: HTMLElement, value: string): RGB {
  const probe = document.createElement("span");
  probe.style.cssText = "display:none";
  probe.style.color = value;
  host.appendChild(probe);
  const computed = getComputedStyle(probe).color;
  probe.remove();
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
  if (!ctx) return [1, 1, 1];
  ctx.fillStyle = computed;
  ctx.fillRect(0, 0, 1, 1);
  const { data } = ctx.getImageData(0, 0, 1, 1);
  return [data[0] / 255, data[1] / 255, data[2] / 255];
}

export function TwinkleGrid({
  color = "#8b1fe0",
  highlight = "#dc6bff",
  denseEdge = "right",
  cell = 11.5,
  fill = 0.57,
  reach = 0.68,
  thinning = 1.15,
  speed = 1,
  clusterSize = 6,
  floor = 0.1,
  interactive = true,
  className,
  style,
  children,
}: TwinkleGridProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const settings = { color, highlight, denseEdge, cell, fill, reach, thinning, speed, clusterSize, floor, interactive };
  const live = useRef(settings);
  const refresh = useRef<(() => void) | null>(null);

  // Prop changes update uniforms without rebuilding the WebGL context
  useEffect(() => {
    live.current = settings;
    refresh.current?.();
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false });
    if (!gl) return;
    // Only when unset, so className can still position the element
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.prepend(canvas);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: 0, y: 0, glow: 0, target: 0 };
    let loc = {} as Record<Uniform, WebGLUniformLocation | null>;
    let ready = false;
    let visible = true;
    let frame = 0;
    let last = 0;
    let time = 20;
    let ratio = 1;
    let base: RGB = [1, 1, 1];
    let high: RGB = [1, 1, 1];

    const setup = () => {
      const program = buildProgram(gl);
      ready = !!program;
      if (!program) return;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const pos = gl.getAttribLocation(program, "a_pos");
      gl.enableVertexAttribArray(pos);
      gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
      loc = Object.fromEntries(
        UNIFORMS.map((name) => [name, gl.getUniformLocation(program, `u_${name}`)]),
      ) as typeof loc;
    };

    const draw = (now: number) => {
      frame = 0;
      if (!ready) return;
      const s = live.current;
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      if (!reduced.matches) time += dt * s.speed;
      pointer.glow += ((s.interactive ? pointer.target : 0) - pointer.glow) * Math.min(1, dt * 5);

      const pitch = Math.max(2, Math.round(s.cell * ratio));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(loc.res, canvas.width, canvas.height);
      gl.uniform2f(loc.pointer, pointer.x * ratio, canvas.height - pointer.y * ratio);
      gl.uniform1f(loc.glow, pointer.glow);
      gl.uniform1f(loc.time, time);
      gl.uniform1f(loc.pitch, pitch);
      gl.uniform1f(loc.size, Math.max(1, Math.round(pitch * s.fill)));
      gl.uniform1f(loc.reach, s.reach);
      gl.uniform1f(loc.thin, s.thinning);
      gl.uniform1f(loc.cluster, Math.max(1, s.clusterSize));
      gl.uniform1f(loc.floor, s.floor);
      gl.uniform1i(loc.edge, EDGES[s.denseEdge]);
      gl.uniform3fv(loc.color, base);
      gl.uniform3fv(loc.high, high);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const settling = Math.abs(pointer.glow - (s.interactive ? pointer.target : 0)) > 0.01;
      if (visible && ((s.speed !== 0 && !reduced.matches) || settling)) request();
      else last = 0;
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };

    const recolor = () => {
      base = resolveColor(host, live.current.color);
      high = resolveColor(host, live.current.highlight);
      request();
    };
    const resize = () => {
      ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(host.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(host.clientHeight * ratio));
      request();
    };
    const move = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
      pointer.target = 1;
      request();
    };
    const leave = () => {
      pointer.target = 0;
      request();
    };
    const lost = (e: Event) => {
      e.preventDefault();
      ready = false;
    };
    const restored = () => {
      setup();
      request();
    };

    const sizes = new ResizeObserver(resize);
    const views = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) request();
    });
    // Picks up token changes when a theme class or attribute flips
    const themes = new MutationObserver(recolor);

    setup();
    resize();
    recolor();
    refresh.current = recolor;
    sizes.observe(host);
    views.observe(host);
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    reduced.addEventListener("change", request);

    return () => {
      cancelAnimationFrame(frame);
      refresh.current = null;
      sizes.disconnect();
      views.disconnect();
      themes.disconnect();
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      reduced.removeEventListener("change", request);
      canvas.remove();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return (
    <div ref={hostRef} className={className} style={{ overflow: "hidden", ...style }}>
      {children != null && <div style={{ position: "relative", height: "100%" }}>{children}</div>}
    </div>
  );
}

export default TwinkleGrid;
