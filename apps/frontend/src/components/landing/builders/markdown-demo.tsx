'use client';

import { useState } from 'react';
import { ChatFrame, ChatMessage, useNow } from '@/components/landing/discord-chat';
import { DiscordTextEditor } from '@/components/ui/discord-text-editor';
import { DiscordMarkdown } from '@/components/landing/discord-markdown-view';
import { Field, ToggleChip } from '@/components/landing/builders/builder-ui';

const SAMPLE = [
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
  { label: 'Bold', text: '**bold**' },
  { label: 'Italic', text: '*italic*' },
  { label: 'Underline', text: '__underline__' },
  { label: 'Strike', text: '~~strike~~' },
  { label: 'Spoiler', text: '||spoiler||' },
  { label: 'Heading', text: '\n## Heading\n' },
  { label: 'Subtext', text: '\n-# subtext\n' },
  { label: 'Quote', text: '\n> quote\n' },
  { label: 'Code block', text: '\n```\ncode\n```\n' },
  { label: 'Timestamp', text: '<t:1795633200:R>' },
] as const;

const CHEAT_SHEET = [
  ['**text**', 'Bold'],
  ['||text||', 'Spoiler, click to reveal'],
  ['# / ## / ###', 'Headings at the start of a line'],
  ['-# text', 'Small grey subtext'],
  ['```lang', 'Code block with syntax label'],
  ['[label](https://…)', 'Masked link'],
] as const;

export function MarkdownDemo() {
  const now = useNow();
  const [source, setSource] = useState(SAMPLE);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="space-y-4">
        <Field id="markdown-source" label="Message" hint={`${source.length}/4096`}>
          <DiscordTextEditor
            id="markdown-source"
            label="Message"
            rows={11}
            maxLength={4096}
            value={source}
            onChange={setSource}
          />
        </Field>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Insert formatting">
          {SNIPPETS.map((snippet) => (
            <ToggleChip
              key={snippet.label}
              pressed={false}
              onClick={() => setSource((current) => `${current}${snippet.text}`)}
            >
              + {snippet.label}
            </ToggleChip>
          ))}
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 pt-2 text-xs">
          {CHEAT_SHEET.map(([syntax, meaning]) => (
            <div key={syntax} className="contents">
              <dt>
                <code className="font-mono text-[#aab1ff]">{syntax}</code>
              </dt>
              <dd className="text-white/50">{meaning}</dd>
            </div>
          ))}
        </dl>
      </div>

      <ChatFrame channel="general" className="h-full">
        <ChatMessage now={now}>
          {source.trim() ? (
            <DiscordMarkdown source={source} now={now} />
          ) : (
            <p className="text-sm text-white/35">Start typing to see it here.</p>
          )}
        </ChatMessage>
      </ChatFrame>
    </div>
  );
}
