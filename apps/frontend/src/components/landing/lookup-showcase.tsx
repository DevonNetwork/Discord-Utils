import { SearchNormal1 } from 'iconsax-reactjs';
import { Lock } from 'lucide-react';
import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import { Details, ProfileCard } from '@/components/dashboard/lookup/user-lookup';
import { LocalizedLink } from '@/components/i18n/localized-link';
import { StaticPreview } from '@/components/landing/static-preview';
import { getT } from '@/i18n/server';
import type { ShowcaseProfile } from '@/lib/showcase-profile';
import { Reveal, SplitHeading, WipeReveal } from '@/components/landing/motion';

export async function LookupShowcase({
  language = DEFAULT_LANGUAGE,
  profile,
}: {
  language?: AppLanguage;
  profile: ShowcaseProfile;
}) {
  const [{ t }, { t: tLookup }] = await Promise.all([
    getT('landing', { lng: language }),
    getT('lookup', { lng: language }),
  ]);
  const result = profile.lookup;

  return (
    <section
      id="lookup"
      aria-labelledby="lookup-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <Reveal className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-xl">
          <SplitHeading
            id="lookup-heading"
            className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.08] tracking-[-0.035em]"
            style={{ textWrap: 'balance' }}
            parts={[
              { text: t('lookupShowcase.headingBefore') },
              { text: t('lookupShowcase.headingAfter'), className: 'text-[#949ba4]' },
            ]}
          />
          <p className="mt-4 max-w-lg text-base leading-relaxed text-white/60">
            {t('lookupShowcase.subtitle')}
          </p>
        </div>
        <LocalizedLink href="/dashboard/lookup" className="du-btn du-btn-neutral du-btn-lg">
          {t('lookupShowcase.cta')}
        </LocalizedLink>
      </Reveal>

      {result ? (
        <WipeReveal>
          <StaticPreview className="mt-12 space-y-6 rounded-[24px] bg-[#16171d] p-4 ring-1 ring-white/[0.06] sm:p-6">
            <div className="mb-20 flex flex-col gap-3 rounded-xl bg-[#121318] p-4 sm:flex-row sm:items-center">
              <span className="inline-flex w-fit shrink-0 rounded-lg bg-[#19191d] p-1 text-[12.5px] font-medium">
                <span className="rounded-md bg-[#24252e] px-3 py-1.5 text-white">
                  {tLookup('modes.basic')}
                </span>
                <span
                  tabIndex={0}
                  aria-disabled="true"
                  aria-describedby="landing-advanced-locked"
                  className="relative flex cursor-not-allowed items-center gap-1.5 rounded-md px-3 py-1.5 text-[#6d6f78] outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2]"
                >
                  <Lock size={12} aria-hidden="true" />
                  {tLookup('modes.advanced')}
                  <span
                    id="landing-advanced-locked"
                    role="tooltip"
                    className="pointer-events-none absolute top-full start-0 z-20 mt-3 w-72 rounded-[8px] bg-[#0c0d10] px-3 py-2 text-[12px] leading-snug font-normal text-[#dbdee1] shadow-[0_12px_32px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.08] before:absolute before:-top-1 before:start-5 before:size-2 before:rotate-45 before:bg-[#0c0d10] before:ring-1 before:ring-white/[0.08] before:[clip-path:polygon(0_0,100%_0,0_100%)]"
                  >
                    {t('lookupShowcase.advancedLocked')}
                  </span>
                </span>
              </span>
              <span
                aria-hidden="true"
                className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-md bg-[#19191d] px-3.5"
              >
                <SearchNormal1 size={15} className="shrink-0 text-[#80848e]" />
                <span dir="ltr" className="truncate font-mono text-[13.5px] text-white">
                  {result.user.id}
                </span>
              </span>
              <span aria-hidden="true" className="du-btn du-btn-primary h-10 px-5 text-[13.5px]">
                {tLookup('submit')}
              </span>
            </div>
            <ProfileCard result={result} downloadable={false} />
            <Details result={result} />
          </StaticPreview>
        </WipeReveal>
      ) : null}
    </section>
  );
}
