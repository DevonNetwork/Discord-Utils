'use client';

import {
  createContext,
  memo,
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
import {
  CRACK_RAYS,
  CRACK_RINGS,
  INTRO_TEXT_CLASS,
  IntroGlass,
  seeded,
} from '@/components/landing/intro-glass';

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

const IntroLetters = memo(function IntroLetters({
  lines,
  arabic,
}: {
  lines: readonly string[];
  arabic: boolean;
}) {
  const step = arabic ? WORD_STAGGER : LETTER_STAGGER;
  const delays = lineDelays(lines, arabic);
  return lines.map((line, lineIndex) => (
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
            initial={{ opacity: 0, y: '0.45em', filter: 'blur(14px)', scale: 0.92 }}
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
  ));
});

const CRACK_STROKES = [
  { width: 0.5, color: '#c9cdfb', opacity: 0.22 },
  { width: 0.18, color: 'white', opacity: 0.9 },
] as const;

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
  const [glass, setGlass] = useState<'unbuilt' | 'warming' | 'ready'>('unbuilt');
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
      await wait(0);
      if (stop()) return finish();
      setGlass('warming');
      await wait(300);
      setGlass('ready');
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
        <div
          className="fixed inset-0 z-[100] overflow-hidden"
          aria-live="polite"
          data-intro-phase={phase}
          data-intro-shine={shine}
        >
          <motion.div
            className="absolute inset-0 bg-black"
            style={{ maskImage: mask, WebkitMaskImage: mask }}
          />

          {glass === 'unbuilt' || phase === 'revealing' ? null : (
            <IntroGlass
              lines={lines}
              arabic={arabic}
              warming={glass === 'warming'}
              shattering={phase === 'shattering'}
            />
          )}

          {phase === 'typing' || phase === 'impact' ? (
            <div ref={stageRef} className="absolute inset-0 bg-black">
              <div className="flex h-full items-center justify-center px-6">
                <p aria-label={lines.join(' ')} className={INTRO_TEXT_CLASS}>
                  <IntroLetters lines={lines} arabic={arabic} />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-x-4 inset-y-0 z-10 overflow-hidden mix-blend-multiply"
                  >
                    <span className={`du-intro-shine ${shine ? 'du-intro-shine-run' : ''}`} />
                  </span>
                </p>
              </div>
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
                  >
                    {CRACK_RAYS.map((d, index) =>
                      CRACK_STROKES.map((stroke) => (
                        <motion.path
                          key={`${index}-${stroke.width}`}
                          d={d}
                          fill="none"
                          stroke={stroke.color}
                          strokeOpacity={stroke.opacity}
                          strokeWidth={stroke.width}
                          strokeLinejoin="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{
                            duration: 0.42,
                            delay: 0.04 + seeded(index, 41) * 0.1,
                            ease: [0.2, 0.8, 0.3, 1],
                          }}
                        />
                      )),
                    )}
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
