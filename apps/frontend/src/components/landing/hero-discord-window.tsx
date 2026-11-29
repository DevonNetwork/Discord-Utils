import Image from 'next/image';
import { DEFAULT_LANGUAGE, LANGUAGE_METADATA, type AppLanguage } from '@discord-utils/shared';
import { DiscordMark } from '@/components/icons/ui-icons';
import { GuildTag } from '@/components/landing/guild-tag';
import { FloatIn } from '@/components/landing/motion';
import { HeroDashboardPreview } from '@/components/landing/hero-dashboard-preview';
import { getT } from '@/i18n/server';
import type { ShowcaseProfile } from '@/lib/showcase-profile';

function formatMemberSince(iso: string, language: AppLanguage): string {
  return new Intl.DateTimeFormat(LANGUAGE_METADATA[language].intlLocale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

export async function HeroDiscordWindow({
  language = DEFAULT_LANGUAGE,
  profile,
}: {
  language?: AppLanguage;
  profile: ShowcaseProfile;
}) {
  const { t } = await getT('landing', { lng: language });

  return (
    <div className="relative mx-auto w-full max-w-[40rem]" aria-hidden="true">
      <div className="overflow-hidden rounded-[14px] bg-[#121318] shadow-[0_40px_120px_-30px_rgba(88,101,242,0.3),0_24px_60px_rgba(0,0,0,0.6)] ring-1 ring-white/[0.08]">
        <div className="flex h-9 items-center gap-3 border-b border-white/[0.05] bg-[#0e0f13] px-3.5">
          <span className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-[#ff5f57]/80" />
            <span className="size-2.5 rounded-full bg-[#febc2e]/80" />
            <span className="size-2.5 rounded-full bg-[#28c840]/80" />
          </span>
          <span
            dir="ltr"
            className="mx-auto truncate rounded-[6px] bg-white/[0.05] px-3 py-0.5 font-mono text-[10.5px] text-[#949ba4]"
          >
            discord-utils / dashboard / quests
          </span>
          <span className="w-10" />
        </div>
        <div className="h-[25rem]">
          <HeroDashboardPreview />
        </div>
      </div>

      <FloatIn className="absolute -bottom-16 -left-4 hidden w-[15.5rem] overflow-hidden rounded-[10px] bg-[#232428] shadow-[0_8px_24px_rgba(0,0,0,0.45),0_24px_60px_rgba(0,0,0,0.5)] ring-1 ring-black/40 sm:block lg:-left-14">
        <div className="relative h-[60px] bg-[#5865f2]">
          {profile.bannerUrl ? (
            <Image
              src={profile.bannerUrl}
              alt=""
              fill
              unoptimized
              sizes="16rem"
              className="object-cover"
            />
          ) : null}
        </div>
        <div className="px-3.5 pb-3.5">
          <span className="relative -mt-10 block w-fit rounded-full bg-[#232428] p-[5px]">
            <Image
              src={profile.avatarUrl}
              alt=""
              width={70}
              height={70}
              unoptimized={profile.live}
              className="size-[70px] rounded-full"
            />
            {profile.decorationUrl ? (
              <Image
                src={profile.decorationUrl}
                alt=""
                width={84}
                height={84}
                unoptimized
                className="pointer-events-none absolute -inset-[2px] size-[84px] max-w-none"
              />
            ) : null}
            <span className="absolute right-1 bottom-1 size-[18px] rounded-full bg-[#23a55a] ring-[4px] ring-[#232428]" />
          </span>
          <p className="mt-2 text-[18px] leading-tight font-bold text-[#f2f3f5]">
            {profile.displayName}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#dbdee1]">
            {profile.username}
            {profile.tag ? <GuildTag tag={profile.tag} badgeUrl={profile.tagBadgeUrl} /> : null}
          </p>
          <div className="mt-3 border-t border-white/[0.06] pt-3">
            <p className="text-[11.5px] font-semibold text-[#dbdee1]">{t('heroArt.memberSince')}</p>
            <p className="mt-1 flex items-center gap-1.5 text-[12.5px] text-[#b5bac1]">
              <DiscordMark className="size-3.5 text-[#b5bac1]" />
              {formatMemberSince(profile.createdAt, language)}
            </p>
          </div>
        </div>
      </FloatIn>
    </div>
  );
}
