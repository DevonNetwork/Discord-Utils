'use client';

import { motion } from 'motion/react';
import { DiscordMark } from '@/components/icons/ui-icons';

const EASE = [0.65, 0, 0.35, 1] as const;
const MARK_SIZE = 36;

export interface FloodOrigin {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function DiscordFlood({
  origin,
  duration,
  label,
}: {
  origin: FloodOrigin;
  duration: number;
  label: string;
}) {
  const { x, y, width, height } = origin;
  const radius = Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y)));

  return (
    <motion.div
      className="fixed inset-0 z-[60] bg-[#5865f2] text-white"
      initial={{ clipPath: `circle(24px at ${x}px ${y}px)` }}
      animate={{ clipPath: `circle(${radius}px at ${x}px ${y}px)` }}
      transition={{ duration, ease: EASE }}
    >
      <motion.span
        aria-hidden="true"
        className="absolute top-0 left-0"
        initial={{ x: x - MARK_SIZE / 2, y: y - MARK_SIZE / 2, scale: 1 }}
        animate={{ x: width / 2 - MARK_SIZE / 2, y: height / 2 - MARK_SIZE / 2 - 24, scale: 2.4 }}
        transition={{ duration, ease: EASE }}
      >
        <DiscordMark className="size-9" />
      </motion.span>
      <motion.p
        role="status"
        className="absolute inset-x-6 top-1/2 mt-10 text-center text-[16px] font-semibold"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: duration * 0.5, delay: duration * 0.5, ease: 'easeOut' }}
      >
        {label}
      </motion.p>
    </motion.div>
  );
}
