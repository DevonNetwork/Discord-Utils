'use client';

import { useState } from 'react';
import { TickCircle } from 'iconsax-reactjs';
import type { QuestExecutionMode } from '@discord-utils/shared';
import { IllosIllustration } from '@/components/landing/illos/illos-illustration';
import { API_GATEWAY_SVG } from '@/components/landing/illos/api-gateway';
import { UPLOADS_SVG } from '@/components/landing/illos/uploads';

interface ModeCopy {
  label: string;
  tagline: string;
  points: readonly string[];
}

const MODES: Record<QuestExecutionMode, ModeCopy> = {
  local: {
    label: 'Local Mode',
    tagline: 'The default. Your browser talks to Discord directly.',
    points: [
      'Quest requests leave from your own IP, so Discord sees you where you really are.',
      'Region-specific Quests show up exactly as they do in your Discord app.',
      'Your token lives only in browser memory for the session, never in browser storage.',
      'Only play-quest heartbeats are relayed, because browsers cannot send desktop headers.',
    ],
  },
  server: {
    label: 'Server Mode',
    tagline: 'The Discord Utils backend makes the requests for you.',
    points: [
      'Quests are fetched and completed by the backend instead of your browser.',
      'Your token stays encrypted on the server with AES-256-GCM.',
      'Nothing is handed to the browser, and in-memory tokens are cleared on switch.',
      'Switch back to Local Mode any time from Settings or the Quests toolbar.',
    ],
  },
};

export function QuestModes() {
  const [mode, setMode] = useState<QuestExecutionMode>('local');
  const isLocal = mode === 'local';
  const copy = MODES[mode];
  const lineColor = isLocal ? '#22ff73' : '#5865f2';

  return (
    <div className="grid items-start gap-10 rounded-2xl bg-[#0d0e12] p-6 sm:p-8 lg:grid-cols-[1fr_1.1fr]">
      <div>
        <button
          type="button"
          role="switch"
          aria-checked={isLocal}
          aria-label="Local Mode"
          onClick={() => setMode(isLocal ? 'server' : 'local')}
          className={`flex h-[34px] cursor-pointer items-center gap-2 rounded-[8px] border px-3 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ${
            isLocal
              ? 'border-[#22ff73]/30 bg-[#14201a] text-[#e7fff0] hover:border-[#22ff73]/45 hover:bg-[#192921]'
              : 'border-white/[0.09] bg-[#1b1c22] text-[#dbdee1] hover:border-white/[0.15] hover:bg-[#23252d] hover:text-white'
          }`}
        >
          <span
            aria-hidden="true"
            className={`size-2 rounded-full transition-colors ${isLocal ? 'bg-[#22ff73]' : 'bg-[#80848e]'}`}
          />
          <span>{copy.label}</span>
        </button>
        <p className="mt-2 text-xs text-white/40">Click to switch modes.</p>

        <p className="mt-6 text-lg font-semibold tracking-[-0.02em] text-white" aria-live="polite">
          {copy.tagline}
        </p>
        <ul className="mt-5 space-y-3.5">
          {copy.points.map((point) => (
            <li key={point} className="flex gap-3 text-sm leading-relaxed text-white/60">
              <TickCircle
                size={18}
                variant="Bulk"
                color={lineColor}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              {point}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex h-full flex-col justify-center">
        <p className="text-xs font-medium text-white/40">Where your Quest requests go</p>
        <IllosIllustration
          key={mode}
          svg={isLocal ? UPLOADS_SVG : API_GATEWAY_SVG}
          className="mx-auto mt-4 w-full max-w-[30rem]"
        />
        <p className="mt-6 text-sm text-white/50">
          {isLocal
            ? 'Straight from your browser to Discord. The Discord Utils server stays out of the way.'
            : 'Your browser asks Discord Utils, and the backend talks to Discord for you.'}
        </p>
      </div>
    </div>
  );
}
