import type { ReactNode } from 'react';
import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import { SnowflakeDemo, TimestampDemo } from '@/components/landing/tool-demos';
import { getT } from '@/i18n/server';
import type { ShowcaseProfile } from '@/lib/showcase-profile';
import { Reveal, SplitHeading } from '@/components/landing/motion';

interface ToolRowConfig {
  id: 'snowflake' | 'timestamps';
  demo: ReactNode;
}

interface ToolsShowcaseProps {
  language?: AppLanguage;
  profile: ShowcaseProfile;
}

export async function ToolsShowcase({ language = DEFAULT_LANGUAGE, profile }: ToolsShowcaseProps) {
  const { t } = await getT('landing', { lng: language });
  const TOOL_ROWS: readonly ToolRowConfig[] = [
    { id: 'snowflake', demo: <SnowflakeDemo /> },
    {
      id: 'timestamps',
      demo: <TimestampDemo authorName={profile.displayName} authorAvatar={profile.avatarUrl} />,
    },
  ];

  return (
    <section
      id="tools"
      aria-labelledby="tools-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <Reveal className="mx-auto max-w-2xl text-center">
        <SplitHeading
          id="tools-heading"
          className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.12] tracking-[-0.035em]"
          style={{ textWrap: 'balance' }}
          parts={[
            { text: t('tools.headingBefore') },
            { text: t('tools.headingHighlight'), className: 'text-[#949ba4]' },
          ]}
        />
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-white/55">
          {t('tools.subtitle')}
        </p>
      </Reveal>

      <div className="mt-16 space-y-20">
        {TOOL_ROWS.map(({ id, demo }) => (
          <Reveal key={id}>
            <article aria-labelledby={`tool-${id}-title`}>
              <div className="mb-6 grid gap-3 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-end lg:gap-12">
                <h3
                  id={`tool-${id}-title`}
                  className="text-[clamp(1.75rem,3.5vw,2.5rem)] font-semibold leading-[1.1] tracking-[-0.03em]"
                >
                  {t(`tools.${id}.titleBefore`)}
                  <span className="text-[#949ba4]">{t(`tools.${id}.titleHighlight`)}</span>
                  {t(`tools.${id}.titleAfter`)}
                </h3>
                <p className="max-w-xl text-[15px] leading-relaxed text-white/60">
                  {t(`tools.${id}.intro`)}
                </p>
              </div>
              {demo}
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
