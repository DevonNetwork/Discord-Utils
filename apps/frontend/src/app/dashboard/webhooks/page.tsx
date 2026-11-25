import type { Metadata } from 'next';
import { WebhookDemo } from '@/components/landing/builders/webhook-demo';

export const metadata: Metadata = {
  title: 'Webhooks',
  description:
    'Build, inspect, and test official Discord webhook payloads with structured validation.',
};

export default function WebhooksPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
            Webhooks
          </h1>
          <span className="rounded-full bg-[#5865f2] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-white">
            New
          </span>
        </div>
        <p className="text-sm text-[#867e8e]">
          Build, inspect, and test official Discord webhook payloads with structured validation,
          then send a test to your own channel.
        </p>
      </header>
      <WebhookDemo />
    </div>
  );
}
