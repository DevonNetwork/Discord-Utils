import type { ComponentType } from 'react';
import { FingerScan, Lock1, ShieldTick, TaskSquare, Timer1, type IconProps } from 'iconsax-reactjs';
import { IllosIllustration } from '@/components/landing/illos/illos-illustration';
import { CRON_SVG } from '@/components/landing/illos/cron';
import { ENCRYPTION_SVG } from '@/components/landing/illos/encryption';
import { FIREWALL_SVG } from '@/components/landing/illos/firewall';
import { QUEUE_SVG } from '@/components/landing/illos/queue';
import { TWO_FACTOR_SVG } from '@/components/landing/illos/two-factor';

interface Feature {
  title: string;
  body: string;
  svg: string;
  Icon: ComponentType<IconProps>;
  span: string;
}

const FEATURES: readonly Feature[] = [
  {
    title: 'Sign in the official way',
    body: 'Log in with Discord OAuth2 or scan a QR code. Your Discord password never touches Discord Utils.',
    svg: TWO_FACTOR_SVG,
    Icon: FingerScan,
    span: 'lg:col-span-3',
  },
  {
    title: 'Tokens locked at rest',
    body: 'Account tokens are encrypted with AES-256-GCM, never logged, and never kept in your browser storage.',
    svg: ENCRYPTION_SVG,
    Icon: Lock1,
    span: 'lg:col-span-3',
  },
  {
    title: 'Scam-aware by design',
    body: 'Discord Utils only talks to Discord itself and will never DM you for a token or password. Anyone who does is a scam.',
    svg: FIREWALL_SVG,
    Icon: ShieldTick,
    span: 'lg:col-span-2',
  },
  {
    title: 'One quest at a time',
    body: 'Complete All runs quests in a queue with a cooldown between each, instead of firing them all at once.',
    svg: QUEUE_SVG,
    Icon: TaskSquare,
    span: 'lg:col-span-2',
  },
  {
    title: 'Always-fresh quests',
    body: 'Live quests come straight from Discord, and expired ones are filtered out before you can enroll.',
    svg: CRON_SVG,
    Icon: Timer1,
    span: 'lg:col-span-2',
  },
];

export function ProtectionSection() {
  return (
    <section
      id="security"
      aria-labelledby="protection-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <div className="mx-auto max-w-2xl text-center">
        <h2
          id="protection-heading"
          className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.1] tracking-[-0.035em]"
          style={{ textWrap: 'balance' }}
        >
          Built to keep your account <span className="text-[#5865f2]">safe</span>
        </h2>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-white/55">
          Every tool is designed around one rule: your Discord account stays yours.
        </p>
      </div>

      <div className="mt-16 grid gap-x-10 gap-y-16 sm:grid-cols-2 lg:grid-cols-6">
        {FEATURES.map(({ title, body, svg, Icon, span }) => (
          <article key={title} className={`flex flex-col ${span}`}>
            <IllosIllustration svg={svg} className="mx-auto w-full max-w-[34rem]" />
            <div className="mt-6 flex items-center gap-2.5">
              <Icon size={22} color="#5865f2" variant="Bulk" aria-hidden="true" />
              <h3 className="text-lg font-semibold tracking-[-0.02em]">{title}</h3>
            </div>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/55">{body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
