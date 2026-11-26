'use client';

import { useT } from 'next-i18next/client';
import { DiscordMark } from '@/components/icons/ui-icons';
import type { LoginFlowState } from './login-config';

interface OAuthStagePreviewProps {
  flowState: LoginFlowState;
  onApprove: () => void;
  onCancel: () => void;
}

export function OAuthStagePreview({ flowState, onApprove, onCancel }: OAuthStagePreviewProps) {
  return (
    <div className="du-ray-stage flex flex-1 items-center justify-center p-10 lg:p-14">
      {flowState === 'idle' ? (
        <DiscordEmblemStage />
      ) : (
        <div className="du-stage-window du-fade-in relative z-10 w-full max-w-md overflow-hidden rounded-xl">
          <ConsentCard
            isRedirecting={flowState === 'redirecting'}
            onApprove={onApprove}
            onCancel={onCancel}
          />
        </div>
      )}
    </div>
  );
}

function DiscordEmblemStage() {
  return (
    <div className="relative z-10 flex items-center justify-center" aria-hidden="true">
      <div className="pointer-events-none absolute h-56 w-56 rounded-[44px] border border-white/[0.08]" />
      <div className="pointer-events-none absolute h-40 w-40 rounded-[34px] border border-white/[0.12]" />
      <div className="flex h-32 w-32 items-center justify-center rounded-[26px] border border-white/20 bg-[#111111]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_24px_64px_rgba(10,4,28,0.65)] backdrop-blur-xl">
        <DiscordMark className="h-12 w-14 text-white drop-shadow-[0_0_20px_rgba(179,154,255,0.45)]" />
      </div>
    </div>
  );
}

interface ConsentCardProps {
  isRedirecting: boolean;
  onApprove: () => void;
  onCancel: () => void;
}

export function ConsentCard({ isRedirecting, onApprove, onCancel }: ConsentCardProps) {
  const { t } = useT('login');

  return (
    <div className="space-y-6 p-6" aria-live="polite">
      <div className="flex items-center gap-3.5">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#5865f2]/20">
          <DiscordMark className="h-5 w-6 text-[#7d88ff]" />
        </span>
        <div>
          <p className="text-base font-medium text-white">{t('consent.title')}</p>
          <p className="text-xs text-[#867e8e]">{t('consent.subtitle')}</p>
        </div>
      </div>

      <p className="rounded-lg border border-white/10 bg-white/[0.03] p-4 text-sm leading-relaxed text-[#d4d0dc]">
        {t('consent.body')}
      </p>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onApprove}
          disabled={isRedirecting}
          className="flex-1 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-[#16171d] transition hover:bg-[#e5e4e7] active:scale-[0.98] disabled:cursor-wait disabled:opacity-70"
        >
          {isRedirecting ? t('consent.redirecting') : t('consent.approve')}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isRedirecting}
          className="rounded-lg border border-[#3b3440] px-4 py-2.5 text-sm font-medium text-white transition hover:border-white/50 active:scale-[0.98] disabled:opacity-50"
        >
          {t('consent.cancel')}
        </button>
      </div>
    </div>
  );
}
