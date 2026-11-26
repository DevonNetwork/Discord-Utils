import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import { LocalizedLink } from '@/components/i18n/localized-link';
import { DiscordMark } from '@/components/icons/ui-icons';
import { localizePath } from '@/i18n/paths';
import { getT } from '@/i18n/server';
import { SITE_SECTIONS, SUPPORT_SERVER_LABEL, SUPPORT_SERVER_URL } from '@/lib/site-links';

const LINK_CLASS = 'text-sm text-white/50 transition-colors hover:text-white';

const SECTION_LABEL_KEYS: Record<
  string,
  'nav.quests' | 'nav.security' | 'nav.tools' | 'nav.builders'
> = {
  '#quests': 'nav.quests',
  '#security': 'nav.security',
  '#tools': 'nav.tools',
  '#builders': 'nav.builders',
};

interface SiteFooterProps {
  language?: AppLanguage;
}

export async function SiteFooter({ language = DEFAULT_LANGUAGE }: SiteFooterProps) {
  const { t } = await getT('common', { lng: language });
  const year = new Date().getFullYear();

  return (
    <footer className="mx-auto max-w-6xl px-6 pt-8 pb-12">
      <div className="flex flex-col gap-10 sm:flex-row sm:justify-between">
        <div className="max-w-xs">
          <LocalizedLink href="/" className="text-sm font-semibold tracking-[-0.01em] text-white">
            {t('brand.name')}
          </LocalizedLink>
          <p className="mt-3 text-sm leading-relaxed text-white/45">{t('footer.tagline')}</p>
        </div>

        <div className="flex gap-16">
          <nav aria-label={t('nav.footer')}>
            <p className="text-xs font-medium text-white/35">{t('footer.product')}</p>
            <ul className="mt-3 space-y-2">
              {SITE_SECTIONS.map(({ href, label }) => {
                const key = SECTION_LABEL_KEYS[href];
                return (
                  <li key={href}>
                    <a href={localizePath(`/${href}`, language)} className={LINK_CLASS}>
                      {key ? t(key) : label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div>
            <p className="text-xs font-medium text-white/35">{t('footer.support')}</p>
            <ul className="mt-3 space-y-2">
              <li>
                <a
                  href={SUPPORT_SERVER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${LINK_CLASS} inline-flex items-center gap-2`}
                >
                  <DiscordMark className="h-3 w-4" />
                  <span dir="ltr">{SUPPORT_SERVER_LABEL}</span>
                </a>
              </li>
              <li>
                <LocalizedLink href="/dashboard" className={LINK_CLASS}>
                  {t('nav.dashboard')}
                </LocalizedLink>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-12 flex flex-col gap-2 pt-6 text-xs text-white/35 shadow-[0_-1px_0_rgba(255,255,255,0.06)] sm:flex-row sm:justify-between">
        <p>{t('footer.copyright', { year })}</p>
        <p>{t('footer.disclaimer')}</p>
      </div>
    </footer>
  );
}
