import { describe, expect, it } from 'vitest';
import {
  applyRainbowToRange,
  applyStyleToRange,
  buildAnsi,
  importAnsiSource,
  formatAnsi,
  parseAnsi,
  PLAIN_STYLE,
  reconcileStyles,
  segmentsFromStyledText,
  stripAnsi,
  wrapAnsiCodeBlock,
  type AnsiStyle,
} from '@/lib/discord-ansi';

const ESC = '\u001b';
const RED: AnsiStyle = { ...PLAIN_STYLE, color: 'red' };
const FULL: AnsiStyle = { color: 'red', background: 'white', bold: true, underline: true };

describe('formatAnsi', () => {
  it('matches discord-bettermarkdown output order', () => {
    expect(formatAnsi('Hello', RED)).toBe(`${ESC}[0;31mHello${ESC}[0m`);
    expect(formatAnsi('Hello', FULL)).toBe(`${ESC}[1;4;31;47mHello${ESC}[0m`);
    expect(formatAnsi('Hi', { ...PLAIN_STYLE, background: 'indigo' })).toBe(
      `${ESC}[0;45mHi${ESC}[0m`,
    );
  });

  it('leaves plain or empty text untouched', () => {
    expect(formatAnsi('Hello', PLAIN_STYLE)).toBe('Hello');
    expect(formatAnsi('', RED)).toBe('');
  });
});

describe('parseAnsi', () => {
  it('round-trips formatted segments', () => {
    const source = `a${formatAnsi('b', RED)}${formatAnsi('c', FULL)}d`;
    expect(parseAnsi(source)).toEqual([
      { text: 'a', style: PLAIN_STYLE },
      { text: 'b', style: RED },
      { text: 'c', style: FULL },
      { text: 'd', style: PLAIN_STYLE },
    ]);
  });

  it('accumulates codes until a reset', () => {
    expect(parseAnsi(`${ESC}[1m${ESC}[34mx${ESC}[mz`)).toEqual([
      { text: 'x', style: { ...PLAIN_STYLE, bold: true, color: 'blue' } },
      { text: 'z', style: PLAIN_STYLE },
    ]);
  });

  it('ignores unknown codes', () => {
    expect(parseAnsi(`${ESC}[99;31mx`)).toEqual([{ text: 'x', style: RED }]);
  });
});

describe('stripAnsi', () => {
  it('removes escape sequences', () => {
    expect(stripAnsi(`${formatAnsi('Hello', FULL)} world`)).toBe('Hello world');
  });
});

describe('styled text helpers', () => {
  it('groups characters into segments and builds ANSI', () => {
    const styles = [RED, RED, PLAIN_STYLE];
    const segments = segmentsFromStyledText('abc', styles);
    expect(segments).toEqual([
      { text: 'ab', style: RED },
      { text: 'c', style: PLAIN_STYLE },
    ]);
    expect(buildAnsi(segments)).toBe(`${ESC}[0;31mab${ESC}[0mc`);
    expect(wrapAnsiCodeBlock('x')).toBe('```ansi\nx\n```');
  });

  it('keeps styles around an edit and paints inserted text with the brush', () => {
    const styles = [RED, RED, PLAIN_STYLE];
    expect(reconcileStyles('abc', styles, 'abXc', FULL)).toEqual([RED, RED, FULL, PLAIN_STYLE]);
    expect(reconcileStyles('abc', styles, 'ac', FULL)).toEqual([RED, PLAIN_STYLE]);
    expect(reconcileStyles('abc', styles, 'aZc', FULL)).toEqual([RED, FULL, PLAIN_STYLE]);
    expect(reconcileStyles('aa', [RED, PLAIN_STYLE], 'aaa', FULL)).toHaveLength(3);
  });

  it('applies a style patch to a range', () => {
    expect(
      applyStyleToRange([PLAIN_STYLE, PLAIN_STYLE, PLAIN_STYLE], 1, 3, { color: 'red' }),
    ).toEqual([PLAIN_STYLE, RED, RED]);
  });
});

describe('rainbow and import', () => {
  it('cycles colors over visible characters only', () => {
    const styles = applyRainbowToRange('a b', [PLAIN_STYLE, PLAIN_STYLE, PLAIN_STYLE], 0, 3);
    expect(styles.map((style) => style.color)).toEqual(['red', null, 'yellow']);
  });

  it('imports a fenced ANSI block back into styled text', () => {
    const block = wrapAnsiCodeBlock(
      buildAnsi([
        { text: 'Hi', style: RED },
        { text: ' there', style: PLAIN_STYLE },
      ]),
    );
    const imported = importAnsiSource(`intro\n${block}`);
    expect(imported.text).toBe('Hi there');
    expect(imported.styles[0]).toEqual(RED);
    expect(imported.styles[3]).toEqual(PLAIN_STYLE);
  });

  it('accepts escaped \\u001b sequences pasted as text', () => {
    expect(importAnsiSource('\\u001b[0;32mok\\u001b[0m').styles[0]?.color).toBe('green');
  });
});
