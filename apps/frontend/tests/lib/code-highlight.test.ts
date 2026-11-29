import { describe, expect, it } from 'vitest';
import { highlightCode } from '@/lib/code-highlight';

describe('highlightCode', () => {
  it('highlights known languages and aliases', () => {
    expect(highlightCode('const a = 1;', 'js')).toContain('hljs-keyword');
    expect(highlightCode('print("hi")', 'PY')).toContain('hljs-string');
  });

  it('escapes HTML in the source', () => {
    const html = highlightCode('const x = "<img src=x onerror=alert(1)>";', 'js') ?? '';
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });

  it('returns null for unknown or missing languages', () => {
    expect(highlightCode('x', 'brainfuck')).toBeNull();
    expect(highlightCode('x', '')).toBeNull();
  });
});
