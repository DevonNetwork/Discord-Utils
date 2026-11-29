'use client';

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowUp } from 'lucide-react';
import { useT } from 'next-i18next/client';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useMotionValueEvent,
  useTransform,
  type Variants,
} from 'motion/react';
import { ReactLenis, useLenis } from 'lenis/react';
import { IntroProvider, useIntroDone } from '@/components/landing/intro';
import 'lenis/dist/lenis.css';

const EASE = [0.16, 1, 0.3, 1] as const;

const IN_VIEW = { once: false, amount: 'some', margin: '0px 0px -28% 0px' } as const;

const rise: Variants = {
  hidden: { opacity: 0, y: 44, scale: 0.97, filter: 'blur(10px)' },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: 'blur(0px)',
    transition: { duration: 1.1, ease: EASE },
  },
};

export function LandingMotion({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <MotionConfig reducedMotion="user">
      {reduce ? null : (
        <ReactLenis root options={{ lerp: 0.075, wheelMultiplier: 0.9, anchors: true }} />
      )}
      <IntroProvider>{children}</IntroProvider>
    </MotionConfig>
  );
}

export function BackToTop() {
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 28, mass: 0.4 });
  const [visible, setVisible] = useState(false);
  const lenis = useLenis();
  const { t } = useT('common');

  useMotionValueEvent(scrollYProgress, 'change', (value) => setVisible(value > 0.08));

  return (
    <AnimatePresence>
      {visible ? (
        <motion.button
          type="button"
          aria-label={t('backToTop')}
          title={t('backToTop')}
          onClick={() => {
            if (lenis) lenis.scrollTo(0, { duration: 1.6 });
            else window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          initial={{ opacity: 0, scale: 0.6, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.6, y: 20 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          className="group fixed end-5 bottom-5 z-50 flex size-14 cursor-pointer items-center justify-center rounded-full bg-[#121318]/90 text-[#dbdee1] shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md transition-colors hover:text-white sm:end-8 sm:bottom-8"
        >
          <svg
            viewBox="0 0 56 56"
            className="absolute inset-0 size-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="28"
              cy="28"
              r="25"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="3"
            />
            <motion.circle
              cx="28"
              cy="28"
              r="25"
              fill="none"
              stroke="#5865f2"
              strokeWidth="3"
              strokeLinecap="round"
              style={{ pathLength: progress }}
            />
          </svg>
          <ArrowUp
            size={18}
            aria-hidden="true"
            className="relative transition-transform duration-200 group-hover:-translate-y-0.5"
          />
        </motion.button>
      ) : null}
    </AnimatePresence>
  );
}

export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 48, filter: 'blur(12px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={IN_VIEW}
      transition={{ duration: 1.15, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

export function WipeReveal({
  children,
  className,
  delay = 0.15,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div className={className} initial="hidden" whileInView="show" viewport={IN_VIEW}>
      <motion.div
        variants={{
          hidden: { clipPath: 'inset(0% 0% 100% 0%)', y: 40, opacity: 0.4 },
          show: {
            clipPath: 'inset(0% 0% 0% 0%)',
            y: 0,
            opacity: 1,
            transition: { duration: 1.4, ease: EASE, delay },
          },
        }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

export function Stagger({
  children,
  className,
  gap = 0.12,
  delay = 0,
  as = 'div',
  onMount = false,
}: {
  children: ReactNode;
  className?: string;
  gap?: number;
  delay?: number;
  as?: 'div' | 'ul';
  onMount?: boolean;
}) {
  const Component = as === 'ul' ? motion.ul : motion.div;
  const ready = useIntroDone();
  const trigger = onMount
    ? { animate: ready ? ('show' as const) : ('hidden' as const) }
    : { whileInView: 'show' as const, viewport: IN_VIEW };
  return (
    <Component
      className={className}
      initial="hidden"
      {...trigger}
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: gap, delayChildren: delay } },
      }}
    >
      {children}
    </Component>
  );
}

export function StaggerItem({
  children,
  className,
  as = 'div',
  lift = false,
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'li';
  lift?: boolean;
}) {
  const Component = as === 'li' ? motion.li : motion.div;
  return (
    <Component
      className={className}
      variants={rise}
      whileHover={
        lift ? { y: -6, transition: { type: 'spring', stiffness: 300, damping: 20 } } : undefined
      }
    >
      {children}
    </Component>
  );
}

interface HeadingPart {
  text: string;
  className?: string;
}

export function SplitHeading({
  as = 'h2',
  id,
  className,
  style,
  parts,
  onMount = false,
  delay = 0,
}: {
  as?: 'h1' | 'h2';
  id?: string;
  className?: string;
  style?: CSSProperties;
  parts: readonly HeadingPart[];
  onMount?: boolean;
  delay?: number;
}) {
  const Tag = as === 'h1' ? motion.h1 : motion.h2;
  const ready = useIntroDone();
  const words = parts.flatMap((part) =>
    part.text
      .split(/(\s+)/)
      .filter((chunk) => chunk.length > 0)
      .map((chunk) => ({ chunk, className: part.className })),
  );
  const trigger = onMount
    ? { animate: ready ? ('show' as const) : ('hidden' as const) }
    : { whileInView: 'show' as const, viewport: IN_VIEW };

  return (
    <Tag
      id={id}
      className={className}
      style={style}
      aria-label={parts.map((part) => part.text).join('')}
      initial="hidden"
      {...trigger}
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: 0.07, delayChildren: delay } },
      }}
    >
      {words.map((word, index) =>
        /^\s+$/.test(word.chunk) ? (
          <span key={index} aria-hidden="true">
            {word.chunk}
          </span>
        ) : (
          <span
            key={index}
            aria-hidden="true"
            className="inline-block overflow-hidden pb-[0.12em] align-bottom -mb-[0.12em]"
          >
            <motion.span
              className={`inline-block ${word.className ?? ''}`}
              variants={{
                hidden: { y: '115%', rotate: 4 },
                show: { y: '0%', rotate: 0, transition: { duration: 1, ease: EASE } },
              }}
            >
              {word.chunk}
            </motion.span>
          </span>
        ),
      )}
    </Tag>
  );
}

const HERO_HIDDEN = { opacity: 0.85, y: 28, rotateX: 14, scale: 0.95, filter: 'blur(0px)' };

export function HeroArt({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const ready = useIntroDone();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -90]);
  const rotateX = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 10]);

  return (
    <div ref={ref} className={className} style={{ perspective: 1400 }}>
      <motion.div style={{ y, rotateX, transformOrigin: 'center top' }}>
        <motion.div
          initial={false}
          animate={
            ready ? { opacity: 1, y: 0, rotateX: 0, scale: 1, filter: 'blur(0px)' } : HERO_HIDDEN
          }
          transition={{ duration: 1.4, ease: EASE, delay: 0.05 }}
          style={{ transformOrigin: 'center bottom' }}
        >
          {children}
        </motion.div>
      </motion.div>
    </div>
  );
}

const FLOAT_HIDDEN = { opacity: 0, x: -40, y: 30, rotate: -6, scale: 0.9 };

const TEXT_WAITING = { opacity: 0.55, y: 10, filter: 'blur(3px)' };

export function HeroText({ children, className }: { children: ReactNode; className?: string }) {
  const ready = useIntroDone();
  return (
    <motion.div
      className={className}
      initial={false}
      animate={ready ? { opacity: 1, y: 0, filter: 'blur(0px)' } : TEXT_WAITING}
      transition={{ duration: 1.1, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

export function FloatIn({ children, className }: { children: ReactNode; className?: string }) {
  const ready = useIntroDone();
  return (
    <motion.div
      className={className}
      initial={FLOAT_HIDDEN}
      animate={ready ? { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 } : FLOAT_HIDDEN}
      transition={{ type: 'spring', stiffness: 90, damping: 14, delay: ready ? 0.55 : 0 }}
    >
      {children}
    </motion.div>
  );
}
