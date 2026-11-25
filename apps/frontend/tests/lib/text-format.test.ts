import { describe, expect, it } from 'vitest';
import { insertText, toggleWrap } from '@/lib/text-format';

describe('toggleWrap', () => {
  it('wraps the selected text and keeps it selected', () => {
    expect(toggleWrap('hello world', 6, 11, '**')).toEqual({
      value: 'hello **world**',
      selectionStart: 8,
      selectionEnd: 13,
    });
  });

  it('unwraps when the markers sit just outside the selection', () => {
    expect(toggleWrap('hello **world**', 8, 13, '**')).toEqual({
      value: 'hello world',
      selectionStart: 6,
      selectionEnd: 11,
    });
  });

  it('unwraps when the markers are inside the selection', () => {
    expect(toggleWrap('a ~~b~~ c', 2, 7, '~~')).toEqual({
      value: 'a b c',
      selectionStart: 2,
      selectionEnd: 3,
    });
  });

  it('inserts an empty pair with the caret inside when nothing is selected', () => {
    expect(toggleWrap('hi ', 3, 3, '__')).toEqual({
      value: 'hi ____',
      selectionStart: 5,
      selectionEnd: 5,
    });
  });

  it('handles reversed and out-of-range selections', () => {
    expect(toggleWrap('abc', 3, 1, '*').value).toBe('a*bc*');
    expect(toggleWrap('abc', -5, 99, '*').value).toBe('*abc*');
  });
});

describe('insertText', () => {
  it('replaces the selection and moves the caret after the insert', () => {
    expect(insertText('I am here', 5, 9, '🔥')).toEqual({
      value: 'I am 🔥',
      selectionStart: 7,
      selectionEnd: 7,
    });
  });

  it('inserts at the caret', () => {
    expect(insertText('ab', 1, 1, 'X').value).toBe('aXb');
  });
});
