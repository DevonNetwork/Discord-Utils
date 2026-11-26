'use client';

import { useState } from 'react';
import Image from 'next/image';
import type { NormalizedQuest, QuestOrbTheme } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';

type StaticBannerKey =
  'endfield' | 'striker' | 'court2k27' | 'firefox' | 'neonrunner' | 'royalmatch' | 'dynamic';

function resolveFallbackKey(quest: NormalizedQuest): StaticBannerKey {
  const id = quest.id;
  if (id === '1559010142891000001') return 'endfield';
  if (id === '1559010142891000002') return 'striker';
  if (id === '1559010142891000003') return 'court2k27';
  if (id === '1553154139435835392') return 'firefox';
  if (id === '1559010142891000005') return 'neonrunner';
  if (id === '1558112706446368769') return 'royalmatch';
  return 'dynamic';
}

interface QuestBannerMediaProps {
  quest: NormalizedQuest;
  className?: string;
}

/**
 * Renders the real Discord CDN quest hero image when available, with a seamless
 * art-directed fallback when the asset is a placeholder or unreachable offline.
 */
export function QuestBannerMedia({ quest, className = '' }: QuestBannerMediaProps) {
  const { t } = useT('quests');
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const canRenderCdn = Boolean(quest.heroUrl && failedUrl !== quest.heroUrl);
  const bannerAlt = t('card.bannerAlt', { name: quest.questName });

  if (canRenderCdn && quest.heroUrl) {
    return (
      <Image
        src={quest.heroUrl}
        alt={bannerAlt}
        fill
        unoptimized
        draggable={false}
        sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
        onError={() => setFailedUrl(quest.heroUrl)}
        className={`pointer-events-none select-none object-cover object-center ${className}`}
      />
    );
  }

  const key = resolveFallbackKey(quest);
  if (key === 'dynamic') {
    return (
      <div
        role="img"
        aria-label={bannerAlt}
        className={`pointer-events-none h-full w-full select-none ${className}`}
        style={{
          background: `radial-gradient(ellipse 80% 70% at 72% 24%, ${quest.primaryColor}cc, transparent 62%), linear-gradient(135deg, ${quest.primaryColor}99 0%, ${quest.secondaryColor} 78%, #111216 100%)`,
        }}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={bannerAlt}
      className={`pointer-events-none h-full w-full select-none ${className}`}
    >
      {renderFallbackBannerArt(key)}
    </div>
  );
}

function renderFallbackBannerArt(variant: Exclude<StaticBannerKey, 'dynamic'>) {
  switch (variant) {
    case 'endfield':
      return (
        <svg
          viewBox="0 0 640 240"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ef-sky" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e8d8ad" />
              <stop offset="38%" stopColor="#9b8a72" />
              <stop offset="72%" stopColor="#353642" />
              <stop offset="100%" stopColor="#14151c" />
            </linearGradient>
            <radialGradient id="ef-sun" cx="24%" cy="18%" r="54%">
              <stop offset="0%" stopColor="#fff8df" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#dfc588" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#14151c" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="ef-beam" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fff2c2" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="640" height="240" fill="url(#ef-sky)" />
          <rect width="640" height="240" fill="url(#ef-sun)" />
          <polygon points="0,0 320,0 160,240 0,240" fill="url(#ef-beam)" />
          <path
            d="M0 175 L120 135 L250 158 L390 112 L520 142 L640 96 L640 240 L0 240 Z"
            fill="#1f202a"
            opacity="0.72"
          />
          <path
            d="M350 220 C372 150 426 105 492 78 C530 62 568 58 612 68 C584 95 572 128 586 175 L560 240 L350 240 Z"
            fill="#11131b"
          />
          <path d="M465 96 L525 48 L544 62 L494 114 Z" fill="#d9e5ff" opacity="0.28" />
          <path
            d="M208 210 C220 148 258 92 308 72 C345 58 378 82 374 126 C370 164 348 194 338 228 Z"
            fill="#282633"
          />
          <path
            d="M274 78 C295 56 334 52 354 74 C338 92 316 96 290 94 Z"
            fill="#f4dfb3"
            opacity="0.88"
          />
          <path d="M180 120 L380 42" stroke="#f7e5b7" strokeWidth="2.5" opacity="0.55" />
          <circle cx="430" cy="70" r="2.2" fill="#fff6d4" opacity="0.9" />
          <circle cx="290" cy="48" r="1.8" fill="#8eeeff" opacity="0.85" />
          <circle cx="540" cy="46" r="2.4" fill="#fff6d4" opacity="0.75" />
          <circle cx="156" cy="94" r="2" fill="#ffffff" opacity="0.75" />
        </svg>
      );

    case 'striker':
      return (
        <svg
          viewBox="0 0 640 240"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="st-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0a39c9" />
              <stop offset="48%" stopColor="#1b67f2" />
              <stop offset="100%" stopColor="#081a4a" />
            </linearGradient>
            <radialGradient id="st-fire" cx="47%" cy="44%" r="36%">
              <stop offset="0%" stopColor="#fff3b0" />
              <stop offset="32%" stopColor="#ff9f1c" stopOpacity="0.92" />
              <stop offset="68%" stopColor="#ff4d00" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#081a4a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="st-streak" x1="0" y1="0.8" x2="1" y2="0.2">
              <stop offset="0%" stopColor="#ff4d00" stopOpacity="0" />
              <stop offset="55%" stopColor="#ff9f1c" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#fff7cc" />
            </linearGradient>
          </defs>
          <rect width="640" height="240" fill="url(#st-bg)" />
          <path
            d="M-20 40 L260 220 M40 -10 L320 180 M440 -10 L650 140"
            stroke="#7cc4ff"
            strokeWidth="4"
            opacity="0.22"
          />
          <path d="M40 210 Q180 140 315 104 L300 132 Q195 168 70 232 Z" fill="url(#st-streak)" />
          <rect width="640" height="240" fill="url(#st-fire)" />
          <g transform="translate(324 98)">
            <circle r="44" fill="#f5f7fb" stroke="#18233d" strokeWidth="4" />
            <polygon points="0,-16 15,-5 9,13 -9,13 -15,-5" fill="#18233d" />
            <path
              d="M0 -42 L0 -16 M39 -14 L15 -5 M24 36 L9 13 M-24 36 L-9 13 M-39 -14 L-15 -5"
              stroke="#18233d"
              strokeWidth="3.5"
            />
          </g>
          <g transform="translate(495 96)">
            <rect x="-42" y="-58" width="84" height="72" rx="14" fill="#d9a579" />
            <path d="M-44 -42 C-42 -68 42 -68 44 -42 L44 -28 L-44 -28 Z" fill="#3a2318" />
            <rect x="-54" y="16" width="108" height="106" rx="16" fill="#123a8c" />
            <circle cx="-16" cy="-14" r="5" fill="#18181f" />
            <circle cx="16" cy="-14" r="5" fill="#18181f" />
          </g>
        </svg>
      );

    case 'court2k27':
      return (
        <svg
          viewBox="0 0 640 240"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="vc-sky" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#9f4398" />
              <stop offset="38%" stopColor="#d15b8c" />
              <stop offset="72%" stopColor="#56286d" />
              <stop offset="100%" stopColor="#171126" />
            </linearGradient>
            <radialGradient id="vc-glow" cx="72%" cy="22%" r="55%">
              <stop offset="0%" stopColor="#ff9e68" stopOpacity="0.85" />
              <stop offset="48%" stopColor="#c9399b" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#171126" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="640" height="240" fill="url(#vc-sky)" />
          <rect width="640" height="240" fill="url(#vc-glow)" />
          <path
            d="M0 154 L90 154 L90 124 L132 124 L132 146 L210 146 L210 108 L268 108 L268 150 L440 150 L440 118 L510 118 L510 146 L640 146 L640 240 L0 240 Z"
            fill="#1f1430"
            opacity="0.72"
          />
          <circle cx="484" cy="48" r="24" fill="#ff7847" opacity="0.92" />
          <path
            d="M460 48 H508 M484 24 V72 M467 31 Q484 48 467 65 M501 31 Q484 48 501 65"
            stroke="#591c34"
            strokeWidth="2.4"
            fill="none"
          />
          <g fill="#2b193d">
            <circle cx="332" cy="64" r="24" />
            <path d="M294 110 C306 86 358 86 372 110 L392 220 L274 220 Z" />
            <circle cx="442" cy="78" r="22" />
            <path d="M406 118 C418 96 468 96 482 118 L502 220 L388 220 Z" />
          </g>
          <path
            d="M312 52 H352"
            stroke="#ff6eb4"
            strokeWidth="6"
            strokeLinecap="round"
            opacity="0.9"
          />
        </svg>
      );

    case 'firefox':
      return (
        <svg
          viewBox="0 0 640 240"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ff-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4c1d95" />
              <stop offset="45%" stopColor="#9333ea" />
              <stop offset="82%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#1b0e2e" />
            </linearGradient>
            <radialGradient id="ff-orb" cx="62%" cy="46%" r="44%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="35%" stopColor="#fb923c" stopOpacity="0.9" />
              <stop offset="72%" stopColor="#c026d3" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#1b0e2e" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="640" height="240" fill="url(#ff-bg)" />
          <rect width="640" height="240" fill="url(#ff-orb)" />
          <circle cx="400" cy="108" r="76" fill="#312e81" opacity="0.58" />
          <path
            d="M320 112 C332 48 418 24 468 68 C496 92 496 140 462 166 C428 190 364 188 334 150 C362 162 406 154 426 124 C440 102 424 72 396 74 C368 76 344 94 320 112 Z"
            fill="#fb923c"
            opacity="0.9"
          />
          <circle cx="204" cy="64" r="2.5" fill="#fde047" opacity="0.8" />
          <circle cx="520" cy="48" r="3" fill="#ffffff" opacity="0.7" />
        </svg>
      );

    case 'neonrunner':
      return (
        <svg
          viewBox="0 0 640 240"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="nr-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#263b45" />
              <stop offset="46%" stopColor="#16262e" />
              <stop offset="100%" stopColor="#0d1318" />
            </linearGradient>
            <radialGradient id="nr-amber" cx="24%" cy="55%" r="48%">
              <stop offset="0%" stopColor="#f59e42" stopOpacity="0.62" />
              <stop offset="52%" stopColor="#94471b" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#0d1318" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="nr-shaft" x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0d1318" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="640" height="240" fill="url(#nr-bg)" />
          <rect width="640" height="240" fill="url(#nr-amber)" />
          <polygon points="80,0 240,0 320,240 140,240" fill="url(#nr-shaft)" />
          <rect
            x="336"
            y="40"
            width="118"
            height="72"
            rx="6"
            fill="#0d171c"
            stroke="#36535e"
            strokeWidth="3"
          />
          <rect x="348" y="52" width="94" height="48" rx="3" fill="#18333f" />
          <path d="M358 76 H430 M358 86 H408" stroke="#5ad2f4" strokeWidth="2.5" opacity="0.6" />
          <rect
            x="476"
            y="48"
            width="96"
            height="62"
            rx="6"
            fill="#0d171c"
            stroke="#36535e"
            strokeWidth="3"
          />
          <rect x="488" y="60" width="72" height="38" rx="3" fill="#212d36" />
          <rect
            x="112"
            y="130"
            width="420"
            height="74"
            rx="8"
            fill="#131920"
            stroke="#2c3a44"
            strokeWidth="2"
          />
          <circle cx="176" cy="96" r="19" fill="#0e1419" />
          <path d="M142 162 C150 124 202 124 210 162 Z" fill="#11171d" />
          <rect x="260" y="144" width="110" height="10" rx="3" fill="#f97316" opacity="0.42" />
          <rect x="392" y="144" width="66" height="10" rx="3" fill="#38bdf8" opacity="0.34" />
        </svg>
      );

    case 'royalmatch':
      return (
        <svg
          viewBox="0 0 640 240"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="rm-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1d4ed8" />
              <stop offset="48%" stopColor="#4338ca" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
            <radialGradient id="rm-gold" cx="52%" cy="44%" r="44%">
              <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
              <stop offset="40%" stopColor="#f59e0b" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="640" height="240" fill="url(#rm-bg)" />
          <rect width="640" height="240" fill="url(#rm-gold)" />
          <path
            d="M220 132 L252 64 L320 104 L388 64 L420 132 Z"
            fill="#fbbf24"
            stroke="#fef08a"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <rect x="216" y="132" width="208" height="24" rx="8" fill="#d97706" />
          <circle cx="252" cy="58" r="8" fill="#fef08a" />
          <circle cx="320" cy="46" r="10" fill="#fef08a" />
          <circle cx="388" cy="58" r="8" fill="#fef08a" />
          <polygon points="120,76 144,100 120,124 96,100" fill="#38bdf8" opacity="0.8" />
          <polygon points="520,74 544,98 520,122 496,98" fill="#f43f5e" opacity="0.85" />
        </svg>
      );
  }
}

interface QuestLogotypeProps {
  quest: NormalizedQuest;
}

/**
 * Renders the Discord CDN logotype PNG when present and reachable, falling back
 * to a crisp custom brand wordmark lockup.
 */
export function QuestLogotype({ quest }: QuestLogotypeProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const canRenderCdn = Boolean(quest.logotypeUrl && failedUrl !== quest.logotypeUrl);

  if (canRenderCdn && quest.logotypeUrl) {
    return (
      <div className="relative h-8 w-40">
        <Image
          src={quest.logotypeUrl}
          alt={quest.questName}
          fill
          unoptimized
          sizes="160px"
          onError={() => setFailedUrl(quest.logotypeUrl)}
          className="object-contain object-left drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]"
        />
      </div>
    );
  }

  return renderFallbackWordmark(resolveFallbackKey(quest), quest.questName);
}

function renderFallbackWordmark(variant: StaticBannerKey, fallbackLabel: string) {
  switch (variant) {
    case 'endfield':
      return (
        <div className="flex items-center gap-1.5 select-none">
          <span className="text-[19px] font-black leading-none tracking-[-0.04em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
            ENDFIELD
          </span>
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[2px] bg-white/95 shadow-[0_1px_6px_rgba(0,0,0,0.6)]"
          />
        </div>
      );

    case 'striker':
      return (
        <div className="inline-flex -skew-x-10 flex-col leading-none select-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
          <span className="text-[11px] font-black tracking-[0.06em] text-[#e0eaff]">ILLEGAL</span>
          <span className="-mt-0.5 text-[16px] font-black tracking-[-0.03em] text-white">
            SOCCER
          </span>
        </div>
      );

    case 'court2k27':
      return (
        <div className="inline-flex items-baseline gap-1.5 select-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
          <span className="text-[19px] font-black italic leading-none tracking-[-0.05em] text-white">
            <span className="text-[#f472b6]">2</span>K<span className="text-[#c084fc]">27</span>
          </span>
          <span className="rounded bg-[#a855f7]/35 px-1.5 py-0.5 text-[10px] font-bold italic tracking-[0.02em] text-[#f5d0fe] ring-1 ring-inset ring-[#e879f9]/45">
            Vice City
          </span>
        </div>
      );

    case 'firefox':
      return (
        <div className="flex items-center gap-2 select-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
          <span className="text-[18px] font-bold leading-none tracking-[-0.03em] text-white">
            Firefox
          </span>
        </div>
      );

    case 'neonrunner':
      return (
        <div className="flex flex-col leading-none select-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.92)]">
          <span className="bg-gradient-to-b from-[#ff7a45] via-[#ef4444] to-[#991b1b] bg-clip-text text-[14px] font-black uppercase tracking-[0.06em] text-transparent">
            BLADE RUNNER
          </span>
          <span className="mt-0.5 text-[9px] font-bold tracking-[0.28em] text-[#fca5a5]/90">
            2 0 9 9
          </span>
        </div>
      );

    case 'royalmatch':
      return (
        <span className="text-[17px] font-extrabold leading-none tracking-[-0.02em] text-[#fef08a] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
          {fallbackLabel}
        </span>
      );

    case 'dynamic':
      return (
        <span className="max-w-[220px] truncate text-[17px] font-bold leading-none tracking-[-0.02em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
          {fallbackLabel}
        </span>
      );
  }
}

interface QuestRewardArtworkProps {
  quest: NormalizedQuest;
  size?: 'card' | 'modal';
}

/**
 * Square reward thumbnail rendered on the left of each quest body:
 * real Discord CDN reward asset when present, glowing Discord Orbs (purple 700 / teal 200),
 * or Avatar Decoration Medal.
 */
export function QuestRewardArtwork({ quest, size = 'card' }: QuestRewardArtworkProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const dimensions = size === 'modal' ? 'h-20 w-20 rounded-xl' : 'h-[68px] w-[68px] rounded-[10px]';

  if (
    quest.rewardCategory !== 'orbs' &&
    quest.rewardAssetUrl &&
    failedUrl !== quest.rewardAssetUrl
  ) {
    return (
      <div
        className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-[#2b2d31] ring-1 ring-inset ring-white/[0.08] ${dimensions}`}
      >
        <Image
          src={quest.rewardAssetUrl}
          alt={quest.rewardName}
          fill
          unoptimized
          sizes="80px"
          onError={() => setFailedUrl(quest.rewardAssetUrl)}
          className="object-contain p-1.5"
        />
      </div>
    );
  }

  if (quest.rewardCategory === 'decoration') {
    return (
      <div
        className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-[#2b2d31] ring-1 ring-inset ring-white/[0.08] ${dimensions}`}
      >
        <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="medal-ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e879f9" />
              <stop offset="48%" stopColor="#8b5cf6" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <radialGradient id="medal-aura" cx="50%" cy="50%" r="50%">
              <stop offset="55%" stopColor="#a855f7" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#2b2d31" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="80" height="80" fill="#2b2d31" />
          <circle cx="40" cy="40" r="36" fill="url(#medal-aura)" />
          <circle cx="40" cy="40" r="24" fill="#3f424a" />
          <path
            d="M48.6 33.4a18.2 18.2 0 0 0-4.5-1.4c-.2.35-.42.82-.58 1.19a16.8 16.8 0 0 0-7.04 0c-.16-.37-.38-.84-.58-1.19a18.2 18.2 0 0 0-4.5 1.4c-2.85 4.26-3.62 8.42-3.24 12.52a18.4 18.4 0 0 0 5.52 2.8c.45-.61.85-1.26 1.19-1.95-.65-.24-1.27-.55-1.86-.9.16-.12.31-.24.46-.36 3.58 1.66 7.46 1.66 11 0 .15.12.3.24.46.36-.59.35-1.21.66-1.86.9.34.69.74 1.34 1.19 1.95a18.4 18.4 0 0 0 5.52-2.8c.45-4.76-.77-8.88-3.18-12.52ZM35.8 43.3c-1.08 0-1.97-.99-1.97-2.2 0-1.22.87-2.2 1.97-2.2s1.99.99 1.97 2.2c0 1.21-.87 2.2-1.97 2.2Zm8.4 0c-1.08 0-1.97-.99-1.97-2.2 0-1.22.87-2.2 1.97-2.2s1.99.99 1.97 2.2c0 1.21-.87 2.2-1.97 2.2Z"
            fill="#5e6370"
          />
          <circle
            cx="40"
            cy="40"
            r="26.5"
            fill="none"
            stroke="url(#medal-ring)"
            strokeWidth="4.2"
          />
          <polygon
            points="40,62 46,69 40,74 34,69"
            fill="#c084fc"
            stroke="#f5d0fe"
            strokeWidth="1.2"
          />
          <polygon points="15,27 21,21 25,26 19,32" fill="#e879f9" opacity="0.88" />
          <polygon points="65,27 59,21 55,26 61,32" fill="#818cf8" opacity="0.88" />
          <circle cx="40" cy="13.5" r="2.8" fill="#f5d0fe" />
        </svg>
      </div>
    );
  }

  return <OrbsTile theme={quest.orbTheme} className={dimensions} />;
}

function OrbsTile({ theme, className }: { theme: QuestOrbTheme; className: string }) {
  const isPurple = theme === 'purple';
  const bgId = isPurple ? 'orb-bg-purple' : 'orb-bg-teal';
  const ringId = isPurple ? 'orb-ring-purple' : 'orb-ring-teal';
  const glowId = isPurple ? 'orb-glow-purple' : 'orb-glow-teal';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden ring-1 ring-inset ring-white/[0.14] ${className}`}
    >
      <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
        <defs>
          {isPurple ? (
            <>
              <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7c2ae8" />
                <stop offset="52%" stopColor="#4f16b8" />
                <stop offset="100%" stopColor="#1b0947" />
              </linearGradient>
              <radialGradient id={glowId} cx="50%" cy="48%" r="48%">
                <stop offset="0%" stopColor="#f0abfc" stopOpacity="0.95" />
                <stop offset="45%" stopColor="#8b5cf6" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#1b0947" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={ringId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#e9d5ff" />
                <stop offset="50%" stopColor="#a855f7" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
            </>
          ) : (
            <>
              <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#14b8a6" />
                <stop offset="50%" stopColor="#0e7490" />
                <stop offset="100%" stopColor="#0b2240" />
              </linearGradient>
              <radialGradient id={glowId} cx="50%" cy="48%" r="48%">
                <stop offset="0%" stopColor="#a5f3fc" stopOpacity="0.95" />
                <stop offset="48%" stopColor="#06b6d4" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#0b2240" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={ringId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#cffafe" />
                <stop offset="50%" stopColor="#22d3ee" />
                <stop offset="100%" stopColor="#3b82f6" />
              </linearGradient>
            </>
          )}
        </defs>
        <rect width="80" height="80" fill={`url(#${bgId})`} />
        <rect width="80" height="80" fill={`url(#${glowId})`} />
        <circle cx="17" cy="20" r="2.2" fill="#ffffff" opacity="0.45" />
        <circle cx="64" cy="58" r="2.8" fill="#ffffff" opacity="0.35" />
        <circle cx="60" cy="18" r="1.6" fill="#ffffff" opacity="0.55" />
        <polygon
          points="40,14 62,27 62,53 40,66 18,53 18,27"
          fill={isPurple ? '#241059' : '#082640'}
          fillOpacity="0.82"
          stroke={`url(#${ringId})`}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <polygon
          points="40,21 56,30.5 56,49.5 40,59 24,49.5 24,30.5"
          fill={isPurple ? '#5821c4' : '#0b528c'}
          fillOpacity="0.65"
        />
        <path
          d="M40 24.5L44.6 35.4L55.5 40L44.6 44.6L40 55.5L35.4 44.6L24.5 40L35.4 35.4L40 24.5Z"
          fill="#ffffff"
        />
        <path
          d="M40 31.5L42.5 37.5L48.5 40L42.5 42.5L40 48.5L37.5 42.5L31.5 40L37.5 37.5L40 31.5Z"
          fill={isPurple ? '#f0abfc' : '#67e8f9'}
          opacity="0.72"
        />
      </svg>
    </div>
  );
}
