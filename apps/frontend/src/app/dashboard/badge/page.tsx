import type { Metadata } from 'next';
import { BadgeWorkspace } from '@/components/dashboard/badge-workspace';

export const metadata: Metadata = {
  title: 'Badges',
  description:
    'Track quest-level badge unlocks stored for your connected Discord account, plus Nitro and Boost reference sets.',
};

export default function BadgePage() {
  return <BadgeWorkspace />;
}
