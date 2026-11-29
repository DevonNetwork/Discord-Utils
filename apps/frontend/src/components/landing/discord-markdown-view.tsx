'use client';

import Image from 'next/image';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  parseDiscordMarkdown,
  type MarkdownBlock,
  type MarkdownInline,
} from '@/lib/discord-markdown';
import { ANSI_BACKGROUNDS, ANSI_COLORS, parseAnsi, type AnsiSegment } from '@/lib/discord-ansi';
import { buildDiscordTimestampFormats } from '@/lib/timestamp-utils';
import { TimestampPill } from '@/components/landing/discord-chat';

function Spoiler({ children }: { children: ReactNode }) {
  const [revealed, setRevealed] = useState(false);

  if (revealed) {
    return <span className="rounded-[3px] bg-white/[0.1] px-0.5">{children}</span>;
  }

  return (
    <button
      type="button"
      aria-label="Reveal spoiler"
      onClick={() => setRevealed(true)}
      className="cursor-pointer rounded-[3px] bg-[#111116] px-0.5 text-transparent transition-colors select-none hover:bg-[#18181d] [&_*]:text-transparent"
    >
      {children}
    </button>
  );
}

export function AnsiSegments({ segments }: { segments: readonly AnsiSegment[] }) {
  return segments.map((segment, index) => {
    const color = ANSI_COLORS.find((item) => item.key === segment.style.color)?.hex;
    const background = ANSI_BACKGROUNDS.find((item) => item.key === segment.style.background)?.hex;
    return (
      <span
        key={index}
        style={{
          color,
          backgroundColor: background,
          fontWeight: segment.style.bold ? 700 : undefined,
          textDecoration: segment.style.underline ? 'underline' : undefined,
        }}
      >
        {segment.text}
      </span>
    );
  });
}

function renderInline(nodes: MarkdownInline[], now: number | null, keyPrefix = ''): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}${index}`;
    switch (node.type) {
      case 'text':
        return <span key={key}>{node.value}</span>;
      case 'bold':
        return (
          <strong key={key} className="font-semibold text-white">
            {renderInline(node.children, now, `${key}-`)}
          </strong>
        );
      case 'italic':
        return <em key={key}>{renderInline(node.children, now, `${key}-`)}</em>;
      case 'underline':
        return (
          <span key={key} className="underline">
            {renderInline(node.children, now, `${key}-`)}
          </span>
        );
      case 'strike':
        return <s key={key}>{renderInline(node.children, now, `${key}-`)}</s>;
      case 'spoiler':
        return <Spoiler key={key}>{renderInline(node.children, now, `${key}-`)}</Spoiler>;
      case 'code':
        return (
          <code
            key={key}
            className="rounded-[4px] bg-[#111116] px-1 py-0.5 font-mono text-[0.85em] text-[#dbdee1]"
          >
            {node.value}
          </code>
        );
      case 'link':
        return (
          <a
            key={key}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#00a8fc] hover:underline"
          >
            {renderInline(node.children, now, `${key}-`)}
          </a>
        );
      case 'emoji':
        return (
          <Image
            key={key}
            src={`https://cdn.discordapp.com/emojis/${node.id}.${node.animated ? 'gif' : 'webp'}?size=48`}
            alt={`:${node.name}:`}
            title={`:${node.name}:`}
            width={22}
            height={22}
            unoptimized
            draggable={false}
            className="inline-block size-[1.375em] object-contain align-[-0.3em]"
          />
        );
      case 'timestamp': {
        const ms = node.unixSeconds * 1000;
        const preview = now
          ? buildDiscordTimestampFormats(new Date(ms), new Date(now)).find(
              (format) => format.style === node.style,
            )?.preview
          : null;
        return (
          <TimestampPill key={key} ms={now ? ms : null}>
            {preview ?? `<t:${node.unixSeconds}:${node.style}>`}
          </TimestampPill>
        );
      }
    }
  });
}

const HEADING_CLASS: Record<1 | 2 | 3, string> = {
  1: 'text-2xl font-bold leading-tight',
  2: 'text-xl font-bold leading-tight',
  3: 'text-base font-bold leading-tight',
};

function renderBlocks(blocks: MarkdownBlock[], now: number | null, keyPrefix = ''): ReactNode[] {
  return blocks.map((block, index) => {
    const key = `${keyPrefix}${index}`;
    switch (block.type) {
      case 'paragraph':
        return (
          <p key={key} className="whitespace-pre-wrap break-words">
            {renderInline(block.children, now, `${key}-`)}
          </p>
        );
      case 'heading':
        return (
          <p key={key} className={`mt-1 text-white ${HEADING_CLASS[block.level]}`}>
            {renderInline(block.children, now, `${key}-`)}
          </p>
        );
      case 'subtext':
        return (
          <p key={key} className="text-xs text-white/50">
            {renderInline(block.children, now, `${key}-`)}
          </p>
        );
      case 'quote':
        return (
          <div key={key} className="flex gap-3">
            <span aria-hidden="true" className="w-1 shrink-0 rounded bg-[#4e5058]" />
            <div className="min-w-0 space-y-1">{renderBlocks(block.blocks, now, `${key}-`)}</div>
          </div>
        );
      case 'list': {
        const ListTag = block.ordered ? 'ol' : 'ul';
        return (
          <ListTag
            key={key}
            className={`space-y-0.5 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'}`}
          >
            {block.items.map((item, itemIndex) => (
              <li key={`${key}-${itemIndex}`}>{renderInline(item, now, `${key}-${itemIndex}-`)}</li>
            ))}
          </ListTag>
        );
      }
      case 'codeblock':
        return (
          <pre
            key={key}
            dir="ltr"
            className="overflow-x-auto rounded-md bg-[#111116] p-3 text-left font-mono text-[13px] leading-relaxed text-[#dbdee1]"
          >
            {block.language.toLowerCase() === 'ansi' ? (
              <code>
                <AnsiSegments segments={parseAnsi(block.value)} />
              </code>
            ) : (
              <HighlightedCode code={block.value} language={block.language} />
            )}
          </pre>
        );
    }
  });
}

function HighlightedCode({ code, language }: { code: string; language: string }) {
  const [highlighted, setHighlighted] = useState<{ key: string; html: string | null } | null>(null);
  const key = `${language}\u0000${code}`;

  useEffect(() => {
    if (!language.trim()) return;
    let cancelled = false;
    void import('@/lib/code-highlight').then(({ highlightCode }) => {
      if (!cancelled) setHighlighted({ key, html: highlightCode(code, language) });
    });
    return () => {
      cancelled = true;
    };
  }, [code, language, key]);

  const html = highlighted?.key === key ? highlighted.html : null;
  if (html === null) return <code>{code}</code>;
  return <code className="du-hljs" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function DiscordMarkdown({ source, now }: { source: string; now: number | null }) {
  const blocks = useMemo(() => parseDiscordMarkdown(source), [source]);
  return (
    <div className="space-y-1 text-[15px] leading-[1.375] text-[#dbdee1]">
      {renderBlocks(blocks, now)}
    </div>
  );
}
