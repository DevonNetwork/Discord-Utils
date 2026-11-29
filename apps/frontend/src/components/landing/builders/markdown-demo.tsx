'use client';

import { useState } from 'react';
import { useT } from 'next-i18next/client';
import { ChatFrame, ChatMessage, useNow } from '@/components/landing/discord-chat';
import { DiscordTextEditor } from '@/components/ui/discord-text-editor';
import { DiscordMarkdown } from '@/components/landing/discord-markdown-view';
import { Field, ToggleChip } from '@/components/landing/builders/builder-ui';

export const MARKDOWN_SAMPLE = [
  '# Weekly recap',
  '-# Posted by the mod team',
  '**Bold**, *italic*, __underline__, ~~strike~~ and ||a spoiler||.',
  '> Quotes keep context tidy.',
  '- Lists work too',
  '- With `inline code`',
  '```js',
  "console.log('Hello Discord');",
  '```',
  'Learn more in the [Discord docs](https://discord.com/developers/docs).',
].join('\n');

const SNIPPETS = [
  { key: 'bold', text: '**bold**' },
  { key: 'italic', text: '*italic*' },
  { key: 'underline', text: '__underline__' },
  { key: 'strike', text: '~~strike~~' },
  { key: 'spoiler', text: '||spoiler||' },
  { key: 'heading', text: '\n## Heading\n' },
  { key: 'subtext', text: '\n-# subtext\n' },
  { key: 'quote', text: '\n> quote\n' },
  { key: 'codeBlock', text: '\n```\ncode\n```\n' },
  { key: 'timestamp', text: '<t:1795633200:R>' },
] as const;

const CHEAT_SHEET = [
  { syntax: '**text**', key: 'bold' },
  { syntax: '||text||', key: 'spoiler' },
  { syntax: '# / ## / ###', key: 'headings' },
  { syntax: '-# text', key: 'subtext' },
  { syntax: '```lang', key: 'codeBlock' },
  { syntax: '[label](https://…)', key: 'maskedLink' },
] as const;

export function MarkdownDemo({
  source: controlledSource,
  onSourceChange,
}: {
  source?: string;
  onSourceChange?: (source: string) => void;
} = {}) {
  const { t } = useT('builders');
  const now = useNow();
  const [localSource, setLocalSource] = useState(MARKDOWN_SAMPLE);
  const source = controlledSource ?? localSource;
  const setSource = (next: string | ((current: string) => string)) => {
    const value = typeof next === 'function' ? next(source) : next;
    if (onSourceChange) onSourceChange(value);
    else setLocalSource(value);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="space-y-4">
        <Field id="markdown-source" label={t('markdown.message')} hint={`${source.length}/4096`}>
          <DiscordTextEditor
            id="markdown-source"
            label={t('markdown.message')}
            rows={11}
            maxLength={4096}
            value={source}
            onChange={setSource}
          />
        </Field>

        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label={t('markdown.insertFormattingAria')}
        >
          {SNIPPETS.map((snippet) => (
            <ToggleChip
              key={snippet.key}
              pressed={false}
              onClick={() => setSource((current) => `${current}${snippet.text}`)}
            >
              + {t(`markdown.snippets.${snippet.key}`)}
            </ToggleChip>
          ))}
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 pt-2 text-xs">
          {CHEAT_SHEET.map(({ syntax, key }) => (
            <div key={syntax} className="contents">
              <dt>
                <code dir="ltr" className="inline-block font-mono text-[#aab1ff]">
                  {syntax}
                </code>
              </dt>
              <dd className="text-white/50">{t(`markdown.cheatSheet.${key}`)}</dd>
            </div>
          ))}
        </dl>
      </div>

      <ChatFrame channel="general" className="h-full">
        <ChatMessage now={now}>
          {source.trim() ? (
            <DiscordMarkdown source={source} now={now} />
          ) : (
            <p className="text-sm text-white/35">{t('markdown.emptyPreview')}</p>
          )}
        </ChatMessage>
      </ChatFrame>
    </div>
  );
}
