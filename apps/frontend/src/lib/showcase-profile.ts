import { UserLookupResponseSchema, type UserLookupResponse } from '@discord-utils/shared';
import { getApiBaseUrl } from '@/lib/api-client';

export interface ShowcaseProfile {
  live: boolean;
  displayName: string;
  username: string;
  avatarUrl: string;
  bannerUrl: string | null;
  decorationUrl: string | null;
  tag: string | null;
  tagBadgeUrl: string | null;
  createdAt: string;
  badges: { id: string; iconUrl: string }[];
  lookup: UserLookupResponse | null;
}

export const FALLBACK_SHOWCASE_PROFILE: ShowcaseProfile = {
  live: false,
  displayName: 'Meer',
  username: 'mutelove',
  avatarUrl: '/avatars/image.png',
  bannerUrl: null,
  decorationUrl: null,
  tag: 'MEER',
  tagBadgeUrl: null,
  createdAt: '2016-08-02T00:00:00.000Z',
  badges: [],
  lookup: null,
};

const REVALIDATE_SECONDS = 900;

export function cleanDisplayName(name: string): string {
  const trimmed = name
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/\s+/g, ' ')
    .trim();
  return trimmed || name.trim();
}

export async function getShowcaseProfile(): Promise<ShowcaseProfile> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/lookup/showcase`, {
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return FALLBACK_SHOWCASE_PROFILE;
    const parsed = UserLookupResponseSchema.safeParse(await response.json());
    if (!parsed.success) return FALLBACK_SHOWCASE_PROFILE;
    const { user, badges } = parsed.data;
    return {
      live: true,
      displayName: cleanDisplayName(user.globalName ?? user.username),
      username: user.username,
      avatarUrl: user.avatarUrl,
      bannerUrl: user.bannerUrl,
      decorationUrl: user.avatarDecorationUrl,
      tag: user.guildTag,
      tagBadgeUrl: user.guildTagBadgeUrl,
      createdAt: user.createdAt,
      lookup: parsed.data,
      badges: badges.flatMap((badge) =>
        badge.iconUrl ? [{ id: badge.id, iconUrl: badge.iconUrl }] : [],
      ),
    };
  } catch {
    return FALLBACK_SHOWCASE_PROFILE;
  }
}
