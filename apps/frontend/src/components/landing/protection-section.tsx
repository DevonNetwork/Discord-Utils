import type { ComponentType } from 'react';
import { FingerScan, Lock1, ShieldTick, TaskSquare, Timer1, type IconProps } from 'iconsax-reactjs';
import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import { IllosIllustration } from '@/components/landing/illos/illos-illustration';
import { CRON_SVG } from '@/components/landing/illos/cron';
import { ENCRYPTION_SVG } from '@/components/landing/illos/encryption';
import { FIREWALL_SVG } from '@/components/landing/illos/firewall';
import { QUEUE_SVG } from '@/components/landing/illos/queue';
import { TWO_FACTOR_SVG } from '@/components/landing/illos/two-factor';
import { getT } from '@/i18n/server';

interface FeatureItem {
  key: 'officialSignIn' | 'tokensEncrypted' | 'scamAware' | 'oneAtATime' | 'alwaysFresh';
  svg: string;
  Icon: ComponentType<IconProps>;
  span: string;
}

const FEATURES: readonly FeatureItem[] = [
  {
    key: 'officialSignIn',
    svg: TWO_FACTOR_SVG,
    Icon: FingerScan,
    span: 'lg:col-span-3',
  },
  {
    key: 'tokensEncrypted',
    svg: ENCRYPTION_SVG,
    Icon: Lock1,
    span: 'lg:col-span-3',
  },
  {
    key: 'scamAware',
    svg: FIREWALL_SVG,
    Icon: ShieldTick,
    span: 'lg:col-span-2',
  },
  {
    key: 'oneAtATime',
    svg: QUEUE_SVG,
    Icon: TaskSquare,
    span: 'lg:col-span-2',
  },
  {
    key: 'alwaysFresh',
    svg: CRON_SVG,
    Icon: Timer1,
    span: 'lg:col-span-2',
  },
];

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
      <div className="mx-auto max-w-2xl text-center">
        <h2
          id="protection-heading"
          className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.12] tracking-[-0.035em]"
          style={{ textWrap: 'balance' }}
        >
          {t('security.headingBefore')}
          <span className="text-[#5865f2]">{t('security.headingHighlight')}</span>
        </h2>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-white/55">
          {t('security.subtitle')}
        </p>
      </div>

      <div className="mt-16 grid gap-x-10 gap-y-16 sm:grid-cols-2 lg:grid-cols-6">
        {FEATURES.map(({ key, svg, Icon, span }) => (
          <article key={key} className={`flex flex-col ${span}`}>
            <IllosIllustration svg={svg} className="mx-auto w-full max-w-[34rem]" />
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
        ))}
      </div>
    </section>
  );
}
