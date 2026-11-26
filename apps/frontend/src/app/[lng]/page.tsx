import { Category } from 'iconsax-reactjs';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from '@discord-utils/shared';
import { LocalizedLink } from '@/components/i18n/localized-link';
import { DiscordMark } from '@/components/icons/ui-icons';
import { BuildersSection } from '@/components/landing/builders/builders-section';
import { HeroStarfield } from '@/components/landing/hero-starfield';
import { ProtectionSection } from '@/components/landing/protection-section';
import { QuestShowcase } from '@/components/landing/quest-showcase';
import { SupportCta } from '@/components/landing/support-cta';
import { ToolsShowcase } from '@/components/landing/tools-showcase';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getT } from '@/i18n/server';

const HERO_VIDEO_URL =
  'https://cdn.discordapp.com/assets/content/fbd6cf99b9be35ba1d953fd30b81a35c9bd8edf7808b576ef6fc7c65cbc1d9a6.webm';

interface HomePageProps {
  params: Promise<{ lng: string }>;
}

export default async function HomePage({ params }: HomePageProps) {
  const { lng } = await params;
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const { t } = await getT('landing', { lng: language });

  return (
    <div className="min-h-dvh overflow-hidden bg-black text-white">
      <SiteHeader showSignIn showNavLinks language={language} />

      <main>
        <div className="relative">
          <HeroStarfield className="pointer-events-none absolute inset-0 h-full w-full [mask-image:linear-gradient(to_bottom,black_75%,transparent)]" />

          <section className="relative flex min-h-[calc(100dvh-4.5rem)] flex-col justify-center pb-16">
            <video
              aria-hidden="true"
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              src={HERO_VIDEO_URL}
              className="du-fade-in du-hero-video pointer-events-none order-last mt-10 w-full object-cover lg:absolute lg:inset-x-0 lg:top-1/2 lg:mt-0 lg:-translate-y-1/2"
              style={{ animationDelay: '200ms' }}
            />

            <div className="relative z-10 mx-auto w-full max-w-6xl px-6">
              <h1
                className="du-fade-in max-w-xl text-[clamp(2.5rem,6vw,4rem)] font-semibold leading-[1.08] tracking-[-0.04em]"
                style={{ textWrap: 'balance' }}
              >
                {t('hero.titleBefore')}
                <span className="text-[#5865f2]">{t('hero.titleHighlight')}</span>
              </h1>

              <p
                className="du-fade-in mt-5 max-w-md text-base leading-relaxed text-white/60"
                style={{ animationDelay: '80ms' }}
              >
                {t('hero.subtitle')}
              </p>

              <div
                className="du-fade-in mt-9 flex flex-wrap gap-3"
                style={{ animationDelay: '160ms' }}
              >
                <LocalizedLink href="/login" className="du-btn du-btn-primary du-btn-lg">
                  <DiscordMark className="size-4" />
                  <span>{t('hero.signInCta')}</span>
                </LocalizedLink>
                <a href="#quests" className="du-btn du-btn-neutral du-btn-lg">
                  <Category size={16} variant="Bulk" aria-hidden="true" />
                  <span>{t('hero.exploreCta')}</span>
                </a>
              </div>
            </div>
          </section>
        </div>

        <QuestShowcase language={language} />

        <ProtectionSection language={language} />

        <ToolsShowcase language={language} />

        <BuildersSection />

        <SupportCta language={language} />
      </main>

      <SiteFooter language={language} />
    </div>
  );
}
