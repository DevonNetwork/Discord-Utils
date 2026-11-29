import { Category } from 'iconsax-reactjs';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from '@discord-utils/shared';
import { AuthLink } from '@/components/auth-link';
import { DiscordMark } from '@/components/icons/ui-icons';
import { BuildersGallery } from '@/components/landing/builders-gallery';
import { HeroDiscordWindow } from '@/components/landing/hero-discord-window';
import { BackToTop, HeroArt, HeroText, LandingMotion } from '@/components/landing/motion';
import { StaticPreview } from '@/components/landing/static-preview';
import { HeroStarfield } from '@/components/landing/hero-starfield';
import { ProtectionSection } from '@/components/landing/protection-section';
import { QuestShowcase } from '@/components/landing/quest-showcase';
import { SupportCta } from '@/components/landing/support-cta';
import { LookupShowcase } from '@/components/landing/lookup-showcase';
import { LANDING_TOOL_COUNT, ToolIndex } from '@/components/landing/tool-index';
import { ToolsShowcase } from '@/components/landing/tools-showcase';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getT } from '@/i18n/server';
import { getShowcaseProfile } from '@/lib/showcase-profile';

interface HomePageProps {
  params: Promise<{ lng: string }>;
}

export default async function HomePage({ params }: HomePageProps) {
  const { lng } = await params;
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const [{ t }, showcaseProfile] = await Promise.all([
    getT('landing', { lng: language }),
    getShowcaseProfile(),
  ]);

  return (
    <div className="min-h-dvh overflow-x-clip bg-black text-white">
      <SiteHeader showSignIn showNavLinks language={language} />

      <LandingMotion>
        <BackToTop />
        <main>
          <div className="relative">
            <HeroStarfield className="pointer-events-none absolute inset-0 h-full w-full [mask-image:linear-gradient(to_bottom,black_75%,transparent)]" />

            <section className="relative mx-auto grid w-full max-w-6xl items-center gap-16 px-6 pt-14 pb-24 lg:min-h-[calc(100dvh-4.5rem)] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10 lg:pt-6 lg:pb-20">
              <HeroText className="relative z-10">
                <h1
                  className="max-w-xl text-[clamp(2.5rem,5.5vw,4rem)] font-semibold leading-[1.04] tracking-[-0.04em]"
                  style={{ textWrap: 'balance' }}
                >
                  {t('hero.titleBefore')}
                  <span className="text-[#949cf7]">{t('hero.titleHighlight')}</span>
                </h1>

                <div>
                  <p className="mt-5 max-w-md text-[17px] leading-relaxed text-white/65">
                    {t('hero.subtitle', { count: LANDING_TOOL_COUNT })}
                  </p>
                </div>

                <div className="mt-9 flex flex-wrap gap-3">
                  <AuthLink
                    className="du-btn du-btn-primary du-btn-lg"
                    signedOut={
                      <>
                        <DiscordMark className="size-4" />
                        <span>{t('hero.signInCta')}</span>
                      </>
                    }
                    signedIn={
                      <>
                        <DiscordMark className="size-4" />
                        <span>{t('hero.dashboardCta')}</span>
                      </>
                    }
                  />
                  <a href="#all-tools" className="du-btn du-btn-neutral du-btn-lg">
                    <Category size={16} variant="Bulk" aria-hidden="true" />
                    <span>{t('hero.exploreCta')}</span>
                  </a>
                </div>

                <div>
                  <p className="mt-6 max-w-md text-[13px] leading-relaxed text-white/45">
                    {t('hero.disclaimer')}
                  </p>
                </div>
              </HeroText>

              <HeroArt className="relative">
                <StaticPreview>
                  <HeroDiscordWindow language={language} profile={showcaseProfile} />
                </StaticPreview>
              </HeroArt>
            </section>
          </div>

          <ToolIndex language={language} />

          <LookupShowcase language={language} profile={showcaseProfile} />

          <QuestShowcase language={language} />

          <ProtectionSection language={language} />

          <ToolsShowcase language={language} profile={showcaseProfile} />

          <BuildersGallery language={language} />

          <SupportCta language={language} />
        </main>
      </LandingMotion>

      <SiteFooter language={language} />
    </div>
  );
}
