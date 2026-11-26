'use client';

import { useState } from 'react';
import { TickCircle } from 'iconsax-reactjs';
import type { QuestExecutionMode } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { IllosIllustration } from '@/components/landing/illos/illos-illustration';
import { API_GATEWAY_SVG } from '@/components/landing/illos/api-gateway';
import { UPLOADS_SVG } from '@/components/landing/illos/uploads';

export function QuestModes() {
  const { t } = useT('landing');
  const [mode, setMode] = useState<QuestExecutionMode>('local');
  const isLocal = mode === 'local';
  const lineColor = isLocal ? '#22ff73' : '#5865f2';

  const label = t(`questModes.${mode}.label`);
  const tagline = t(`questModes.${mode}.tagline`);
  const diagramSummary = t(`questModes.${mode}.diagramSummary`);
  const rawPoints = t(`questModes.${mode}.points`, { returnObjects: true });
  const points = Array.isArray(rawPoints) ? (rawPoints as string[]) : [];

  return (
    <div className="grid items-start gap-10 rounded-2xl bg-[#0d0e12] p-6 sm:p-8 lg:grid-cols-[1fr_1.1fr]">
      <div>
        <button
          type="button"
          role="switch"
          aria-checked={isLocal}
          aria-label={t('questModes.local.label')}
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
          <span>{label}</span>
        </button>
        <p className="mt-2 text-xs text-white/40">{t('questModes.clickToSwitch')}</p>

        <p className="mt-6 text-lg font-semibold tracking-[-0.02em] text-white" aria-live="polite">
          {tagline}
        </p>
        <ul className="mt-5 space-y-3.5">
          {points.map((point) => (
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
        <p className="text-xs font-medium text-white/40">{t('questModes.diagramCaption')}</p>
        <IllosIllustration
          key={mode}
          svg={isLocal ? UPLOADS_SVG : API_GATEWAY_SVG}
          className="mx-auto mt-4 w-full max-w-[30rem]"
        />
        <p className="mt-6 text-sm text-white/50">{diagramSummary}</p>
      </div>
    </div>
  );
}
