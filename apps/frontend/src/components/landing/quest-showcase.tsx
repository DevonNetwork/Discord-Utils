import { ArrowRight } from 'iconsax-reactjs';
import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import { AuthLink } from '@/components/auth-link';
import { QuestModes } from '@/components/landing/quest-modes';
import { QuestsPreview } from '@/components/landing/quests-preview';
import { getT } from '@/i18n/server';
import { Reveal, SplitHeading } from '@/components/landing/motion';

interface QuestShowcaseProps {
  language?: AppLanguage;
}

export async function QuestShowcase({ language = DEFAULT_LANGUAGE }: QuestShowcaseProps) {
  const { t } = await getT('landing', { lng: language });

  return (
    <section
      id="quests"
      aria-labelledby="quest-showcase-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <Reveal className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-xl">
          <SplitHeading
            id="quest-showcase-heading"
            className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.12] tracking-[-0.035em]"
            style={{ textWrap: 'balance' }}
            parts={[
              { text: t('quests.headingBefore') },
              { text: t('quests.headingHighlight'), className: 'text-[#949ba4]' },
            ]}
          />
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/55">
            {t('quests.subtitle')}
          </p>
        </div>
        <AuthLink
          className="du-btn du-btn-neutral du-btn-lg shrink-0"
          signedInHref="/dashboard/quests"
          signedOut={
            <>
              <span>{t('quests.openQuests')}</span>
              <ArrowRight size={16} aria-hidden="true" className="rtl:rotate-180" />
            </>
          }
          signedIn={
            <>
              <span>{t('quests.openQuests')}</span>
              <ArrowRight size={16} aria-hidden="true" className="rtl:rotate-180" />
            </>
          }
        />
      </Reveal>

      <div className="mt-12">
        <QuestsPreview />
      </div>

      <Reveal className="mt-20">
        <h3 className="text-2xl font-semibold tracking-[-0.03em]">
          {t('quests.modesHeadingBefore')}
          <span className="text-[#949ba4]">{t('quests.modesHeadingHighlight')}</span>
        </h3>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-white/55">
          {t('quests.modesSubtitle')}
        </p>
        <div className="mt-8">
          <QuestModes />
        </div>
      </Reveal>
    </section>
  );
}
