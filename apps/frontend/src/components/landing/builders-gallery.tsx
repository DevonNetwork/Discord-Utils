import Image from 'next/image';
import type { ReactNode } from 'react';
import { ArrowRight2 } from 'iconsax-reactjs';
import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import { LocalizedLink } from '@/components/i18n/localized-link';
import { StaticPreview } from '@/components/landing/static-preview';
import { getT } from '@/i18n/server';
import { Reveal, SplitHeading, Stagger, StaggerItem } from '@/components/landing/motion';

type Translate = (key: string) => string;

function BotLine({ name, badge, time }: { name: string; badge: string; time: string }) {
  return (
    <p className="flex items-center gap-1.5 text-[13px]">
      <span className="font-semibold text-[#f2f3f5]">{name}</span>
      <span className="rounded-[3px] bg-[#5865f2] px-1 text-[9.5px] leading-4 font-semibold text-white">
        {badge}
      </span>
      <span className="text-[11px] text-[#80848e]">{time}</span>
    </p>
  );
}

function Tile({
  href,
  title,
  body,
  cta,
  className,
  children,
}: {
  href: string;
  title: string;
  body: string;
  cta: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <LocalizedLink
      href={href}
      className={`group flex flex-col overflow-hidden rounded-[20px] bg-[#0f1014] ring-1 ring-white/[0.06] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-[0_24px_60px_rgba(0,0,0,0.5)] hover:ring-white/[0.12] motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${className}`}
    >
      <div
        aria-hidden="true"
        className="relative flex flex-1 overflow-hidden bg-[radial-gradient(rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:16px_16px]"
      >
        <StaticPreview className="flex flex-1 items-center justify-center p-4 sm:p-8">
          {children}
        </StaticPreview>
      </div>
      <div className="flex items-end justify-between gap-4 border-t border-white/[0.05] px-6 py-5">
        <div className="min-w-0">
          <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-white">{title}</h3>
          <p className="mt-1 text-[13.5px] leading-relaxed text-[#949ba4]">{body}</p>
        </div>
        <span className="flex shrink-0 items-center gap-1 text-[13px] font-medium text-[#aab1ff]">
          {cta}
          <ArrowRight2
            size={14}
            aria-hidden="true"
            className="transition-transform duration-200 group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
          />
        </span>
      </div>
    </LocalizedLink>
  );
}

function EmbedArt({ t }: { t: Translate }) {
  return (
    <div
      dir="ltr"
      className="w-full max-w-[30rem] rounded-[12px] bg-[#1a1a1e] p-4 text-left shadow-[0_24px_60px_rgba(0,0,0,0.5)] ring-1 ring-white/[0.06]"
    >
      <div className="flex gap-3">
        <Image
          src="/discord-utils-icon.png"
          alt=""
          width={40}
          height={40}
          className="size-10 rounded-full"
        />
        <div className="min-w-0 flex-1">
          <BotLine name="Discord Utils" badge="APP" time={t('art.time')} />
          <p className="mt-0.5 text-[14px] text-[#dbdee1]">{t('art.embedContent')}</p>
          <div className="mt-2 grid grid-cols-[4px_minmax(0,1fr)] overflow-hidden rounded-[6px] bg-[#111216]">
            <span className="bg-[#5865f2]" />
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 p-3.5">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-[#f2f3f5]">Discord Utils</p>
                <p className="mt-1 text-[15px] font-semibold text-[#00a8fc]">
                  {t('art.embedTitle')}
                </p>
                <p className="mt-1 text-[13px] leading-snug text-[#dbdee1]">{t('art.embedBody')}</p>
                <div className="mt-3 grid grid-cols-2 gap-3 text-[12.5px]">
                  <div>
                    <p className="font-semibold text-[#f2f3f5]">{t('art.fieldAdded')}</p>
                    <p className="text-[#dbdee1]">{t('art.fieldAddedValue')}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#f2f3f5]">{t('art.fieldFixed')}</p>
                    <p className="text-[#dbdee1]">{t('art.fieldFixedValue')}</p>
                  </div>
                </div>
              </div>
              <Image
                src="/discord-utils-icon.png"
                alt=""
                width={56}
                height={56}
                className="hidden size-14 rounded-[6px] sm:block"
              />
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            <span className="rounded-[6px] bg-[#248046] px-3 py-1.5 text-[12.5px] font-medium text-white">
              {t('art.buttonPrimary')}
            </span>
            <span className="rounded-[6px] bg-[#4e5058] px-3 py-1.5 text-[12.5px] font-medium text-white">
              {t('art.buttonSecondary')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function CommandArt({ t }: { t: Translate }) {
  const rows = [
    { name: '/giveaway', desc: t('art.cmdGiveaway'), active: true },
    { name: '/poll', desc: t('art.cmdPoll') },
    { name: '/ticket', desc: t('art.cmdTicket') },
  ];
  return (
    <div dir="ltr" className="w-full max-w-[24rem] text-left">
      <div className="rounded-t-[12px] bg-[#1a1a1e] p-2 ring-1 ring-white/[0.06]">
        <p className="px-2 pt-1 pb-2 text-[10.5px] font-semibold tracking-[0.04em] text-[#949ba4] uppercase">
          {t('art.cmdHeader')}
        </p>
        {rows.map((row) => (
          <div
            key={row.name}
            className={`flex items-center gap-2.5 rounded-[8px] px-2 py-2 ${row.active ? 'bg-[#24252e]' : ''}`}
          >
            <Image
              src="/discord-utils-icon.png"
              alt=""
              width={24}
              height={24}
              className="size-6 rounded-full"
            />
            <span className="font-mono text-[13px] text-[#f2f3f5]">{row.name}</span>
            <span className="truncate text-[12px] text-[#949ba4]">{row.desc}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1.5 rounded-b-[12px] bg-[#222327] px-3.5 py-3 font-mono text-[13px] ring-1 ring-white/[0.06]">
        <span className="text-[#f2f3f5]">/giveaway</span>
        <span className="rounded-[4px] bg-[#5865f2]/25 px-1.5 text-[#c9cdfb]">prize:</span>
        <span className="text-[#dbdee1]">Nitro</span>
        <span className="rounded-[4px] bg-white/[0.08] px-1.5 text-[#b5bac1]">winners:</span>
        <span className="du-caret h-4 w-px bg-white" />
      </div>
    </div>
  );
}

function WebhookArt({ t }: { t: Translate }) {
  return (
    <div
      dir="ltr"
      className="w-full max-w-[22rem] rounded-[12px] bg-[#1a1a1e] p-3.5 text-left ring-1 ring-white/[0.06]"
    >
      <div className="flex gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#23a55a] text-[15px] font-bold text-white">
          D
        </span>
        <div className="min-w-0 flex-1">
          <BotLine name={t('art.webhookName')} badge="APP" time={t('art.time')} />
          <div className="mt-1.5 grid grid-cols-[4px_minmax(0,1fr)] overflow-hidden rounded-[6px] bg-[#111216]">
            <span className="bg-[#23a55a]" />
            <div className="p-3">
              <p className="text-[13.5px] font-semibold text-[#f2f3f5]">{t('art.webhookTitle')}</p>
              <p className="mt-1 font-mono text-[11.5px] text-[#b5bac1]">main · a1f9c2e · 42s</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AnsiArt({ t }: { t: Translate }) {
  return (
    <div className="w-full max-w-[22rem] rounded-[12px] bg-[#1a1a1e] p-3.5 ring-1 ring-white/[0.06]">
      <pre
        dir="ltr"
        className="overflow-hidden rounded-[6px] bg-[#111116] p-3 text-left font-mono text-[12.5px] leading-relaxed"
      >
        <span className="text-[#859900]">{t('art.ansiOnline')}</span>
        {'  '}
        <span className="text-[#93a1a1]">{t('art.ansiPlayers')}</span>
        {'\n'}
        <span className="font-bold text-[#b58900]">{t('art.ansiWarn')}</span>{' '}
        <span className="text-[#dbdee1]">{t('art.ansiRestart')}</span>
        {'\n'}
        <span className="bg-[#cb4b16] px-1 text-white">{t('art.ansiError')}</span>{' '}
        <span className="text-[#dc322f] underline">{t('art.ansiMissing')}</span>
      </pre>
    </div>
  );
}

function PermissionsArt({ t }: { t: Translate }) {
  const flags = [
    { key: 'permManageMessages', on: true },
    { key: 'permEmbedLinks', on: true },
    { key: 'permMentionEveryone', on: false },
    { key: 'permAdministrator', on: false },
  ];
  return (
    <div className="w-full max-w-[22rem] space-y-1.5">
      {flags.map((flag) => (
        <div
          key={flag.key}
          className="flex items-center justify-between rounded-[10px] bg-[#1a1a1e] px-3.5 py-2.5 ring-1 ring-white/[0.05]"
        >
          <span className="text-[13px] text-[#dbdee1]">{t(`art.${flag.key}`)}</span>
          <span
            className={`flex h-5 w-9 items-center rounded-full p-0.5 ${flag.on ? 'justify-end bg-[#23a55a]' : 'justify-start bg-[#4e5058]'}`}
          >
            <span className="size-4 rounded-full bg-white" />
          </span>
        </div>
      ))}
      <p dir="ltr" className="pt-1 text-center font-mono text-[12px] text-[#aab1ff]">
        permissions=24576
      </p>
    </div>
  );
}

export async function BuildersGallery({ language = DEFAULT_LANGUAGE }: { language?: AppLanguage }) {
  const { t: tLanding } = await getT('landing', { lng: language });
  const t: Translate = (key) => tLanding(`buildersGallery.${key}`);

  return (
    <section
      id="builders"
      aria-labelledby="builders-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <Reveal className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-xl">
          <SplitHeading
            id="builders-heading"
            className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.08] tracking-[-0.035em]"
            style={{ textWrap: 'balance' }}
            parts={[
              { text: t('headingBefore') },
              { text: t('headingAfter'), className: 'text-[#949ba4]' },
            ]}
          />
          <p className="mt-4 max-w-lg text-base leading-relaxed text-white/60">{t('subtitle')}</p>
        </div>
      </Reveal>

      <Stagger gap={0.09} className="mt-12 grid gap-5 lg:grid-cols-12">
        <StaggerItem lift className="lg:col-span-7 lg:min-h-[30rem]">
          <Tile
            href="/dashboard/embed-builder"
            title={t('embed.title')}
            body={t('embed.body')}
            cta={t('open')}
            className="h-full"
          >
            <EmbedArt t={t} />
          </Tile>
        </StaggerItem>
        <StaggerItem lift className="lg:col-span-5">
          <Tile
            href="/dashboard/commands"
            title={t('commands.title')}
            body={t('commands.body')}
            cta={t('open')}
            className="h-full"
          >
            <CommandArt t={t} />
          </Tile>
        </StaggerItem>
        <StaggerItem lift className="lg:col-span-4">
          <Tile
            href="/dashboard/webhooks"
            title={t('webhooks.title')}
            body={t('webhooks.body')}
            cta={t('open')}
            className="h-full"
          >
            <WebhookArt t={t} />
          </Tile>
        </StaggerItem>
        <StaggerItem lift className="lg:col-span-4">
          <Tile
            href="/dashboard/markdown"
            title={t('markdown.title')}
            body={t('markdown.body')}
            cta={t('open')}
            className="h-full"
          >
            <AnsiArt t={t} />
          </Tile>
        </StaggerItem>
        <StaggerItem lift className="lg:col-span-4">
          <Tile
            href="/dashboard/permissions"
            title={t('permissions.title')}
            body={t('permissions.body')}
            cta={t('open')}
            className="h-full"
          >
            <PermissionsArt t={t} />
          </Tile>
        </StaggerItem>
      </Stagger>
    </section>
  );
}
