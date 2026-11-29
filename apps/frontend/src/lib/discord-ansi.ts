export const ANSI_ESCAPE = '\u001b';

export const ANSI_COLORS = [
  { key: 'gray', code: 30, hex: '#4f545c' },
  { key: 'red', code: 31, hex: '#dc322f' },
  { key: 'green', code: 32, hex: '#859900' },
  { key: 'yellow', code: 33, hex: '#b58900' },
  { key: 'blue', code: 34, hex: '#268bd2' },
  { key: 'pink', code: 35, hex: '#d33682' },
  { key: 'cyan', code: 36, hex: '#2aa198' },
  { key: 'white', code: 37, hex: '#ffffff' },
] as const;

export const ANSI_BACKGROUNDS = [
  { key: 'darkBlue', code: 40, hex: '#002b36' },
  { key: 'orange', code: 41, hex: '#cb4b16' },
  { key: 'marbleBlue', code: 42, hex: '#586e75' },
  { key: 'greyishTurquoise', code: 43, hex: '#657b83' },
  { key: 'gray', code: 44, hex: '#839496' },
  { key: 'indigo', code: 45, hex: '#6c71c4' },
  { key: 'lightGray', code: 46, hex: '#93a1a1' },
  { key: 'white', code: 47, hex: '#fdf6e3' },
] as const;

export type AnsiColor = (typeof ANSI_COLORS)[number]['key'];
export type AnsiBackground = (typeof ANSI_BACKGROUNDS)[number]['key'];

export interface AnsiStyle {
  color: AnsiColor | null;
  background: AnsiBackground | null;
  bold: boolean;
  underline: boolean;
}

export interface AnsiSegment {
  text: string;
  style: AnsiStyle;
}

export const PLAIN_STYLE: AnsiStyle = {
  color: null,
  background: null,
  bold: false,
  underline: false,
};

const ANSI_SEQUENCE = /\u001b\[([\d;]*)m/g;

export function isPlainStyle(style: AnsiStyle): boolean {
  return !style.color && !style.background && !style.bold && !style.underline;
}

export function sameStyle(a: AnsiStyle, b: AnsiStyle): boolean {
  return (
    a.color === b.color &&
    a.background === b.background &&
    a.bold === b.bold &&
    a.underline === b.underline
  );
}

export function ansiStyleCodes(style: AnsiStyle): number[] {
  const codes: number[] = [];
  if (style.bold) codes.push(1);
  if (style.underline) codes.push(4);
  if (codes.length === 0) codes.push(0);
  const color = ANSI_COLORS.find((item) => item.key === style.color);
  const background = ANSI_BACKGROUNDS.find((item) => item.key === style.background);
  if (color) codes.push(color.code);
  if (background) codes.push(background.code);
  return codes;
}

export function formatAnsi(text: string, style: AnsiStyle): string {
  if (isPlainStyle(style) || !text) return text;
  return `${ANSI_ESCAPE}[${ansiStyleCodes(style).join(';')}m${text}${ANSI_ESCAPE}[0m`;
}

export function stripAnsi(text: string): string {
  return text.replace(ANSI_SEQUENCE, '');
}

function applyCode(style: AnsiStyle, code: number): AnsiStyle {
  if (code === 0) return { ...PLAIN_STYLE };
  if (code === 1) return { ...style, bold: true };
  if (code === 4) return { ...style, underline: true };
  const color = ANSI_COLORS.find((item) => item.code === code);
  if (color) return { ...style, color: color.key };
  const background = ANSI_BACKGROUNDS.find((item) => item.code === code);
  if (background) return { ...style, background: background.key };
  return style;
}

export function parseAnsi(text: string): AnsiSegment[] {
  const segments: AnsiSegment[] = [];
  let style: AnsiStyle = { ...PLAIN_STYLE };
  let cursor = 0;

  const push = (value: string) => {
    if (!value) return;
    const last = segments[segments.length - 1];
    if (last && sameStyle(last.style, style)) last.text += value;
    else segments.push({ text: value, style });
  };

  for (const match of text.matchAll(ANSI_SEQUENCE)) {
    push(text.slice(cursor, match.index));
    const codes = (match[1] ?? '').split(';').filter(Boolean).map(Number);
    style = codes.length === 0 ? { ...PLAIN_STYLE } : codes.reduce(applyCode, style);
    cursor = match.index + match[0].length;
  }
  push(text.slice(cursor));
  return segments;
}

export function segmentsFromStyledText(text: string, styles: readonly AnsiStyle[]): AnsiSegment[] {
  const segments: AnsiSegment[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const style = styles[index] ?? PLAIN_STYLE;
    const char = text[index] ?? '';
    const last = segments[segments.length - 1];
    if (last && sameStyle(last.style, style)) last.text += char;
    else segments.push({ text: char, style });
  }
  return segments;
}

export function buildAnsi(segments: readonly AnsiSegment[]): string {
  return segments.map((segment) => formatAnsi(segment.text, segment.style)).join('');
}

export function wrapAnsiCodeBlock(body: string): string {
  return `\`\`\`ansi\n${body}\n\`\`\``;
}

export function reconcileStyles(
  previousText: string,
  previousStyles: readonly AnsiStyle[],
  nextText: string,
  brush: AnsiStyle,
): AnsiStyle[] {
  let prefix = 0;
  const maxPrefix = Math.min(previousText.length, nextText.length);
  while (prefix < maxPrefix && previousText[prefix] === nextText[prefix]) prefix += 1;

  let suffix = 0;
  const maxSuffix = Math.min(previousText.length, nextText.length) - prefix;
  while (
    suffix < maxSuffix &&
    previousText[previousText.length - 1 - suffix] === nextText[nextText.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const insertedLength = nextText.length - prefix - suffix;
  const head = previousStyles.slice(0, prefix);
  const tail = previousStyles.slice(previousText.length - suffix);
  const inserted = Array.from({ length: insertedLength }, () => brush);
  return [...head, ...inserted, ...tail];
}

export function applyStyleToRange(
  styles: readonly AnsiStyle[],
  start: number,
  end: number,
  patch: Partial<AnsiStyle>,
): AnsiStyle[] {
  return styles.map((style, index) =>
    index >= start && index < end ? { ...style, ...patch } : style,
  );
}

const RAINBOW_COLORS: readonly AnsiColor[] = ['red', 'yellow', 'green', 'cyan', 'blue', 'pink'];

export function applyRainbowToRange(
  text: string,
  styles: readonly AnsiStyle[],
  start: number,
  end: number,
): AnsiStyle[] {
  let step = 0;
  return styles.map((style, index) => {
    if (index < start || index >= end) return style;
    const char = text[index] ?? '';
    if (!char.trim()) return style;
    const color = RAINBOW_COLORS[step % RAINBOW_COLORS.length] ?? 'red';
    step += 1;
    return { ...style, color };
  });
}

export interface StyledText {
  text: string;
  styles: AnsiStyle[];
}

export function styledTextFromSegments(segments: readonly AnsiSegment[]): StyledText {
  let text = '';
  const styles: AnsiStyle[] = [];
  for (const segment of segments) {
    text += segment.text;
    for (let index = 0; index < segment.text.length; index += 1) styles.push(segment.style);
  }
  return { text, styles };
}

export function importAnsiSource(source: string): StyledText {
  const fenced = /```ansi\n([\s\S]*?)\n?```/i.exec(source);
  const body = (fenced?.[1] ?? source).replace(/\\u001b|\\x1b|\\e(?=\[)/gi, ANSI_ESCAPE);
  return styledTextFromSegments(parseAnsi(body));
}
