import type { ComponentType } from 'react';
import { FingerScan, Lock1, ShieldTick, TaskSquare, Timer1, type IconProps } from 'iconsax-reactjs';
import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import Image from 'next/image';
import { DiscordMark } from '@/components/icons/ui-icons';
import { getT } from '@/i18n/server';
import { Reveal, SplitHeading } from '@/components/landing/motion';

interface FeatureItem {
  key: 'officialSignIn' | 'tokensEncrypted' | 'scamAware' | 'oneAtATime' | 'alwaysFresh';
  Icon: ComponentType<IconProps>;
  span: string;
}

const FEATURES: readonly FeatureItem[] = [
  {
    key: 'officialSignIn',
    Icon: FingerScan,
    span: 'lg:col-span-3',
  },
  {
    key: 'tokensEncrypted',
    Icon: Lock1,
    span: 'lg:col-span-3',
  },
  {
    key: 'scamAware',
    Icon: ShieldTick,
    span: 'lg:col-span-2',
  },
  {
    key: 'oneAtATime',
    Icon: TaskSquare,
    span: 'lg:col-span-2',
  },
  {
    key: 'alwaysFresh',
    Icon: Timer1,
    span: 'lg:col-span-2',
  },
];

type Translate = (key: string) => string;

const QR_CELLS = Array.from({ length: 81 }, (_, index) => {
  const row = Math.floor(index / 9);
  const col = index % 9;
  const finder = (row < 3 && col < 3) || (row < 3 && col > 5) || (row > 5 && col < 3);
  return finder || (row * 7 + col * 3 + row * col) % 5 < 2;
});

function Vignette({ kind, t }: { kind: FeatureItem['key']; t: Translate }) {
  switch (kind) {
    case 'officialSignIn':
      return (
        <div className="flex items-center gap-4">
          <div className="w-56 rounded-[12px] bg-[#1a1a1e] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.5)] ring-1 ring-white/[0.06]">
            <div className="flex items-center justify-center gap-2">
              <Image
                src="/discord-utils-icon.png"
                alt=""
                width={32}
                height={32}
                className="size-8 rounded-full"
              />
              <span className="text-[#80848e]">···</span>
              <span className="flex size-8 items-center justify-center rounded-full bg-[#5865f2] text-white">
                <DiscordMark className="size-4" />
              </span>
            </div>
            <p className="mt-3 text-center text-[12px] leading-snug text-[#dbdee1]">
              {t('security.art.oauthPrompt')}
            </p>
            <span className="mt-3 block rounded-[6px] bg-[#5865f2] py-1.5 text-center text-[12px] font-semibold text-white">
              {t('security.art.authorize')}
            </span>
          </div>
          <div className="hidden grid-cols-9 gap-[2px] rounded-[10px] bg-white p-2.5 sm:grid">
            {QR_CELLS.map((on, index) => (
              <span
                key={index}
                className={`size-[7px] rounded-[1px] ${on ? 'bg-[#111216]' : 'bg-white'}`}
              />
            ))}
          </div>
        </div>
      );
    case 'tokensEncrypted':
      return (
        <div dir="ltr" className="flex w-full max-w-sm flex-col gap-2.5 font-mono text-[12px]">
          <span className="w-fit rounded-[8px] bg-[#1a1a1e] px-3 py-2 text-[#b5bac1] ring-1 ring-white/[0.06]">
            token: <span className="text-[#f2f3f5]">MTA4N••••••••••••••••</span>
          </span>
          <span className="flex items-center gap-2 ps-6 text-[11px] text-[#949cf7]">
            <span className="h-6 w-px bg-[#5865f2]/50" />
            AES-256-GCM
          </span>
          <span className="w-fit rounded-[8px] bg-[#5865f2]/10 px-3 py-2 break-all text-[#c9cdfb] ring-1 ring-[#5865f2]/30">
            9f3ac1e07b44d2a8e6…c71e05
          </span>
        </div>
      );
    case 'scamAware':
      return (
        <div className="w-full max-w-xs rounded-[12px] bg-[#1a1a1e] p-3.5 shadow-[0_16px_40px_rgba(0,0,0,0.5)] ring-1 ring-[#f23f43]/30">
          <div className="flex gap-2.5">
            <span className="size-8 shrink-0 rounded-full bg-[linear-gradient(135deg,#80848e,#2b2d31)]" />
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-[#f2f3f5]">
                {t('security.art.scamName')}
              </p>
              <p className="mt-0.5 text-[12.5px] leading-snug text-[#dbdee1]">
                {t('security.art.scamMessage')}
              </p>
            </div>
          </div>
          <p className="mt-3 rounded-[8px] bg-[#f23f43]/12 px-2.5 py-1.5 text-[11.5px] font-medium text-[#ffb3b5]">
            {t('security.art.scamWarning')}
          </p>
        </div>
      );
    case 'oneAtATime':
      return (
        <div className="w-full max-w-xs space-y-2.5">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="flex items-center gap-2">
              <span className="w-10 shrink-0 font-mono text-[10.5px] text-[#80848e]">
                #{index + 1}
              </span>
              <div className="relative h-3 flex-1">
                <span
                  className={`absolute top-0 h-3 rounded-full ${index === 3 ? 'bg-white/[0.08]' : index === 2 ? 'bg-[#5865f2]' : 'bg-[#23a55a]'}`}
                  style={{ left: `${index * 24}%`, width: '20%' }}
                />
                {index < 3 ? (
                  <span
                    className="absolute top-1/2 h-px -translate-y-1/2 border-t border-dashed border-white/25"
                    style={{ left: `${index * 24 + 20}%`, width: '4%' }}
                  />
                ) : null}
              </div>
            </div>
          ))}
          <p className="ps-12 text-[11px] text-[#949ba4]">{t('security.art.cooldown')}</p>
        </div>
      );
    case 'alwaysFresh':
      return (
        <ul className="w-full max-w-xs space-y-1.5">
          {(['live1', 'live2', 'expired'] as const).map((item) => (
            <li
              key={item}
              className={`flex items-center justify-between gap-3 rounded-[8px] px-3 py-2 text-[12px] ${
                item === 'expired'
                  ? 'bg-white/[0.02] text-[#80848e] line-through'
                  : 'bg-[#1a1a1e] text-[#dbdee1] ring-1 ring-white/[0.05]'
              }`}
            >
              {t(`security.art.${item}`)}
              <span
                className={`rounded-full px-1.5 py-px text-[10px] font-semibold no-underline ${
                  item === 'expired'
                    ? 'bg-[#f23f43]/15 text-[#ffb3b5]'
                    : 'bg-[#23a55a]/15 text-[#7ee2a8]'
                }`}
              >
                {item === 'expired' ? t('security.art.hidden') : t('security.art.live')}
              </span>
            </li>
          ))}
        </ul>
      );
  }
}

interface ProtectionSectionProps {
  language?: AppLanguage;
}

export async function ProtectionSection({ language = DEFAULT_LANGUAGE }: ProtectionSectionProps) {
  const { t } = await getT('landing', { lng: language });

  return (
    <section
      id="security"
      aria-labelledby="protection-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <Reveal className="mx-auto max-w-2xl text-center">
        <SplitHeading
          id="protection-heading"
          className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.12] tracking-[-0.035em]"
          style={{ textWrap: 'balance' }}
          parts={[
            { text: t('security.headingBefore') },
            { text: t('security.headingHighlight'), className: 'text-[#949ba4]' },
          ]}
        />
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-white/55">
          {t('security.subtitle')}
        </p>
      </Reveal>

      <div className="mt-16 grid gap-x-10 gap-y-16 sm:grid-cols-2 lg:grid-cols-6">
        {FEATURES.map(({ key, Icon, span }, index) => (
          <Reveal key={key} className={span} delay={(index < 2 ? index : index - 2) * 0.18}>
            <article className="flex flex-col">
              <div
                aria-hidden="true"
                className="flex h-56 items-center justify-center overflow-hidden rounded-2xl bg-[radial-gradient(120%_90%_at_50%_0%,#16182a_0%,#0d0e12_60%)] p-5 ring-1 ring-white/[0.05]"
              >
                <Vignette kind={key} t={(path) => t(path)} />
              </div>
              <div className="mt-6 flex items-center gap-2.5">
                <Icon size={22} color="#5865f2" variant="Bulk" aria-hidden="true" />
                <h3 className="text-lg font-semibold tracking-[-0.02em]">
                  {t(`security.features.${key}.title`)}
                </h3>
              </div>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-white/55">
                {t(`security.features.${key}.body`)}
              </p>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
