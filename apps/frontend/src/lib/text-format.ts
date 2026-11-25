export interface TextEdit {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

/**
 * Wraps the selection in a Markdown marker such as `**`, or removes the marker
 * when the selection is already wrapped. With no selection, inserts an empty
 * pair and places the caret between them.
 */
export function toggleWrap(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  marker: string,
): TextEdit {
  const start = Math.max(0, Math.min(selectionStart, selectionEnd, value.length));
  const end = Math.min(value.length, Math.max(selectionStart, selectionEnd));
  const before = value.slice(0, start);
  const selected = value.slice(start, end);
  const after = value.slice(end);
  const size = marker.length;

  if (before.endsWith(marker) && after.startsWith(marker)) {
    return {
      value: before.slice(0, -size) + selected + after.slice(size),
      selectionStart: start - size,
      selectionEnd: end - size,
    };
  }

  if (selected.length >= size * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
    const inner = selected.slice(size, -size);
    return {
      value: before + inner + after,
      selectionStart: start,
      selectionEnd: start + inner.length,
    };
  }

  return {
    value: before + marker + selected + marker + after,
    selectionStart: start + size,
    selectionEnd: end + size,
  };
}

/** Replaces the selection with text and puts the caret after it. */
export function insertText(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  text: string,
): TextEdit {
  const start = Math.max(0, Math.min(selectionStart, selectionEnd, value.length));
  const end = Math.min(value.length, Math.max(selectionStart, selectionEnd));
  const caret = start + text.length;
  return {
    value: value.slice(0, start) + text + value.slice(end),
    selectionStart: caret,
    selectionEnd: caret,
  };
}
