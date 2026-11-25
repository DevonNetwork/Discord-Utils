'use client';

import { useState } from 'react';
import Image from 'next/image';
import { buildDiscordAvatarPngUrl, type AuthUser } from '@discord-utils/shared';
import { useOptionalDashboardAuth } from './dashboard-auth-context';

interface UserAvatarProps {
  user: Pick<AuthUser, 'discordId' | 'avatar' | 'avatarUrl' | 'displayName' | 'username'>;
  size: number;
  className?: string;
}

function extractInitials(displayName: string, username: string): string {
  const source = (displayName || username).trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase() || 'DU';
}

export function UserAvatar({ user, size, className = '' }: UserAvatarProps) {
  const dashboardAuth = useOptionalDashboardAuth();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const avatar4kPngUrl = buildDiscordAvatarPngUrl(user.discordId, user.avatar, user.avatarUrl);
  const hasFailed = failedUrl === avatar4kPngUrl;
  const initials = extractInitials(user.displayName, user.username);

  const handleImageError = () => {
    setFailedUrl(avatar4kPngUrl);
    if (dashboardAuth && user.avatar && user.discordId === dashboardAuth.user.discordId) {
      void dashboardAuth.refreshProfile();
    }
  };

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{ width: size, height: size }}
    >
      {hasFailed ? (
        <span
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center rounded-full bg-[#272834] font-mono text-xs font-medium text-[#d7d3e3] ring-1 ring-white/15"
        >
          {initials}
        </span>
      ) : (
        <Image
          src={avatar4kPngUrl}
          alt={`${user.displayName} (@${user.username}) avatar`}
          width={size}
          height={size}
          unoptimized
          onError={handleImageError}
          className="h-full w-full rounded-full object-cover ring-1 ring-white/15"
        />
      )}
    </span>
  );
}
