import { describe, expect, it } from 'vitest';
import { parseDiscordInline, parseDiscordMarkdown } from '@/lib/discord-markdown';

describe('parseDiscordInline', () => {
  it('parses nested bold, italic, underline, strike and spoiler', () => {
    expect(parseDiscordInline('**bold *both***')).toEqual([
      {
        type: 'bold',
        children: [
          { type: 'text', value: 'bold ' },
          { type: 'italic', children: [{ type: 'text', value: 'both' }] },
        ],
      },
    ]);
    expect(parseDiscordInline('__u__ ~~s~~ ||secret||')).toEqual([
      { type: 'underline', children: [{ type: 'text', value: 'u' }] },
      { type: 'text', value: ' ' },
      { type: 'strike', children: [{ type: 'text', value: 's' }] },
      { type: 'text', value: ' ' },
      { type: 'spoiler', children: [{ type: 'text', value: 'secret' }] },
    ]);
  });

  it('keeps inline code literal', () => {
    expect(parseDiscordInline('run `**not bold**` now')).toEqual([
      { type: 'text', value: 'run ' },
      { type: 'code', value: '**not bold**' },
      { type: 'text', value: ' now' },
    ]);
  });

  it('parses masked links only for http(s) targets', () => {
    expect(parseDiscordInline('[docs](https://discord.com)')).toEqual([
      { type: 'link', href: 'https://discord.com', children: [{ type: 'text', value: 'docs' }] },
    ]);
    expect(parseDiscordInline('[x](javascript:alert(1))')).toEqual([
      { type: 'text', value: '[x](javascript:alert(1))' },
    ]);
  });

  it('parses static and animated custom emoji', () => {
    expect(
      parseDiscordInline('hi <:wawa:1224165545222471712> <a:spin:123456789012345678>'),
    ).toEqual([
      { type: 'text', value: 'hi ' },
      { type: 'emoji', id: '1224165545222471712', name: 'wawa', animated: false },
      { type: 'text', value: ' ' },
      { type: 'emoji', id: '123456789012345678', name: 'spin', animated: true },
    ]);
    expect(parseDiscordInline('<:bad:12>')).toEqual([{ type: 'text', value: '<:bad:12>' }]);
  });

  it('parses Discord timestamps with a default style', () => {
    expect(parseDiscordInline('<t:1700000000:R> <t:1700000000>')).toEqual([
      { type: 'timestamp', unixSeconds: 1700000000, style: 'R' },
      { type: 'text', value: ' ' },
      { type: 'timestamp', unixSeconds: 1700000000, style: 'f' },
    ]);
  });

  it('leaves unmatched delimiters and escapes as text', () => {
    expect(parseDiscordInline('2 * 3 and **open')).toEqual([
      { type: 'text', value: '2 * 3 and **open' },
    ]);
    expect(parseDiscordInline('\\*literal\\*')).toEqual([{ type: 'text', value: '*literal*' }]);
  });
});

describe('parseDiscordMarkdown', () => {
  it('parses headings, subtext and paragraphs', () => {
    const blocks = parseDiscordMarkdown('# Title\n-# small print\nhello\nworld');
    expect(blocks.map((block) => block.type)).toEqual(['heading', 'subtext', 'paragraph']);
    expect(blocks[0]).toMatchObject({ type: 'heading', level: 1 });
    expect(blocks[2]).toEqual({
      type: 'paragraph',
      children: [{ type: 'text', value: 'hello\nworld' }],
    });
  });

  it('parses fenced code blocks with a language', () => {
    expect(parseDiscordMarkdown('```js\nconst a = 1;\n```')).toEqual([
      { type: 'codeblock', language: 'js', value: 'const a = 1;' },
    ]);
  });

  it('treats an unclosed fence as a paragraph', () => {
    expect(parseDiscordMarkdown('```js')[0]?.type).toBe('paragraph');
  });

  it('parses single-line and multi-line quotes', () => {
    expect(parseDiscordMarkdown('> one\n> two\nafter')).toEqual([
      {
        type: 'quote',
        blocks: [{ type: 'paragraph', children: [{ type: 'text', value: 'one\ntwo' }] }],
      },
      { type: 'paragraph', children: [{ type: 'text', value: 'after' }] },
    ]);
    expect(parseDiscordMarkdown('>>> all\nof this')[0]).toMatchObject({ type: 'quote' });
  });

  it('groups ordered and unordered list items', () => {
    const blocks = parseDiscordMarkdown('- a\n- b\n1. c');
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({ type: 'list', ordered: false });
    expect(blocks[1]).toMatchObject({ type: 'list', ordered: true });
  });

  it('requires a space after # for headings', () => {
    expect(parseDiscordMarkdown('#hashtag')[0]?.type).toBe('paragraph');
  });
});
