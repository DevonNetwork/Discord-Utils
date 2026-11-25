'use client';

import { useRef, useState, type ComponentType, type KeyboardEvent } from 'react';
import { Key, Layer, Link21, TextBlock, type IconProps } from 'iconsax-reactjs';
import { EmbedBuilderDemo } from '@/components/landing/builders/embed-builder-demo';
import { MarkdownDemo } from '@/components/landing/builders/markdown-demo';
import { PermissionsDemo } from '@/components/landing/builders/permissions-demo';
import { WebhookDemo } from '@/components/landing/builders/webhook-demo';

interface BuilderTab {
  id: string;
  label: string;
  Icon: ComponentType<IconProps>;
  title: string;
  description: string;
  Demo: ComponentType;
}

const TABS: readonly BuilderTab[] = [
  {
    id: 'embeds',
    label: 'Embed Builder',
    Icon: Layer,
    title: 'Embed Builder',
    description:
      'Compose rich Discord embeds visually and export clean, schema-validated JSON payloads. Switch between classic embeds and the new Components V2 containers.',
    Demo: EmbedBuilderDemo,
  },
  {
    id: 'permissions',
    label: 'Permissions',
    Icon: Key,
    title: 'Permissions',
    description:
      'Calculate and inspect Discord role and bot permission bitfields with clear flag explanations. Paste a number to decode it, or click flags to build one.',
    Demo: PermissionsDemo,
  },
  {
    id: 'webhooks',
    label: 'Webhooks',
    Icon: Link21,
    title: 'Webhooks',
    description:
      'Build, inspect, and test official Discord webhook payloads with structured validation, then send a test to your own channel.',
    Demo: WebhookDemo,
  },
  {
    id: 'markdown',
    label: 'Markdown',
    Icon: TextBlock,
    title: 'Markdown',
    description:
      'Preview Discord formatting syntax, code blocks, spoilers, and headings before posting.',
    Demo: MarkdownDemo,
  },
];

export function BuildersSection() {
  const [activeId, setActiveId] = useState<string>(TABS[0]?.id ?? 'embeds');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(
    0,
    TABS.findIndex((tab) => tab.id === activeId),
  );
  const active = TABS[activeIndex] ?? TABS[0];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const nextIndex = (activeIndex + step + TABS.length) % TABS.length;
    const next = TABS[nextIndex];
    if (!next) return;
    setActiveId(next.id);
    tabRefs.current[nextIndex]?.focus();
  };

  if (!active) return null;
  const { Demo } = active;

  return (
    <section
      id="builders"
      aria-labelledby="builders-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <div className="mx-auto max-w-2xl text-center">
        <h2
          id="builders-heading"
          className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.1] tracking-[-0.035em]"
          style={{ textWrap: 'balance' }}
        >
          Build for Discord, <span className="text-[#5865f2]">see it first</span>
        </h2>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-white/55">
          Every builder renders a real Discord chat preview as you type.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Builders"
        onKeyDown={onKeyDown}
        className="mx-auto mt-12 flex w-fit max-w-full flex-wrap justify-center gap-1 rounded-xl bg-[#0d0e12] p-1"
      >
        {TABS.map((tab, index) => {
          const selected = tab.id === active.id;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`builder-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`builder-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveId(tab.id)}
              className={`flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors outline-none ${
                selected ? 'bg-[#19191d] text-white' : 'text-white/55 hover:text-white'
              }`}
            >
              <tab.Icon
                size={18}
                variant={selected ? 'Bulk' : 'Linear'}
                color={selected ? '#5865f2' : 'currentColor'}
                aria-hidden="true"
              />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`builder-panel-${active.id}`}
        aria-labelledby={`builder-tab-${active.id}`}
        className="mt-10 rounded-2xl bg-[#0d0e12] p-5 sm:p-8"
      >
        <div className="mb-8 max-w-2xl">
          <h3 className="flex items-center gap-2 text-xl font-semibold tracking-[-0.02em]">
            <active.Icon size={22} variant="Bulk" color="#5865f2" aria-hidden="true" />
            {active.title}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-white/55">{active.description}</p>
        </div>
        <Demo />
      </div>
    </section>
  );
}
