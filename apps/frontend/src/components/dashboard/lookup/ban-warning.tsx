'use client';

import { TriangleAlert } from 'lucide-react';
import { useT } from 'next-i18next/client';
import type { UserLookupMode } from '@discord-utils/shared';

const WARNING_KEYS = {
  basic: ['risk', 'control'],
  advanced: ['risk', 'loss'],
} as const;

export function BanWarning({ mode }: { mode: UserLookupMode }) {
  const { t } = useT('lookup');

  return (
    <div role="note" className="rounded-lg bg-[#f23f43]/[0.12] px-4 py-3.5">
      <p className="flex items-start gap-2.5 text-[14px] font-semibold leading-relaxed text-[#ffe1e2]">
        <TriangleAlert aria-hidden="true" size={17} className="mt-[3px] shrink-0 text-[#f27474]" />
        {t(`banWarning.${mode}.title`)}
      </p>
      <ul className="mt-2 list-disc space-y-1.5 ps-[43px] text-[13px] leading-relaxed text-[#ffc9ca] marker:text-[#f27474]">
        {WARNING_KEYS[mode].map((key) => (
          <li key={key}>{t(`banWarning.${mode}.${key}`)}</li>
        ))}
      </ul>
    </div>
  );
}
