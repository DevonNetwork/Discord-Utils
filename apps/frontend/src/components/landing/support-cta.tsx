import Image from 'next/image';
import { MessageQuestion } from 'iconsax-reactjs';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_METADATA,
  type AppLanguage,
  type InvitePreview,
} from '@discord-utils/shared';
import { DiscordMark } from '@/components/icons/ui-icons';
import { getT } from '@/i18n/server';
import { fetchInvitePreview } from '@/lib/discord-invite';
import { SUPPORT_INVITE_CODE, SUPPORT_SERVER_URL } from '@/lib/site-links';
import { Reveal, SplitHeading } from '@/components/landing/motion';

interface SupportCtaProps {
  language?: AppLanguage;
}

type Translate = (key: string, options?: Record<string, string>) => string;

function InviteCard({
  invite,
  t,
  language,
}: {
  invite: InvitePreview | null;
  t: Translate;
  language: AppLanguage;
}) {
  const locale = LANGUAGE_METADATA[language].intlLocale;
  const count = new Intl.NumberFormat(locale);
  const established = invite
    ? new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(invite.createdAt),
      )
    : null;
  const name = invite?.name ?? 'Discord Utils';

  return (
    <div className="mx-auto w-full max-w-[22rem]">
      <article className="overflow-hidden rounded-[14px] bg-[#1a1a1e] shadow-[0_30px_70px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.07]">
        <div className="relative h-[5.5rem] bg-[linear-gradient(120deg,#1d3a8a,#3b82f6)]">
          {invite?.bannerUrl ? (
            <Image
              src={invite.bannerUrl}
              alt=""
              fill
              unoptimized
              sizes="22rem"
              className="object-cover"
            />
          ) : null}
        </div>
        <div className="px-4 pb-4">
          <div className="relative -mt-9 w-fit rounded-[22px] bg-[#1a1a1e] p-1.5">
            <Image
              src={invite?.iconUrl ?? '/discord-utils-icon.png'}
              alt=""
              width={64}
              height={64}
              unoptimized={Boolean(invite?.iconUrl)}
              className="size-16 rounded-[18px] bg-[#111216]"
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h3 className="truncate text-[17px] font-bold text-[#f2f3f5]">{name}</h3>
            {invite?.tag ? (
              <span className="inline-flex items-center gap-1 rounded-[5px] bg-white/[0.08] px-1.5 py-0.5 text-[11.5px] font-semibold text-[#f2f3f5]">
                {invite.tagBadgeUrl ? (
                  <Image
                    src={invite.tagBadgeUrl}
                    alt=""
                    width={14}
                    height={14}
                    unoptimized
                    className="size-3.5"
                  />
                ) : null}
                {invite.tag}
              </span>
            ) : null}
          </div>
          {invite ? (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-[#b5bac1]">
              {invite.onlineCount !== null ? (
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[#23a55a]" />
                  {t('support.online', { value: count.format(invite.onlineCount) })}
                </span>
              ) : null}
              {invite.memberCount !== null ? (
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[#80848e]" />
                  {t('support.members', { value: count.format(invite.memberCount) })}
                </span>
              ) : null}
            </p>
          ) : null}
          {established ? (
            <p className="mt-0.5 text-[12.5px] text-[#949ba4]">
              {t('support.established', { date: established })}
            </p>
          ) : null}
          {invite?.description ? (
            <p dir="auto" className="mt-2.5 line-clamp-2 text-[13.5px] leading-snug text-[#dbdee1]">
              {invite.description}
            </p>
          ) : null}
          <a
            href={SUPPORT_SERVER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 flex h-10 items-center justify-center gap-2 rounded-[8px] bg-[#248046] text-[14px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#1a6334] active:scale-[0.98]"
          >
            <DiscordMark className="size-4" />
            {t('support.goToServer')}
          </a>
        </div>
      </article>
    </div>
  );
}

export async function SupportCta({ language = DEFAULT_LANGUAGE }: SupportCtaProps) {
  const [{ t }, invite] = await Promise.all([
    getT('landing', { lng: language }),
    fetchInvitePreview(SUPPORT_INVITE_CODE),
  ]);

  return (
    <section
      id="support"
      aria-labelledby="support-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <Reveal className="grid items-center gap-10 rounded-2xl bg-[radial-gradient(120%_120%_at_100%_0%,#1b1f4a_0%,#0d0e12_55%)] p-8 ring-1 ring-white/[0.05] sm:p-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div>
          <SplitHeading
            id="support-heading"
            className="text-[clamp(1.75rem,4vw,2.5rem)] font-semibold leading-[1.1] tracking-[-0.03em]"
            style={{ textWrap: 'balance' }}
            parts={[
              { text: t('support.headingBefore') },
              { text: t('support.headingHighlight'), className: 'text-[#949ba4]' },
            ]}
          />
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/60">
            {t('support.subtitle')}
          </p>
          <a href="#builders" className="du-btn du-btn-neutral du-btn-lg mt-8">
            <MessageQuestion size={16} variant="Bulk" aria-hidden="true" />
            <span>{t('support.tryTools')}</span>
          </a>
        </div>

        <InviteCard
          invite={invite}
          t={(key, options) => (options ? t(key, options) : t(key))}
          language={language}
        />
      </Reveal>
    </section>
  );
}
