'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useT } from 'next-i18next/client';
import type { SavedBot } from '@discord-utils/shared';
import { ApiClientError, deleteSavedBotToken } from '@/lib/api-client';

export function SavedBotRow({
  bot,
  onReplace,
  onRemoved,
}: {
  bot: SavedBot;
  onReplace: () => void;
  onRemoved: () => void;
}) {
  const { t } = useT('lookup');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setError(null);
    try {
      await deleteSavedBotToken();
      onRemoved();
    } catch (caught: unknown) {
      setError(caught instanceof ApiClientError ? caught.message : t('errors.offline'));
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-[#19191d] px-3.5 py-3">
        <Image
          src={bot.avatarUrl}
          alt=""
          width={36}
          height={36}
          unoptimized
          className="size-9 rounded-full"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium text-[#f2f3f5]">{bot.username}</p>
          <p className="text-[12.5px] text-[#949ba4]">{t('botToken.savedNote')}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={onReplace}
            className="du-btn du-btn-neutral"
          >
            {t('botToken.replace')}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => void remove()}
            className="du-btn du-btn-danger"
          >
            {t('botToken.remove')}
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-[12.5px] leading-snug text-[#f8a5a7]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
