'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Globe } from 'lucide-react';
import { LANGUAGE_METADATA, SUPPORTED_LANGUAGES, type AppLanguage } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { CheckGlyph } from '@/components/icons/nav-icons';
import { ChevronDownGlyph } from '@/components/dashboard/quests/quest-glyphs';
import { useSwitchLanguage } from './localized-link';

interface LanguageSwitcherProps {
  className?: string;
}

export function LanguageSwitcher({ className = '' }: LanguageSwitcherProps) {
  const { t } = useT('common');
  const { currentLanguage, isSwitching, switchLanguage } = useSwitchLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const currentMeta = LANGUAGE_METADATA[currentLanguage];

  const handleSelect = (nextLanguage: AppLanguage) => {
    setOpen(false);
    void switchLanguage(nextLanguage);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={isSwitching}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('language.choose')}
        onClick={() => setOpen((current) => !current)}
        className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-150 active:scale-[0.98] disabled:cursor-wait disabled:opacity-65 ${
          open
            ? 'border-white/25 bg-white/[0.1] text-white'
            : 'border-white/[0.1] bg-white/[0.04] text-white/80 hover:border-white/20 hover:bg-white/[0.08] hover:text-white'
        }`}
      >
        <Globe className="size-3.5 shrink-0 text-white/70" aria-hidden="true" />
        <span>{currentMeta.nativeLabel}</span>
        <ChevronDownGlyph
          className={`size-3 shrink-0 text-white/55 transition-transform duration-150 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {open ? (
        <div
          id={menuId}
          role="listbox"
          aria-label={t('language.choose')}
          className="du-popover-in absolute end-0 top-full z-50 mt-2 w-48 overflow-hidden rounded-xl border border-white/[0.1] bg-[#14151c] p-1 shadow-[0_18px_48px_rgba(0,0,0,0.72)]"
        >
          {SUPPORTED_LANGUAGES.map((code) => {
            const meta = LANGUAGE_METADATA[code];
            const selected = code === currentLanguage;
            return (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => handleSelect(code)}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs font-medium transition-colors ${
                  selected
                    ? 'bg-[#5865f2]/20 text-white'
                    : 'text-[#dbdee1] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium text-white">{meta.nativeLabel}</span>
                  <span className="text-[10.5px] text-white/45">
                    {code === 'en' ? t('language.englishSub') : t('language.arabicSub')}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <span className="font-mono text-[10px] text-white/40">{meta.shortLabel}</span>
                  {selected ? <CheckGlyph className="size-3.5 text-[#949cf7]" /> : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
