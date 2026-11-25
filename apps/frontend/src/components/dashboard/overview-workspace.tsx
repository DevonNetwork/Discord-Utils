'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  buildDiscordBannerUrl,
  decodeSnowflake,
  formatDiscordAccentColor,
} from '@discord-utils/shared';
import { CheckGlyph, CopyGlyph } from '@/components/icons/nav-icons';
import { useDashboardAuth } from './dashboard-auth-context';
import { AccountLevelCard } from './account-level-card';
import { OverviewLatestQuests } from './overview-latest-quests';
import { UserAvatar } from './user-avatar';

function formatMemberSince(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

export function OverviewWorkspace() {
  const { user, refreshProfile } = useDashboardAuth();
  const [bannerFailedUrl, setBannerFailedUrl] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const bannerUrl = buildDiscordBannerUrl(user.discordId, user.banner);
  const showBannerImage = Boolean(bannerUrl && bannerFailedUrl !== bannerUrl);
  const accentHex = formatDiscordAccentColor(user.accentColor);

  const decodedAccount = decodeSnowflake(user.discordId);
  const memberSince = formatMemberSince(decodedAccount.isoTimestamp);

  async function handleCopyDiscordId(): Promise<void> {
    try {
      await navigator.clipboard.writeText(user.discordId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1500);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }

  return (
    <div className="w-full space-y-6">
      <header>
        <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">Overview</h1>
      </header>

      <section
        aria-label="Discord profile"
        className="w-full overflow-hidden rounded-2xl bg-[#121318]"
      >
        <div
          className="relative h-52 w-full overflow-hidden sm:h-60 lg:h-68"
          style={{
            backgroundColor: accentHex ?? '#20222f',
          }}
        >
          {showBannerImage && bannerUrl ? (
            <Image
              src={bannerUrl}
              alt={`${user.displayName} Discord profile banner`}
              fill
              unoptimized
              priority
              onError={() => {
                setBannerFailedUrl(bannerUrl);
                void refreshProfile();
              }}
              className="object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="h-full w-full"
              style={{
                background: accentHex
                  ? 'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(0,0,0,0.18) 100%)'
                  : 'linear-gradient(135deg, #232533 0%, #191a24 100%)',
              }}
            />
          )}
        </div>

        <div className="px-6 pb-8 sm:px-8 lg:px-10">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-6">
              <div className="relative -mt-16 w-fit shrink-0 rounded-full bg-[#121318] p-2 sm:-mt-[72px]">
                <UserAvatar user={user} size={128} />
              </div>

              <div className="min-w-0 space-y-1 sm:pb-2">
                <h2 className="truncate text-2xl font-semibold tracking-[-0.03em] text-white sm:text-3xl">
                  {user.displayName}
                </h2>
                <p className="truncate font-mono text-sm text-[#867e8e]">@{user.username}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-5 lg:gap-8 lg:pt-0 lg:pb-2">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#757082]">
                  Member Since
                </p>
                <p className="mt-1 text-sm font-medium text-[#e4e0ed]">{memberSince}</p>
              </div>

              <div aria-hidden="true" className="hidden h-8 w-px bg-white/[0.08] sm:block" />

              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#757082]">
                  Discord ID
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="font-mono text-sm text-[#e4e0ed]">{user.discordId}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyDiscordId()}
                    aria-label="Copy Discord ID"
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-white/[0.06] px-2 py-1 font-mono text-[11px] text-[#c5c0d2] transition-colors hover:bg-white/[0.11] hover:text-white active:scale-[0.97]"
                  >
                    {copiedId ? (
                      <>
                        <CheckGlyph className="h-3 w-3 text-[#22ff73]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <CopyGlyph className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <AccountLevelCard />

      <OverviewLatestQuests />
    </div>
  );
}
