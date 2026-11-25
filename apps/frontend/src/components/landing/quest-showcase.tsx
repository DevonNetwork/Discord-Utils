import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'iconsax-reactjs';
import {
  DiscordOrbInlineGlyph,
  OverflowDotsGlyph,
  PlayTriangleGlyph,
  VerifiedPartnerBadge,
} from '@/components/dashboard/quests/quest-glyphs';
import { QuestModes } from '@/components/landing/quest-modes';

interface ShowcaseQuest {
  id: string;
  name: string;
  banner: string;
  logotype: string;
  logotypeAlt: string;
  promoter: string;
  endsLabel: string;
  orbs: number;
  multiplier: string;
  description: string;
  secondaryLabel: string;
  primaryLabel: string;
}

const REWARD_ASSET =
  'https://cdn.discordapp.com/assets/content/d4fc1c99b3e3044530f08ede0156d1d43a13bf78f0f539e240b63f2d4dad3554.webm?format=webp';

const QUESTS: readonly ShowcaseQuest[] = [
  {
    id: '1554267506372255815',
    name: 'Dune: Part Three Quest',
    banner:
      'https://cdn.discordapp.com/quests/1554267506372255815/1570924470158237948.jpg?format=webp&width=1320&height=370',
    logotype: 'https://cdn.discordapp.com/quests/1554267506372255815/1570927458511888425.png',
    logotypeAlt: 'Only in Theaters 12.18 Filmed for IMAX',
    promoter: 'Warner Bros. Pictures',
    endsLabel: '11/27',
    orbs: 240,
    multiplier: '1.2x',
    description: 'Watch the video to win 240 Orbs!',
    secondaryLabel: 'Join Server',
    primaryLabel: 'Watch 30s+',
  },
  {
    id: '1550194203613462641',
    name: 'Power Up Your Play Quest',
    banner:
      'https://cdn.discordapp.com/quests/1550194203613462641/1567253750534643874.jpg?format=webp&width=1320&height=370',
    logotype: 'https://cdn.discordapp.com/quests/1550194203613462641/1562260472974020702.png',
    logotypeAlt: 'The power to be epic on the go',
    promoter: 'Nintendo',
    endsLabel: '12/21',
    orbs: 240,
    multiplier: '1.2x',
    description: 'Watch the video to win 240 Orbs!',
    secondaryLabel: 'Learn More',
    primaryLabel: 'Watch 29s',
  },
];

function BoostGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        d="M16.23 12c0 1.29-.95 2.25-2.22 2.25A2.18 2.18 0 0 1 11.8 12c0-1.29.95-2.25 2.22-2.25 1.27 0 2.22.96 2.22 2.25ZM23 12c0 5.01-4 9-8.99 9a8.93 8.93 0 0 1-8.75-6.9H3.34l-.9-4.2H5.3c.26-.96.68-1.89 1.21-2.7H1.89L1 3h12.74C19.13 3 23 6.99 23 12Zm-4.26 0c0-2.67-2.1-4.8-4.73-4.8A4.74 4.74 0 0 0 9.28 12c0 2.67 2.1 4.8 4.73 4.8a4.74 4.74 0 0 0 4.73-4.8Z"
      />
    </svg>
  );
}

function QuestTile({ quest }: { quest: ShowcaseQuest }) {
  const titleId = `showcase-quest-${quest.id}`;

  return (
    <article
      aria-labelledby={titleId}
      className="group overflow-hidden rounded-xl bg-[#121214] transition-transform duration-300 ease-out hover:-translate-y-1"
    >
      <div className="relative aspect-[1320/370] min-h-[150px] overflow-hidden">
        <Image
          src={quest.banner}
          alt={`${quest.name} banner`}
          fill
          sizes="(min-width: 1024px) 560px, 100vw"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/10 to-[#121214]"
        />

        <div className="absolute inset-0 flex flex-col justify-between p-3">
          <div className="flex items-center justify-between">
            <span className="flex size-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
              <PlayTriangleGlyph className="size-3.5 translate-x-[0.5px]" />
            </span>
            <span className="flex size-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
              <OverflowDotsGlyph className="size-4" />
            </span>
          </div>

          <div className="relative h-9 w-40">
            <Image
              src={quest.logotype}
              alt={quest.logotypeAlt}
              fill
              sizes="160px"
              className="object-contain object-left"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[13px]">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="text-[#949ba4]">Promoted by</span>
              <VerifiedPartnerBadge className="size-4 shrink-0" />
              <span className="truncate font-medium text-white/90">{quest.promoter}</span>
            </div>
            <span className="shrink-0 text-[#949ba4]">Ends {quest.endsLabel}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3.5 px-4 pt-4">
        <div className="relative size-[72px] shrink-0 overflow-hidden rounded-lg bg-[#1a1b1f]">
          <Image src={REWARD_ASSET} alt="Quest reward" fill sizes="72px" unoptimized />
        </div>
        <div className="min-w-0">
          <h3 id={titleId} className="truncate text-sm font-medium text-[#949cf7]">
            {quest.name}
          </h3>
          <div className="mt-0.5 flex items-center gap-2">
            <p className="flex items-center gap-1 text-base font-semibold text-white">
              Claim
              <DiscordOrbInlineGlyph className="size-3.5" />
              {quest.orbs} Orbs
            </p>
            <span className="flex items-center gap-1 rounded-full bg-gradient-to-r from-[rgba(140,19,129,0.5)] to-[rgba(97,44,175,0.5)] px-2 py-0.5 text-xs font-semibold text-white">
              <BoostGlyph className="size-3.5" />
              {quest.multiplier}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-[#949ba4]">{quest.description}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 p-4">
        <Link href="/login" className="du-btn du-btn-neutral">
          {quest.secondaryLabel}
        </Link>
        <Link href="/login" className="du-btn du-btn-primary">
          {quest.primaryLabel}
        </Link>
      </div>
    </article>
  );
}

export function QuestShowcase() {
  return (
    <section
      id="quests"
      aria-labelledby="quest-showcase-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-xl">
          <h2
            id="quest-showcase-heading"
            className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.1] tracking-[-0.035em]"
            style={{ textWrap: 'balance' }}
          >
            Browse the latest Quests, <span className="text-[#5865f2]">finish them fast</span>
          </h2>
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/55">
            Every live Discord Quest in one list, with progress tracking and one-click completion.
          </p>
        </div>
        <Link href="/login" className="du-btn du-btn-neutral du-btn-lg shrink-0">
          <span>Open Quests</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-2">
        {QUESTS.map((quest) => (
          <QuestTile key={quest.id} quest={quest} />
        ))}
      </div>

      <div className="mt-20">
        <h3 className="text-2xl font-semibold tracking-[-0.03em]">
          Two ways to <span className="text-[#5865f2]">complete them</span>
        </h3>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-white/55">
          Run Quests from your own browser or let the server handle it. Switch any time.
        </p>
        <div className="mt-8">
          <QuestModes />
        </div>
      </div>
    </section>
  );
}
