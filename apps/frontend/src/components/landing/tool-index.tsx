import { DEFAULT_LANGUAGE, type AppLanguage } from '@discord-utils/shared';
import { ArrowRight2 } from 'iconsax-reactjs';
import { DASHBOARD_NAV_GROUPS, type DashboardNavItem } from '@/components/dashboard/navigation';
import { AuthLink } from '@/components/auth-link';
import { LocalizedLink } from '@/components/i18n/localized-link';
import { getT } from '@/i18n/server';
import { Reveal, SplitHeading, Stagger, StaggerItem } from '@/components/landing/motion';

const GROUPS: readonly { key: 'everyday' | 'build'; ids: readonly string[] }[] = [
  {
    key: 'everyday',
    ids: ['quests', 'lookup', 'badge', 'snowflake', 'timestamps'],
  },
  {
    key: 'build',
    ids: ['embed-builder', 'webhooks', 'commands', 'markdown', 'permissions'],
  },
];

const NAV_ITEMS = new Map<string, DashboardNavItem>(
  DASHBOARD_NAV_GROUPS.flatMap((group) => group.items).map((item) => [item.id, item]),
);

export const LANDING_TOOL_COUNT = GROUPS.reduce((total, group) => total + group.ids.length, 0);

export async function ToolIndex({ language = DEFAULT_LANGUAGE }: { language?: AppLanguage }) {
  const [{ t }, { t: tDashboard }] = await Promise.all([
    getT('landing', { lng: language }),
    getT('dashboard', { lng: language }),
  ]);

  return (
    <section
      id="all-tools"
      aria-labelledby="all-tools-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <div className="grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <Reveal className="lg:sticky lg:top-28 lg:self-start">
          <SplitHeading
            id="all-tools-heading"
            className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.08] tracking-[-0.035em]"
            style={{ textWrap: 'balance' }}
            parts={[
              { text: t('toolIndex.headingBefore') },
              { text: t('toolIndex.headingAfter'), className: 'text-[#949ba4]' },
            ]}
          />
          <p className="mt-4 max-w-sm text-base leading-relaxed text-white/60">
            {t('toolIndex.subtitle', { count: LANDING_TOOL_COUNT })}
          </p>
          <AuthLink
            className="du-btn du-btn-primary du-btn-lg mt-8"
            signedOut={<span>{t('toolIndex.cta')}</span>}
            signedIn={<span>{t('hero.dashboardCta')}</span>}
          />
        </Reveal>

        <div className="grid gap-10 sm:grid-cols-2 sm:gap-6">
          {GROUPS.map((group) => (
            <div key={group.key}>
              <h3 className="px-3 text-[12px] font-semibold tracking-[0.06em] text-[#949ba4] uppercase">
                {t(`toolIndex.groups.${group.key}`)}
              </h3>
              <Stagger as="ul" gap={0.06} className="mt-3 space-y-1">
                {group.ids.map((id) => {
                  const item = NAV_ITEMS.get(id);
                  if (!item) return null;
                  const Icon = item.icon;
                  return (
                    <StaggerItem as="li" key={id}>
                      <LocalizedLink
                        href={item.href}
                        className="group flex items-start gap-3.5 rounded-xl px-3 py-3 transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-white/[0.04] focus-visible:bg-white/[0.04] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                      >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[#16171d] text-[#b5bac1] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)] transition-colors group-hover:bg-[#5865f2] group-hover:text-white">
                          <Icon aria-hidden="true" className="size-[18px]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 text-[15px] font-medium text-[#f2f3f5]">
                            {tDashboard(`navItems.${id}.label`)}
                            <ArrowRight2
                              size={14}
                              aria-hidden="true"
                              className="-translate-x-1 text-[#949ba4] opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-x-0 group-hover:opacity-100 rtl:-scale-x-100"
                            />
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-[13.5px] leading-snug text-[#949ba4]">
                            {tDashboard(`navItems.${id}.summary`)}
                          </span>
                        </span>
                      </LocalizedLink>
                    </StaggerItem>
                  );
                })}
              </Stagger>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
