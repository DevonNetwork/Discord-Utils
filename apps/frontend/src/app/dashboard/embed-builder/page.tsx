import type { Metadata } from 'next';
import { EmbedBuilderDemo } from '@/components/landing/builders/embed-builder-demo';

export const metadata: Metadata = {
  title: 'Embed Builder',
  description:
    'Compose rich Discord embeds and Components V2 messages with a live Discord preview.',
};

export default function EmbedBuilderPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
          Embed Builder
        </h1>
        <p className="text-sm text-[#867e8e]">
          Compose classic embeds or Components V2 with optional accent color, emoji, media uploads,
          and nested response embeds. Preview live and copy validated JSON.
        </p>
      </header>
      <EmbedBuilderDemo />
    </div>
  );
}
