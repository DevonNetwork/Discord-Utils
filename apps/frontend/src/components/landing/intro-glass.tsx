'use client';

import { memo, useEffect, useRef, type CSSProperties } from 'react';

const CENTER = { x: 50, y: 50 };
const RAYS = 16;

interface Point {
  x: number;
  y: number;
}

interface ShardMotion {
  clip: CSSProperties;
  content: CSSProperties;
  sheen: string;
  outline: string;
  transform: string;
  duration: number;
  delay: number;
  fade: number;
}

export function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function polar(angleDeg: number, radius: number): Point {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: CENTER.x + Math.cos(rad) * radius, y: CENTER.y + Math.sin(rad) * radius };
}

function centroidOf(points: Point[]): Point {
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
}

const ANGLES = Array.from(
  { length: RAYS },
  (_, index) => (360 / RAYS) * index + (seeded(index, 1) - 0.5) * 14,
);
const RING_1 = ANGLES.map((angle, index) => polar(angle, 7 + seeded(index, 2) * 6));
const RING_2 = ANGLES.map((angle, index) =>
  polar(angle + (seeded(index, 3) - 0.5) * 6, 22 + seeded(index, 4) * 12),
);
const EDGE = ANGLES.map((angle, index) => polar(angle + (seeded(index, 5) - 0.5) * 8, 125));

function jagged(from: Point, to: Point, index: number, salt: number): string {
  const steps = 4;
  const nx = -(to.y - from.y);
  const ny = to.x - from.x;
  const length = Math.hypot(nx, ny) || 1;
  const parts: string[] = [];
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    const jitter = step === steps ? 0 : (seeded(index * 7 + step, salt) - 0.5) * 1.8;
    parts.push(
      `L${from.x + (to.x - from.x) * t + (nx / length) * jitter} ${from.y + (to.y - from.y) * t + (ny / length) * jitter}`,
    );
  }
  return parts.join(' ');
}

export const CRACK_RAYS = ANGLES.map((_, index) => {
  const r1 = RING_1[index] ?? CENTER;
  const r2 = RING_2[index] ?? CENTER;
  const edge = EDGE[index] ?? CENTER;
  return `M${CENTER.x} ${CENTER.y} ${jagged(CENTER, r1, index, 11)} ${jagged(r1, r2, index, 12)} ${jagged(r2, edge, index, 13)}`;
});

function ringPath(ring: Point[], salt: number): string {
  const first = ring[0] ?? CENTER;
  return `M${first.x} ${first.y} ${ring
    .map((point, index) => jagged(point, ring[(index + 1) % ring.length] ?? CENTER, index, salt))
    .join(' ')}`;
}

export const CRACK_RINGS = [ringPath(RING_1, 21), ringPath(RING_2, 22)];

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function buildShard(points: Point[], depth: 0 | 1 | 2, index: number): ShardMotion {
  const centroid = centroidOf(points);
  const left = clampPercent(Math.min(...points.map((point) => point.x)) - 0.5);
  const right = clampPercent(Math.max(...points.map((point) => point.x)) + 0.5);
  const top = clampPercent(Math.min(...points.map((point) => point.y)) - 0.5);
  const bottom = clampPercent(Math.max(...points.map((point) => point.y)) + 0.5);
  const width = right - left;
  const height = bottom - top;
  const local = (point: Point) =>
    `${((point.x - left) / width) * 100}% ${((point.y - top) / height) * 100}%`;

  const push = depth === 0 ? 0.5 : depth === 1 ? 0.9 : 1.3;
  const toward = depth === 0 ? 380 : depth === 1 ? 160 : -60;
  const x = (centroid.x - CENTER.x) * push + (seeded(index, 51) - 0.5) * 10;
  const y = (centroid.y - CENTER.y) * push * 0.6 + 70 + seeded(index, 52) * 60;

  return {
    clip: {
      left: `${left}%`,
      top: `${top}%`,
      width: `${width}%`,
      height: `${height}%`,
      clipPath: `polygon(${points.map(local).join(', ')})`,
      transformOrigin: local(centroid),
    },
    content: {
      left: `${(-left / width) * 100}%`,
      top: `${(-top / height) * 100}%`,
      width: `${10000 / width}%`,
      height: `${10000 / height}%`,
    },
    sheen: `linear-gradient(${110 + seeded(index, 60) * 140}deg, rgba(255,255,255,${0.05 + seeded(index, 61) * 0.1}) 0%, rgba(255,255,255,0) 45%, rgba(148,156,247,0.07) 100%)`,
    outline: points.map((point) => `${point.x},${point.y}`).join(' '),
    transform: `translate3d(${x}vw, ${y}vh, ${toward + seeded(index, 53) * 120}px) rotate(${(seeded(index, 56) - 0.5) * 90}deg) rotateX(${(seeded(index, 54) - 0.5) * 160}deg) rotateY(${(seeded(index, 55) - 0.5) * 160}deg)`,
    duration: 850 + seeded(index, 57) * 250,
    delay: depth * 60 + seeded(index, 58) * 80,
    fade: 950 + seeded(index, 59) * 150,
  };
}

const SHARDS: ShardMotion[] = ANGLES.flatMap((_, index) => {
  const next = (index + 1) % RAYS;
  const a1 = RING_1[index] ?? CENTER;
  const b1 = RING_1[next] ?? CENTER;
  const a2 = RING_2[index] ?? CENTER;
  const b2 = RING_2[next] ?? CENTER;
  const ae = EDGE[index] ?? CENTER;
  const be = EDGE[next] ?? CENTER;
  return [
    buildShard([CENTER, a1, b1], 0, index * 4),
    buildShard([a1, a2, b2, b1], 1, index * 4 + 1),
    buildShard([a2, ae, be], 2, index * 4 + 2),
    buildShard([a2, be, b2], 2, index * 4 + 3),
  ];
});

const SPLINTERS = Array.from({ length: 46 }, (_, index) => {
  const angle = seeded(index, 31) * Math.PI * 2;
  const distance = 18 + seeded(index, 32) * 60;
  const size = 2 + seeded(index, 33) * 5;
  return {
    size,
    delay: seeded(index, 35) * 120,
    transform: `translate(${Math.cos(angle) * distance}vw, ${Math.sin(angle) * distance * 0.7 + 50}vh) rotate(${(seeded(index, 34) - 0.5) * 720}deg)`,
  };
});

const SHARD_START = 'translate3d(0vw, 0vh, 0px) rotate(0deg) rotateX(0deg) rotateY(0deg)';
const SPLINTER_START = 'translate(0vw, 0vh) rotate(0deg)';

export const INTRO_TEXT_CLASS =
  'relative text-center text-[clamp(1.5rem,4.2vw,3.25rem)] font-semibold leading-[1.15] tracking-[-0.03em] text-white';

// Letters in the typed line are laid out one by one, so the single-run copy must not kern or ligate.
const SINGLE_RUN_STYLE: CSSProperties = { fontKerning: 'none', fontVariantLigatures: 'none' };

/**
 * Mounted behind the typed line from the start so shattering only has to start animations that run
 * on the compositor, instead of building every piece in the frame where the glass breaks.
 * While `warming`, it sits on top at near-zero opacity: browsers skip painting layers that are fully
 * covered, which would otherwise push that work into the impact.
 */
export const IntroGlass = memo(function IntroGlass({
  lines,
  arabic,
  warming,
  shattering,
}: {
  lines: readonly string[];
  arabic: boolean;
  warming: boolean;
  shattering: boolean;
}) {
  const shardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const splinterRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (!shattering) return;
    const animations: Animation[] = [];
    SHARDS.forEach((shard, index) => {
      const element = shardRefs.current[index];
      if (!element) return;
      animations.push(
        element.animate([{ transform: SHARD_START }, { transform: shard.transform }], {
          duration: shard.duration,
          delay: shard.delay,
          easing: 'cubic-bezier(0.45, 0, 0.85, 0.4)',
          fill: 'both',
        }),
        element.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], {
          duration: shard.fade,
          fill: 'both',
        }),
      );
    });
    SPLINTERS.forEach((splinter, index) => {
      const element = splinterRefs.current[index];
      if (!element) return;
      animations.push(
        element.animate(
          [
            { transform: SPLINTER_START, opacity: 1 },
            { transform: splinter.transform, opacity: 0 },
          ],
          {
            duration: 800,
            delay: splinter.delay,
            easing: 'cubic-bezier(0.3, 0, 0.8, 0.5)',
            fill: 'both',
          },
        ),
      );
    });
    return () => animations.forEach((animation) => animation.cancel());
  }, [shattering]);

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 ${warming ? 'z-[1]' : ''}`}
      style={{ perspective: 1100, opacity: warming ? 0.004 : 1 }}
    >
      {SHARDS.map((shard, index) => (
        <div
          key={index}
          ref={(element) => {
            shardRefs.current[index] = element;
          }}
          className="absolute overflow-hidden bg-black will-change-[transform,opacity]"
          style={shard.clip}
        >
          <div className="absolute" style={shard.content}>
            <div className="flex h-full items-center justify-center px-6">
              <p className={INTRO_TEXT_CLASS} style={arabic ? undefined : SINGLE_RUN_STYLE}>
                {lines.map((line, lineIndex) => (
                  <span key={lineIndex} className="block whitespace-pre">
                    {line}
                  </span>
                ))}
              </p>
            </div>
            <div className="absolute inset-0" style={{ background: shard.sheen }} />
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full"
            >
              <polygon
                points={shard.outline}
                fill="none"
                stroke="white"
                strokeOpacity={0.75}
                strokeWidth={0.22}
              />
            </svg>
          </div>
        </div>
      ))}
      {SPLINTERS.map((splinter, index) => (
        <span
          key={index}
          ref={(element) => {
            splinterRefs.current[index] = element;
          }}
          className="absolute top-1/2 left-1/2 bg-white/80 will-change-[transform,opacity]"
          style={{
            width: splinter.size,
            height: splinter.size * 0.6,
            clipPath: 'polygon(0 0, 100% 40%, 30% 100%)',
          }}
        />
      ))}
    </div>
  );
});
