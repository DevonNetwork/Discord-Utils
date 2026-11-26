import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { LocalizedLink } from '@/components/i18n/localized-link';
import { getT } from '@/i18n/server';
import { SITE_SECTIONS } from '@/lib/site-links';

interface SiteHeaderProps {
  showSignIn?: boolean;
  showNavLinks?: boolean;
  language?: AppLanguage;
}

const SECTION_LABEL_KEYS: Record<
  string,
  'nav.quests' | 'nav.security' | 'nav.tools' | 'nav.builders'
> = {
  '#quests': 'nav.quests',
  '#security': 'nav.security',
  '#tools': 'nav.tools',
  '#builders': 'nav.builders',
};

export async function SiteHeader({
  showSignIn = true,
  showNavLinks = true,
  language = DEFAULT_LANGUAGE,
}: SiteHeaderProps) {
  const { t } = await getT('common', { lng: language });

  return (
    <header className="sticky top-0 z-30 bg-transparent">
      <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-4 px-6">
        <div className="flex min-w-0 items-center gap-8">
          <LocalizedLink
            href="/"
            className="shrink-0 text-sm font-semibold tracking-[-0.01em] text-white transition-opacity hover:opacity-85"
          >
            {t('brand.name')}
          </LocalizedLink>

          {showNavLinks ? (
            <nav aria-label={t('nav.primary')} className="hidden items-center gap-6 sm:flex">
              {SITE_SECTIONS.map(({ href, label }) => {
                const key = SECTION_LABEL_KEYS[href];
                return (
                  <a
                    key={href}
                    href={href}
                    className="text-sm font-medium text-white/55 transition-colors hover:text-white"
                  >
                    {key ? t(key) : label}
                  </a>
                );
              })}
            </nav>
          ) : null}
        </div>

        <div className="flex items-center gap-2.5">
          <LanguageSwitcher />
          {showSignIn ? (
            <LocalizedLink href="/login" className="du-btn du-btn-primary">
              {t('nav.signIn')}
            </LocalizedLink>
          ) : null}
        </div>
      </div>
    </header>
  );
}
