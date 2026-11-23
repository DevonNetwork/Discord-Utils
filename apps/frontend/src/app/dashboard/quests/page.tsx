import type { Metadata } from 'next';
import { QuestsWorkspace } from '@/components/dashboard/quests/quests-workspace';

export const metadata: Metadata = {
  title: 'Quests',
  description: 'Browse available Discord quests, preview rewards, and track progress.',
};

export default function QuestsPage() {
  return <QuestsWorkspace />;
}
