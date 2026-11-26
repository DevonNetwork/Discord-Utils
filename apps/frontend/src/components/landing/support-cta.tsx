import { MessageQuestion } from 'iconsax-reactjs';
import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import { DiscordMark } from '@/components/icons/ui-icons';
import { getT } from '@/i18n/server';
import { SUPPORT_SERVER_LABEL, SUPPORT_SERVER_URL } from '@/lib/site-links';

interface SupportCtaProps {
  language?: AppLanguage;
}

export async function SupportCta({ language = DEFAULT_LANGUAGE }: SupportCtaProps) {
  const { t } = await getT('landing', { lng: language });

  return (
    <section
      id="support"
      aria-labelledby="support-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <div className="rounded-2xl bg-[#0d0e12] px-6 py-14 text-center sm:px-12">
        <h2
          id="support-heading"
          className="text-[clamp(1.75rem,4vw,2.5rem)] font-semibold leading-[1.12] tracking-[-0.03em]"
          style={{ textWrap: 'balance' }}
        >
          {t('support.headingBefore')}
          <span className="text-[#5865f2]">{t('support.headingHighlight')}</span>
        </h2>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-white/55">
          {t('support.subtitle')}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a
            href={SUPPORT_SERVER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="du-btn du-btn-primary du-btn-lg"
          >
            <DiscordMark className="size-4" />
            <span>{t('support.joinServer', { label: SUPPORT_SERVER_LABEL })}</span>
          </a>
          <a href="#builders" className="du-btn du-btn-neutral du-btn-lg">
            <MessageQuestion size={16} variant="Bulk" aria-hidden="true" />
            <span>{t('support.tryTools')}</span>
          </a>
        </div>
      </div>
    </section>
  );
}
