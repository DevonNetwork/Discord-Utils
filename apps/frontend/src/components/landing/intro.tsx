'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { animate, motion, useMotionTemplate, useMotionValue } from 'motion/react';
import { useLenis } from 'lenis/react';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import { readIntroEnabled } from '@/lib/intro-preference';

const CENTER = { x: 50, y: 50 };
const RAYS = 16;

const IntroContext = createContext(true);

export function useIntroDone(): boolean {
  return useContext(IntroContext);
}

function wait(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

function shouldPlay(): boolean {
  if (new URLSearchParams(window.location.search).has('intro')) return true;
  return readIntroEnabled();
}

interface Point {
  x: number;
  y: number;
}

interface Shard {
  points: Point[];
  centroid: Point;
  depth: 0 | 1 | 2;
}

function seeded(index: number, salt: number): number {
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

const CRACK_RAYS = ANGLES.map((_, index) => {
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

const CRACK_RINGS = [ringPath(RING_1, 21), ringPath(RING_2, 22)];

const SHARDS: Shard[] = ANGLES.flatMap((_, index) => {
  const next = (index + 1) % RAYS;
  const a1 = RING_1[index] ?? CENTER;
  const b1 = RING_1[next] ?? CENTER;
  const a2 = RING_2[index] ?? CENTER;
  const b2 = RING_2[next] ?? CENTER;
  const ae = EDGE[index] ?? CENTER;
  const be = EDGE[next] ?? CENTER;
  const pieces: { points: Point[]; depth: 0 | 1 | 2 }[] = [
    { points: [CENTER, a1, b1], depth: 0 },
    { points: [a1, a2, b2, b1], depth: 1 },
    { points: [a2, ae, be], depth: 2 },
    { points: [a2, be, b2], depth: 2 },
  ];
  return pieces.map((piece) => ({ ...piece, centroid: centroidOf(piece.points) }));
});

const SPLINTERS = Array.from({ length: 46 }, (_, index) => ({
  angle: seeded(index, 31) * Math.PI * 2,
  distance: 18 + seeded(index, 32) * 60,
  size: 2 + seeded(index, 33) * 5,
  spin: (seeded(index, 34) - 0.5) * 720,
  delay: seeded(index, 35) * 0.12,
}));

function toClipPath(points: Point[]): string {
  return `polygon(${points.map((point) => `${point.x}% ${point.y}%`).join(', ')})`;
}

const LETTER_STAGGER = 0.032;
const WORD_STAGGER = 0.16;
const LINE_GAP = 0.18;
const PIECE_DURATION = 0.9;

function splitPieces(line: string, arabic: boolean): string[] {
  return arabic ? line.split(/(\s+)/).filter(Boolean) : Array.from(line);
}

function lineDelays(lines: readonly string[], arabic: boolean): number[] {
  const step = arabic ? WORD_STAGGER : LETTER_STAGGER;
  const delays: number[] = [];
  let cursor = 0;
  for (const line of lines) {
    delays.push(cursor);
    cursor += splitPieces(line, arabic).length * step + LINE_GAP;
  }
  return delays;
}

export function textRevealSeconds(lines: readonly string[], arabic: boolean): number {
  const step = arabic ? WORD_STAGGER : LETTER_STAGGER;
  const last = lines[lines.length - 1] ?? '';
  const delays = lineDelays(lines, arabic);
  return (
    (delays[delays.length - 1] ?? 0) + splitPieces(last, arabic).length * step + PIECE_DURATION
  );
}

function IntroLine({
  lines,
  animated,
  shine = false,
  arabic,
}: {
  lines: readonly string[];
  animated: boolean;
  shine?: boolean;
  arabic: boolean;
}) {
  const step = arabic ? WORD_STAGGER : LETTER_STAGGER;
  const delays = lineDelays(lines, arabic);
  return (
    <div className="flex h-full items-center justify-center px-6">
      <p
        aria-label={lines.join(' ')}
        className="relative text-center text-[clamp(1.5rem,4.2vw,3.25rem)] font-semibold leading-[1.15] tracking-[-0.03em] text-white"
      >
        {lines.map((line, lineIndex) => (
          <span key={lineIndex} aria-hidden="true" className="block whitespace-nowrap">
            {splitPieces(line, arabic).map((piece, index) =>
              /^\s+$/.test(piece) ? (
                <span key={index} className="whitespace-pre">
                  {piece}
                </span>
              ) : (
                <motion.span
                  key={index}
                  className="inline-block whitespace-pre"
                  initial={
                    animated
                      ? { opacity: 0, y: '0.45em', filter: 'blur(14px)', scale: 0.92 }
                      : false
                  }
                  animate={{ opacity: 1, y: '0em', filter: 'blur(0px)', scale: 1 }}
                  transition={{
                    duration: PIECE_DURATION,
                    ease: [0.16, 1, 0.3, 1],
                    delay: (delays[lineIndex] ?? 0) + index * step,
                  }}
                >
                  {piece}
                </motion.span>
              ),
            )}
          </span>
        ))}
        {shine ? (
          <span
            aria-hidden="true"
            className="du-intro-shine pointer-events-none absolute z-10 -inset-x-4 inset-y-0"
          />
        ) : null}
      </p>
    </div>
  );
}

type Phase = 'typing' | 'impact' | 'shattering' | 'revealing';

export function IntroProvider({ children }: { children: ReactNode }) {
  const { t } = useT('landing');
  const lenis = useLenis();
  const language = useAppLanguage();
  const line1 = t('intro.line1');
  const line2 = t('intro.line2');
  const lines = useMemo(() => [line1, line2] as const, [line1, line2]);
  const arabic = language === 'ar';
  const [done, setDone] = useState(false);
  const [shine, setShine] = useState(false);
  const [phase, setPhase] = useState<Phase>('typing');
  const stageRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef(false);
  const radius = useMotionValue(0);
  const mask = useMotionTemplate`radial-gradient(circle at 50% 50%, transparent ${radius}vmax, black calc(${radius}vmax + 1px))`;

  const linesRef = useRef(lines);
  const arabicRef = useRef(arabic);
  useEffect(() => {
    linesRef.current = lines;
    arabicRef.current = arabic;
  }, [arabic, lines]);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !shouldPlay()) {
      skipRef.current = true;
      queueMicrotask(() => setDone(true));
      return;
    }

    let cancelled = false;
    const stop = () => cancelled || skipRef.current;
    const finish = () => {
      if (!cancelled) setDone(true);
    };

    (async () => {
      await wait(300);
      setPhase('typing');
      await wait(textRevealSeconds(linesRef.current, arabicRef.current) * 1000);
      if (stop()) return finish();
      setShine(true);
      await wait(1300);
      if (stop()) return finish();

      setPhase('impact');
      if (stageRef.current) {
        void animate(
          stageRef.current,
          { scale: [1, 1.025, 1] },
          { duration: 0.35, ease: 'easeOut' },
        );
      }
      await wait(720);
      if (stop()) return finish();

      setPhase('shattering');
      await wait(950);
      if (stop()) return finish();

      setPhase('revealing');
      await animate(radius, 2, { duration: 0.4, ease: [0.16, 1, 0.3, 1] });
      await wait(250);
      await animate(radius, 150, { duration: 1.5, ease: [0.45, 0, 0.2, 1] });
      finish();
    })();

    return () => {
      cancelled = true;
    };
  }, [radius]);

  useEffect(() => {
    if (!lenis) return;
    if (done) lenis.start();
    else lenis.stop();
  }, [done, lenis]);

  useEffect(() => {
    if (done) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') skipRef.current = true;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done]);

  return (
    <IntroContext.Provider value={done}>
      {children}
      {done ? null : (
        <div className="fixed inset-0 z-[100] overflow-hidden" aria-live="polite">
          <motion.div
            className="absolute inset-0 bg-black"
            style={{ maskImage: mask, WebkitMaskImage: mask }}
          />

          {phase === 'typing' || phase === 'impact' ? (
            <div ref={stageRef} className="absolute inset-0 bg-black">
              <IntroLine lines={lines} animated shine={shine} arabic={arabic} />
              {phase === 'impact' ? (
                <>
                  <motion.div
                    aria-hidden="true"
                    className="absolute top-1/2 left-1/2 size-[42vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.95)_0%,rgba(201,205,251,0.45)_18%,transparent_60%)]"
                    initial={{ opacity: 0, scale: 0.2 }}
                    animate={{ opacity: [0, 1, 0], scale: [0.2, 1, 1.25] }}
                    transition={{ duration: 0.45, times: [0, 0.18, 1], ease: 'easeOut' }}
                  />
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 size-full"
                    style={{ filter: 'drop-shadow(0 0 2px rgba(201,205,251,0.8))' }}
                  >
                    {CRACK_RAYS.map((d, index) => (
                      <motion.path
                        key={index}
                        d={d}
                        fill="none"
                        stroke="white"
                        strokeOpacity={0.9}
                        strokeWidth={0.18}
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{
                          duration: 0.42,
                          delay: 0.04 + seeded(index, 41) * 0.1,
                          ease: [0.2, 0.8, 0.3, 1],
                        }}
                      />
                    ))}
                    {CRACK_RINGS.map((d, index) => (
                      <motion.path
                        key={index}
                        d={d}
                        fill="none"
                        stroke="white"
                        strokeOpacity={index === 0 ? 0.85 : 0.6}
                        strokeWidth={0.14}
                        initial={{ pathLength: 0, opacity: 0 }}
                        animate={{ pathLength: 1, opacity: 1 }}
                        transition={{ duration: 0.35, delay: 0.2 + index * 0.15, ease: 'easeOut' }}
                      />
                    ))}
                  </svg>
                </>
              ) : null}
            </div>
          ) : null}

          {phase === 'shattering' ? (
            <div aria-hidden="true" className="absolute inset-0" style={{ perspective: 1100 }}>
              {SHARDS.map((shard, index) => {
                const dx = shard.centroid.x - CENTER.x;
                const dy = shard.centroid.y - CENTER.y;
                const push = shard.depth === 0 ? 0.5 : shard.depth === 1 ? 0.9 : 1.3;
                const toward = shard.depth === 0 ? 380 : shard.depth === 1 ? 160 : -60;
                return (
                  <motion.div
                    key={index}
                    className="absolute inset-0 bg-black"
                    style={{
                      clipPath: toClipPath(shard.points),
                      transformOrigin: `${shard.centroid.x}% ${shard.centroid.y}%`,
                    }}
                    initial={{ x: 0, y: 0, z: 0, rotateX: 0, rotateY: 0, rotate: 0, opacity: 1 }}
                    animate={{
                      x: `${dx * push + (seeded(index, 51) - 0.5) * 10}vw`,
                      y: `${dy * push * 0.6 + 70 + seeded(index, 52) * 60}vh`,
                      z: toward + seeded(index, 53) * 120,
                      rotateX: (seeded(index, 54) - 0.5) * 160,
                      rotateY: (seeded(index, 55) - 0.5) * 160,
                      rotate: (seeded(index, 56) - 0.5) * 90,
                      opacity: [1, 1, 0],
                    }}
                    transition={{
                      duration: 0.85 + seeded(index, 57) * 0.25,
                      ease: [0.45, 0, 0.85, 0.4],
                      delay: shard.depth * 0.06 + seeded(index, 58) * 0.08,
                      opacity: { duration: 0.95 + seeded(index, 59) * 0.15, times: [0, 0.7, 1] },
                    }}
                  >
                    <IntroLine lines={lines} animated={false} arabic={arabic} />
                    <div
                      className="absolute inset-0"
                      style={{
                        background: `linear-gradient(${110 + seeded(index, 60) * 140}deg, rgba(255,255,255,${0.05 + seeded(index, 61) * 0.1}) 0%, rgba(255,255,255,0) 45%, rgba(148,156,247,0.07) 100%)`,
                      }}
                    />
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="absolute inset-0 size-full"
                    >
                      <polygon
                        points={shard.points.map((point) => `${point.x},${point.y}`).join(' ')}
                        fill="none"
                        stroke="white"
                        strokeOpacity={0.75}
                        strokeWidth={0.22}
                      />
                    </svg>
                  </motion.div>
                );
              })}
              {SPLINTERS.map((splinter, index) => (
                <motion.span
                  key={`s${index}`}
                  className="absolute top-1/2 left-1/2 bg-white/80"
                  style={{
                    width: splinter.size,
                    height: splinter.size * 0.6,
                    clipPath: 'polygon(0 0, 100% 40%, 30% 100%)',
                  }}
                  initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                  animate={{
                    x: `${Math.cos(splinter.angle) * splinter.distance}vw`,
                    y: `${Math.sin(splinter.angle) * splinter.distance * 0.7 + 50}vh`,
                    rotate: splinter.spin,
                    opacity: 0,
                  }}
                  transition={{ duration: 0.8, ease: [0.3, 0, 0.8, 0.5], delay: splinter.delay }}
                />
              ))}
            </div>
          ) : null}

          {phase !== 'revealing' ? (
            <button
              type="button"
              onClick={() => {
                skipRef.current = true;
                setDone(true);
              }}
              className="absolute end-6 bottom-6 z-10 cursor-pointer rounded-full bg-white/[0.06] px-4 py-2 text-[13px] font-medium text-white/60 transition-colors hover:bg-white/[0.12] hover:text-white"
            >
              {t('intro.skip')}
            </button>
          ) : null}
        </div>
      )}
    </IntroContext.Provider>
  );
}
