import type { Metadata } from 'next';
import { MarkdownDemo } from '@/components/landing/builders/markdown-demo';

export const metadata: Metadata = {
  title: 'Markdown',
  description:
    'Preview Discord formatting syntax, code blocks, spoilers, and headings before posting.',
};

export default function MarkdownPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
            Markdown
          </h1>
          <span className="rounded-full bg-[#5865f2] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-white">
            New
          </span>
        </div>
        <p className="text-sm text-[#867e8e]">
          Preview Discord formatting syntax, code blocks, spoilers, and headings before posting. Use
          the toolbar for bold, italic, underline, strike, preview, and emoji.
        </p>
      </header>
      <MarkdownDemo />
    </div>
  );
}
