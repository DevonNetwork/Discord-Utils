'use client';

import { useEffect, useRef } from 'react';

export interface ShaderAnimeFireOptions {
  /** Three colors, coolest to hottest: ember, flame, core. */
  colors?: readonly string[];
  /** How fast the flames rise. */
  speed?: number;
  /** Opacity of the fire and its glow, 0–1. */
  intensity?: number;
  /** How far the flames climb, 0–1. */
  height?: number;
  /** A plume of heat reaches up toward the pointer. */
  interactive?: boolean;
}

export interface ShaderAnimeFireInstance {
  setOptions: (options: Partial<ShaderAnimeFireOptions>) => void;
  destroy: () => void;
}

export const DEFAULT_FIRE_COLORS = ['#B4200A', '#FF6512', '#FFC04A'] as const;
const BASE_COLOR = '#08090C';
const DEFAULT_SPEED = 0.6;
const DEFAULT_INTENSITY = 1;
const DEFAULT_HEIGHT = 0.45;

function fallbackStyle(colors: readonly string[]) {
  const [ember, flame, core] = colors;
  return {
    backgroundColor: BASE_COLOR,
    backgroundImage: [
      `radial-gradient(24% 18% at 50% 100%, ${core} 0%, transparent 70%)`,
      `radial-gradient(36% 30% at 24% 100%, ${flame} 0%, transparent 72%)`,
      `radial-gradient(34% 28% at 76% 100%, ${flame} 0%, transparent 72%)`,
      `radial-gradient(90% 50% at 50% 110%, ${ember} 0%, transparent 72%)`,
    ].join(', '),
  };
}

const VERT = 'attribute vec2 a_position; void main() { gl_Position = vec4(a_position, 0.0, 1.0); }';

const FRAG = `
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_intensity;
uniform float u_height;
uniform float u_ignite;
uniform float u_pointer;
uniform vec2 u_mouse;
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_base;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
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

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v / 0.875;
}

float climbOf() {
  return mix(0.18, 0.78, u_height) * u_ignite;
}

float temperature(vec2 uv, float aspect, float t, float plume) {
  float x = uv.x * aspect;
  float climb = max(climbOf(), 0.001);
  float y = uv.y / climb;
  y /= mix(0.6, 1.3, fbm(vec2(x * 1.1 + 3.1, t * 0.16)));
  y /= 1.0 + plume * max(u_mouse.y / climb - 0.4, 0.3);
  vec2 q = vec2(x * 4.4, uv.y * 1.5 - t * 1.1);
  vec2 w = vec2(
    fbm(q * vec2(0.5, 0.8) + vec2(0.0, -t * 0.3)),
    fbm(q * 0.6 + vec2(5.2, 1.3 - t * 0.25))
  );
  q += (w - 0.5) * vec2(2.4, 0.8) * (0.3 + y);
  float body = fbm(q) - 0.5;
  float licks = 0.2 - abs(fbm(q * vec2(1.5, 2.0) + vec2(0.0, -t * 1.6)) - 0.5) * 2.0;
  float turb = body * 0.8 + licks * 0.45;
  float T = 1.0 - y * 1.1 + turb * 2.6 * min(0.5 + y, 1.2);
  return T - smoothstep(1.0, 1.7, y);
}

vec3 bands(float T, vec3 hot) {
  float w = 0.012;
  vec3 c = mix(u_c0, u_c1, smoothstep(0.3 - w, 0.3 + w, T));
  c = mix(c, u_c2, smoothstep(0.6 - w, 0.6 + w, T));
  return mix(c, hot, smoothstep(1.02 - w, 1.02 + w, T));
}

vec3 linearToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  float t = u_time;
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float dx = (uv.x - u_mouse.x) * aspect;
  float plume = exp(-dx * dx * 26.0) * u_pointer;
  float T = temperature(uv, aspect, t, plume);
  float cover = smoothstep(0.0, 0.012, T) * mix(0.35, 1.0, u_intensity);
  float flicker = 0.86 + 0.14 * noise(vec2(t * 2.3, 4.7));
  float glow = exp(-uv.y / max(climbOf() * 1.7, 0.02) * 3.4) * flicker;
  glow += plume * exp(-length(vec2(dx, uv.y - u_mouse.y)) * 5.0) * 0.5;
  glow *= u_intensity;
  vec3 hot = mix(u_c2, vec3(1.0), 0.75);
  vec3 col = mix(u_base, mix(u_c0, u_c1, 0.4), glow * 0.08);
  col = mix(col, bands(T, hot), cover);
  vec3 srgb = linearToSrgb(col);
  srgb += (hash(gl_FragCoord.xy + fract(t)) - 0.5) * 0.006;
  gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
}
`;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function numberOr(value: unknown, fallback: number, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return clamp(value, min, max);
}

function hexToLinear(hex: string): [number, number, number] {
  const h = hex.replace('#', '').trim();
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h.padEnd(6, '0').slice(0, 6);
  const n = Number.parseInt(full, 16);
  const srgb = Number.isNaN(n)
    ? [0.77, 0.38, 0.18]
    : [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  return srgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Cel-shaded fire along the bottom edge. Pauses off-screen and in hidden tabs,
 * holds a still frame under prefers-reduced-motion and recovers from a lost
 * WebGL context. Returns null where WebGL is unavailable.
 */
export function createShaderAnimeFire(
  canvas: HTMLCanvasElement,
  initial: ShaderAnimeFireOptions = {},
): ShaderAnimeFireInstance | null {
  let options: ShaderAnimeFireOptions = { interactive: true, ...initial };
  const mouse = { x: 0.5, y: 0.5 };
  const target = { x: 0.5, y: 0.5 };
  let pull = 0;
  let pullTarget = 0;

  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  type Loc = WebGLUniformLocation | null;
  let vs: WebGLShader | null = null;
  let fs: WebGLShader | null = null;
  let program: WebGLProgram | null = null;
  let buf: WebGLBuffer | null = null;
  let uResolution: Loc = null;
  let uTime: Loc = null;
  let uIntensity: Loc = null;
  let uHeight: Loc = null;
  let uIgnite: Loc = null;
  let uPointer: Loc = null;
  let uMouse: Loc = null;
  let uStops: Loc[] = [];
  let uBase: Loc = null;

  const initGl = () => {
    vs = compile(gl, gl.VERTEX_SHADER, VERT);
    fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return false;
    }
    const linked = gl.createProgram();
    if (!linked) return false;
    program = linked;
    gl.attachShader(linked, vs);
    gl.attachShader(linked, fs);
    gl.linkProgram(linked);
    if (!gl.getProgramParameter(linked, gl.LINK_STATUS)) {
      gl.deleteProgram(linked);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return false;
    }
    gl.useProgram(linked);

    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const loc = gl.getAttribLocation(linked, 'a_position');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = (name: string) => gl.getUniformLocation(linked, name);
    uResolution = u('u_resolution');
    uTime = u('u_time');
    uIntensity = u('u_intensity');
    uHeight = u('u_height');
    uIgnite = u('u_ignite');
    uPointer = u('u_pointer');
    uMouse = u('u_mouse');
    uStops = [u('u_c0'), u('u_c1'), u('u_c2')];
    uBase = u('u_base');
    return true;
  };

  if (!initGl()) return null;

  let dpr = 1;
  let lost = false;
  let raf = 0;
  let destroyed = false;
  let onScreen = true;
  let last = 0;
  let clock = 0;
  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lit = mqReduce.matches ? 10 : 0;
  let colorsKey = '';
  // Every fire rises out of an empty void, then eases toward its target.
  const eased = {
    speed: numberOr(options.speed, DEFAULT_SPEED, 0, 4),
    intensity: 0,
    height: 0,
  };

  const moving = () => onScreen && !mqReduce.matches && document.visibilityState !== 'hidden';

  const syncColors = () => {
    const source = options.colors?.length ? options.colors : DEFAULT_FIRE_COLORS;
    const key = source.join();
    if (key === colorsKey) return;
    colorsKey = key;
    uStops.forEach((loc, i) => {
      gl.uniform3fv(loc, hexToLinear(source[i % source.length] ?? '#ff6512'));
    });
    gl.uniform3fv(uBase, hexToLinear(BASE_COLOR));
  };

  const tick = (now: number) => {
    raf = 0;
    if (lost) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const live = moving();
    const targetSpeed = numberOr(options.speed, DEFAULT_SPEED, 0, 4);
    const targetIntensity = numberOr(options.intensity, DEFAULT_INTENSITY, 0, 1);
    const targetHeight = numberOr(options.height, DEFAULT_HEIGHT, 0, 1);
    const ease = mqReduce.matches ? 1 : 0.035;
    eased.speed += (targetSpeed - eased.speed) * ease;
    eased.intensity += (targetIntensity - eased.intensity) * ease;
    eased.height += (targetHeight - eased.height) * ease;

    if (live) {
      clock += dt * eased.speed;
      lit += dt;
    } else if (mqReduce.matches) {
      lit = 10;
    }

    mouse.x += (target.x - mouse.x) * 0.08;
    mouse.y += (target.y - mouse.y) * 0.08;
    pull += (pullTarget - pull) * 0.05;

    syncColors();
    const ignite = 1 - (1 - Math.min(lit / 1.1, 1)) ** 3;
    gl.uniform2f(uResolution, canvas.width, canvas.height);
    gl.uniform1f(uTime, clock);
    gl.uniform1f(uIntensity, eased.intensity);
    gl.uniform1f(uHeight, eased.height);
    gl.uniform1f(uIgnite, Math.max(ignite, 0.001));
    gl.uniform1f(uPointer, options.interactive === false ? 0 : pull);
    gl.uniform2f(uMouse, mouse.x, mouse.y);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    const settling =
      Math.abs(pull - pullTarget) > 0.002 ||
      Math.abs(target.x - mouse.x) > 0.001 ||
      Math.abs(target.y - mouse.y) > 0.001 ||
      Math.abs(targetHeight - eased.height) > 0.001 ||
      Math.abs(targetIntensity - eased.intensity) > 0.001;
    if (live || (settling && !mqReduce.matches)) {
      raf = requestAnimationFrame(tick);
    }
  };

  const wake = () => {
    if (raf || destroyed || lost) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };

  const redraw = () => {
    if (destroyed || lost) return;
    cancelAnimationFrame(raf);
    raf = 0;
    last = performance.now();
    tick(last);
  };

  const resize = () => {
    const parent = canvas.parentElement;
    if (!parent) return false;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (w <= 0 || h <= 0) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.floor(w * dpr));
    const height = Math.max(1, Math.floor(h * dpr));
    if (canvas.width === width && canvas.height === height) return false;
    canvas.width = width;
    canvas.height = height;
    if (!lost) gl.viewport(0, 0, canvas.width, canvas.height);
    wake();
    return true;
  };

  const ro = new ResizeObserver(() => {
    if (resize()) redraw();
  });
  if (canvas.parentElement) ro.observe(canvas.parentElement);

  const io = new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? true;
    wake();
  });
  io.observe(canvas);

  const onVisibility = () => wake();
  document.addEventListener('visibilitychange', onVisibility);
  const onReduce = () => wake();
  mqReduce.addEventListener('change', onReduce);

  const onMove = (event: PointerEvent) => {
    if (options.interactive === false) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = (event.clientX - rect.left) / rect.width;
    const y = 1 - (event.clientY - rect.top) / rect.height;
    const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
    pullTarget = inside ? 1 : 0;
    if (inside) {
      target.x = x;
      target.y = y;
    }
    wake();
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const onRestored = () => {
    if (destroyed || !initGl()) return;
    lost = false;
    colorsKey = '';
    resize();
    wake();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  resize();
  wake();

  return {
    setOptions(next) {
      options = { ...options, ...next };
      wake();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      mqReduce.removeEventListener('change', onReduce);
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
      const lose = gl.getExtension('WEBGL_lose_context');
      queueMicrotask(() => {
        if (!canvas.isConnected && !gl.isContextLost()) lose?.loseContext();
      });
    },
  };
}

export interface ShaderAnimeFireProps extends ShaderAnimeFireOptions {
  className?: string;
}

export function ShaderAnimeFire({
  className = '',
  colors = DEFAULT_FIRE_COLORS,
  speed = DEFAULT_SPEED,
  intensity = DEFAULT_INTENSITY,
  height = DEFAULT_HEIGHT,
  interactive = true,
}: ShaderAnimeFireProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instanceRef = useRef<ShaderAnimeFireInstance | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    instanceRef.current = createShaderAnimeFire(canvas);
    return () => {
      instanceRef.current?.destroy();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.setOptions({ colors, speed, intensity, height, interactive });
  }, [colors, speed, intensity, height, interactive]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] [mask-image:linear-gradient(#000,#000)] ${className}`}
      style={fallbackStyle(colors)}
    >
      <canvas ref={canvasRef} className="absolute inset-0 size-full rounded-[inherit]" />
    </div>
  );
}
