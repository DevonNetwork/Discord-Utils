'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ChevronRight } from 'lucide-react';
import { useT } from 'next-i18next/client';
import {
  isContainerKind,
  listCommandUsages,
  type CommandDraft,
  type OptionDraft,
} from '@/lib/discord-commands';

const APP_NAME = 'Discord Utils';
const APP_AVATAR = '/discord-utils-icon.png';

function AppAvatar({ size }: { size: number }) {
  return (
    <Image
      src={APP_AVATAR}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-full"
      style={{ width: size, height: size }}
    />
  );
}

function OptionDetails({ options }: { options: readonly OptionDraft[] }) {
  const { t } = useT('commands');
  const values = options.filter((option) => !isContainerKind(option.kind));
  if (values.length === 0) {
    return <p className="px-4 py-3 text-[12.5px] text-[#80848e]">{t('preview.noOptions')}</p>;
  }
  return (
    <ul className="space-y-0.5 p-2">
      {values.map((option) => (
        <li key={option.id} className="rounded-md px-2.5 py-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span dir="auto" className="text-[13.5px] font-semibold text-[#f2f3f5]">
              {option.name || t('option.untitled')}
            </span>
            <span className="text-[11.5px] text-[#80848e]">{t(`types.${option.kind}`)}</span>
            <span
              className={`text-[11px] font-semibold uppercase tracking-[0.02em] ${
                option.required ? 'text-[#f0b232]' : 'text-[#6d717a]'
              }`}
            >
              {option.required ? t('preview.required') : t('preview.optional')}
            </span>
          </div>
          {option.description ? (
            <p dir="auto" className="mt-0.5 text-[12.5px] text-[#b5bac1]">
              {option.description}
            </p>
          ) : null}
          {option.choices.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {option.choices.map((item) => (
                <span
                  key={item.id}
                  dir="auto"
                  className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[11.5px] text-[#dbdee1]"
                >
                  {item.name || '…'}
                </span>
              ))}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function SlashPreview({ draft }: { draft: CommandDraft }) {
  const { t } = useT('commands');
  const usages = listCommandUsages(draft);
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = usages.find((usage) => usage.id === activeId) ?? usages[0];
  if (!active) return null;

  const required = active.options.filter(
    (option) => option.required && !isContainerKind(option.kind),
  );
  const optionalCount = active.options.filter(
    (option) => !option.required && !isContainerKind(option.kind),
  ).length;

  return (
    <div className="space-y-2.5">
      <div className="overflow-hidden rounded-lg bg-[#1e1f24] shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
        <div className="flex items-center gap-2 px-3.5 pt-3 pb-1.5">
          <AppAvatar size={16} />
          <span className="text-[11.5px] font-semibold tracking-[0.02em] text-[#949ba4] uppercase">
            {APP_NAME}
          </span>
        </div>
        <ul role="listbox" aria-label={t('preview.commandsAria')} className="px-1.5 pb-1.5">
          {usages.map((usage) => {
            const selected = usage.id === active.id;
            const optionNames = usage.options
              .filter((option) => !isContainerKind(option.kind))
              .map((option) => option.name || '…');
            return (
              <li key={usage.id} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => setActiveId(usage.id)}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-start transition-colors ${
                    selected ? 'bg-[#2e2f36]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="flex min-w-0 shrink items-baseline gap-2">
                    <span dir="ltr" className="truncate text-[14px] font-semibold text-[#f2f3f5]">
                      /{usage.path.join(' ')}
                    </span>
                    {optionNames.length > 0 ? (
                      <span
                        dir="ltr"
                        className="hidden truncate text-[12.5px] text-[#80848e] sm:inline"
                      >
                        {optionNames.join(' ')}
                      </span>
                    ) : null}
                  </span>
                  <span
                    dir="auto"
                    className="ms-auto min-w-0 max-w-[55%] truncate text-end text-[12.5px] text-[#949ba4]"
                  >
                    {usage.description || t('preview.noDescription')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="rounded-lg bg-[#222327]">
        <div dir="ltr" className="flex min-h-11 flex-wrap items-center gap-1.5 px-3.5 py-2">
          <span className="text-[14.5px] text-[#f2f3f5]">/{active.path.join(' ')}</span>
          {required.map((option) => (
            <span
              key={option.id}
              className="rounded bg-[#3a3c45] px-1.5 py-0.5 text-[13px] text-[#dbdee1]"
            >
              {option.name || '…'}:
            </span>
          ))}
          {optionalCount > 0 ? (
            <span className="text-[12.5px] text-[#80848e]">
              {t('preview.optionalCount', { count: optionalCount })}
            </span>
          ) : null}
        </div>
      </div>

      <div className="rounded-lg bg-[#1e1f24]">
        <p className="px-4 pt-3 text-[11.5px] font-semibold tracking-[0.02em] text-[#949ba4] uppercase">
          {t('preview.optionsHeading')}
        </p>
        <OptionDetails options={active.options} />
      </div>
    </div>
  );
}

function ContextMenuPreview({ draft }: { draft: CommandDraft }) {
  const { t } = useT('commands');
  const items =
    draft.kind === 'user'
      ? [t('preview.menu.profile'), t('preview.menu.mention'), t('preview.menu.message')]
      : [t('preview.menu.addReaction'), t('preview.menu.reply'), t('preview.menu.copyText')];

  return (
    <div className="flex flex-wrap items-start gap-1.5">
      <div className="w-52 rounded-lg bg-[#111214] p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        {items.map((item) => (
          <p key={item} className="rounded px-2 py-1.5 text-[13.5px] text-[#b5bac1]">
            {item}
          </p>
        ))}
        <div aria-hidden="true" className="mx-1 my-1 h-px bg-white/[0.06]" />
        <p className="flex items-center justify-between rounded bg-[#5865f2] px-2 py-1.5 text-[13.5px] font-medium text-white">
          {t('preview.menu.apps')}
          <ChevronRight size={14} aria-hidden="true" className="rtl:-scale-x-100" />
        </p>
      </div>
      <div className="w-56 rounded-lg bg-[#111214] p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        <p className="flex items-center gap-2 rounded bg-white/[0.06] px-2 py-1.5">
          <AppAvatar size={18} />
          <span dir="auto" className="truncate text-[13.5px] font-medium text-[#f2f3f5]">
            {draft.name || t('preview.untitledCommand')}
          </span>
        </p>
        <p className="px-2 pt-1.5 pb-0.5 text-[11px] text-[#6d717a]">{APP_NAME}</p>
      </div>
    </div>
  );
}

export function CommandPreview({ draft }: { draft: CommandDraft }) {
  const { t } = useT('commands');
  return (
    <div className="rounded-xl bg-[#121318] p-4 sm:p-5">
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <p className="text-[12.5px] font-medium text-[#949ba4]">
          {draft.kind === 'slash'
            ? t('preview.slashCaption')
            : draft.kind === 'user'
              ? t('preview.userCaption')
              : t('preview.messageCaption')}
        </p>
      </div>
      {draft.kind === 'slash' ? (
        <SlashPreview draft={draft} />
      ) : (
        <ContextMenuPreview draft={draft} />
      )}
    </div>
  );
}
