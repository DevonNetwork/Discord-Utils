import type { ComponentType, ReactNode } from 'react';
import { Calendar, SearchNormal1, type IconProps } from 'iconsax-reactjs';
import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import { SnowflakeDemo, TimestampDemo } from '@/components/landing/tool-demos';
import { getT } from '@/i18n/server';

interface ToolStep {
  title: string;
  body: string;
}

interface ToolRowConfig {
  id: 'snowflake' | 'timestamps';
  Icon: ComponentType<IconProps>;
  demo: ReactNode;
  reverse: boolean;
}

const TOOL_ROWS: readonly ToolRowConfig[] = [
  {
    id: 'snowflake',
    Icon: SearchNormal1,
    demo: <SnowflakeDemo />,
    reverse: false,
  },
  {
    id: 'timestamps',
    Icon: Calendar,
    demo: <TimestampDemo />,
    reverse: true,
  },
];

interface ToolsShowcaseProps {
  language?: AppLanguage;
}

export async function ToolsShowcase({ language = DEFAULT_LANGUAGE }: ToolsShowcaseProps) {
  const { t } = await getT('landing', { lng: language });

  return (
    <section
      id="tools"
      aria-labelledby="tools-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <div className="mx-auto max-w-2xl text-center">
        <h2
          id="tools-heading"
          className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.12] tracking-[-0.035em]"
          style={{ textWrap: 'balance' }}
        >
          {t('tools.headingBefore')}
          <span className="text-[#5865f2]">{t('tools.headingHighlight')}</span>
        </h2>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-white/55">
          {t('tools.subtitle')}
        </p>
      </div>

      <div className="mt-20 space-y-28">
        {TOOL_ROWS.map(({ id, Icon, demo, reverse }) => {
          const rawSteps = t(`tools.${id}.steps`, { returnObjects: true });
          const steps = Array.isArray(rawSteps) ? (rawSteps as ToolStep[]) : [];

          return (
            <article
              key={id}
              aria-labelledby={`tool-${id}-title`}
              className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16"
            >
              <div className={reverse ? 'lg:order-last' : undefined}>
                <p className="flex items-center gap-2 text-sm font-medium text-[#aab1ff]">
                  <Icon size={18} variant="Bulk" color="#5865f2" aria-hidden="true" />
                  {t(`tools.${id}.eyebrow`)}
                </p>
                <h3
                  id={`tool-${id}-title`}
                  className="mt-3 text-[clamp(1.75rem,3.5vw,2.5rem)] font-semibold leading-[1.12] tracking-[-0.03em]"
                >
                  {t(`tools.${id}.titleBefore`)}
                  <span className="text-[#5865f2]">{t(`tools.${id}.titleHighlight`)}</span>
                  {t(`tools.${id}.titleAfter`)}
                </h3>
                <p className="mt-4 max-w-lg text-base leading-relaxed text-white/60">
                  {t(`tools.${id}.intro`)}
                </p>

                <ol className="mt-8 space-y-5">
                  {steps.map((step, index) => (
                    <li key={step.title} className="flex gap-4">
                      <span
                        aria-hidden="true"
                        className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[#5865f2]/15 font-mono text-xs text-[#aab1ff]"
                      >
                        {index + 1}
                      </span>
                      <div>
                        <p className="text-sm font-medium text-white">{step.title}</p>
                        <p className="mt-1 max-w-md text-sm leading-relaxed text-white/50">
                          {step.body}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div>{demo}</div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
