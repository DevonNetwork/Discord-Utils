import type { DiscordTimestampStyle } from '@/lib/timestamp-utils';

export type MarkdownInline =
  | { type: 'text'; value: string }
  | { type: 'bold' | 'italic' | 'underline' | 'strike' | 'spoiler'; children: MarkdownInline[] }
  | { type: 'code'; value: string }
  | { type: 'link'; href: string; children: MarkdownInline[] }
  | { type: 'timestamp'; unixSeconds: number; style: DiscordTimestampStyle }
  | { type: 'emoji'; id: string; name: string; animated: boolean };

export type MarkdownBlock =
  | { type: 'paragraph'; children: MarkdownInline[] }
  | { type: 'heading'; level: 1 | 2 | 3; children: MarkdownInline[] }
  | { type: 'subtext'; children: MarkdownInline[] }
  | { type: 'quote'; blocks: MarkdownBlock[] }
  | { type: 'list'; ordered: boolean; items: MarkdownInline[][] }
  | { type: 'codeblock'; language: string; value: string };

type WrapType = 'bold' | 'italic' | 'underline' | 'strike' | 'spoiler';

const WRAPPERS: readonly { delimiter: string; type: WrapType }[] = [
  { delimiter: '||', type: 'spoiler' },
  { delimiter: '**', type: 'bold' },
  { delimiter: '__', type: 'underline' },
  { delimiter: '~~', type: 'strike' },
  { delimiter: '*', type: 'italic' },
  { delimiter: '_', type: 'italic' },
];

const TIMESTAMP_PATTERN = /^<t:(-?\d{1,13})(?::([tTdDfFR]))?>/;
const CUSTOM_EMOJI_PATTERN = /^<(a?):([\w~]{1,32}):(\d{17,20})>/;
const LINK_PATTERN = /^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/;
const HEADING_PATTERN = /^(#{1,3}) (.+)$/;
const SUBTEXT_PATTERN = /^-# (.+)$/;
const LIST_PATTERN = /^(\s*)([-*]|\d+\.) (.+)$/;

function pushText(nodes: MarkdownInline[], value: string) {
  if (!value) return;
  const last = nodes[nodes.length - 1];
  if (last?.type === 'text') {
    last.value += value;
  } else {
    nodes.push({ type: 'text', value });
  }
}

function findClosing(source: string, delimiter: string, from: number): number {
  let index = source.indexOf(delimiter, from);
  while (index !== -1) {
    const isDoubledSingle =
      delimiter.length === 1 &&
      (source[index + 1] === delimiter || source[index - 1] === delimiter);
    if (index > from && !isDoubledSingle) {
      const repeatChar = delimiter.charAt(0);
      while (delimiter.length > 1 && source.charAt(index + delimiter.length) === repeatChar) {
        index += 1;
      }
      return index;
    }
    index = source.indexOf(delimiter, index + 1);
  }
  return -1;
}

export function parseDiscordInline(source: string): MarkdownInline[] {
  const nodes: MarkdownInline[] = [];
  let position = 0;

  while (position < source.length) {
    const rest = source.slice(position);

    if (rest.startsWith('\\') && rest.length > 1) {
      pushText(nodes, rest.charAt(1));
      position += 2;
      continue;
    }

    if (rest.startsWith('`')) {
      const end = source.indexOf('`', position + 1);
      if (end > position + 1) {
        nodes.push({ type: 'code', value: source.slice(position + 1, end) });
        position = end + 1;
        continue;
      }
    }

    const timestamp = TIMESTAMP_PATTERN.exec(rest);
    if (timestamp?.[1]) {
      nodes.push({
        type: 'timestamp',
        unixSeconds: Number(timestamp[1]),
        style: (timestamp[2] as DiscordTimestampStyle | undefined) ?? 'f',
      });
      position += timestamp[0].length;
      continue;
    }

    const emoji = CUSTOM_EMOJI_PATTERN.exec(rest);
    if (emoji?.[2] && emoji[3]) {
      nodes.push({ type: 'emoji', id: emoji[3], name: emoji[2], animated: emoji[1] === 'a' });
      position += emoji[0].length;
      continue;
    }

    const link = LINK_PATTERN.exec(rest);
    if (link?.[1] && link[2]) {
      nodes.push({ type: 'link', href: link[2], children: parseDiscordInline(link[1]) });
      position += link[0].length;
      continue;
    }

    const wrapper = WRAPPERS.find(({ delimiter }) => {
      if (!rest.startsWith(delimiter)) return false;
      if (delimiter.length === 1 && rest.charAt(1) === delimiter) return false;
      return true;
    });
    if (wrapper) {
      const start = position + wrapper.delimiter.length;
      const end = findClosing(source, wrapper.delimiter, start);
      if (end !== -1) {
        nodes.push({
          type: wrapper.type,
          children: parseDiscordInline(source.slice(start, end)),
        });
        position = end + wrapper.delimiter.length;
        continue;
      }
    }

    pushText(nodes, source.charAt(position));
    position += 1;
  }

  return nodes;
}

function parseParagraphLines(lines: string[]): MarkdownBlock {
  return { type: 'paragraph', children: parseDiscordInline(lines.join('\n')) };
}

export function parseDiscordMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push(parseParagraphLines(paragraph));
      paragraph = [];
    }
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';

    if (line.startsWith('```')) {
      const closingIndex = lines.findIndex(
        (candidate, candidateIndex) => candidateIndex > index && candidate.startsWith('```'),
      );
      if (closingIndex !== -1) {
        flushParagraph();
        blocks.push({
          type: 'codeblock',
          language: line.slice(3).trim(),
          value: lines.slice(index + 1, closingIndex).join('\n'),
        });
        index = closingIndex;
        continue;
      }
    }

    const heading = HEADING_PATTERN.exec(line);
    if (heading?.[1] && heading[2]) {
      flushParagraph();
      blocks.push({
        type: 'heading',
        level: heading[1].length as 1 | 2 | 3,
        children: parseDiscordInline(heading[2]),
      });
      continue;
    }

    const subtext = SUBTEXT_PATTERN.exec(line);
    if (subtext?.[1]) {
      flushParagraph();
      blocks.push({ type: 'subtext', children: parseDiscordInline(subtext[1]) });
      continue;
    }

    if (line.startsWith('>>> ')) {
      flushParagraph();
      const quoted = [line.slice(4), ...lines.slice(index + 1)].join('\n');
      blocks.push({ type: 'quote', blocks: parseDiscordMarkdown(quoted) });
      break;
    }

    if (line.startsWith('> ') || line === '>') {
      flushParagraph();
      const quoted: string[] = [];
      while (index < lines.length) {
        const current = lines[index] ?? '';
        if (!(current.startsWith('> ') || current === '>')) break;
        quoted.push(current.slice(2));
        index += 1;
      }
      index -= 1;
      blocks.push({ type: 'quote', blocks: parseDiscordMarkdown(quoted.join('\n')) });
      continue;
    }

    const listItem = LIST_PATTERN.exec(line);
    if (listItem?.[2] && listItem[3]) {
      flushParagraph();
      const ordered = /\d/.test(listItem[2]);
      const items: MarkdownInline[][] = [];
      while (index < lines.length) {
        const match = LIST_PATTERN.exec(lines[index] ?? '');
        if (!match?.[2] || !match[3] || /\d/.test(match[2]) !== ordered) break;
        items.push(parseDiscordInline(match[3]));
        index += 1;
      }
      index -= 1;
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    if (line.trim() === '') {
      flushParagraph();
      continue;
    }

    paragraph.push(line);
  }

  flushParagraph();
  return blocks;
}
