const CUSTOM_EMOJI_PATTERN = /^<(a)?:([\w-]{2,32}):(\d{17,20})>$/;

export interface ParsedDiscordEmoji {
  kind: 'unicode' | 'custom';
  raw: string;
  name?: string;
  id?: string;
  animated?: boolean;
  cdnUrl?: string;
}

export function parseDiscordEmoji(value: string): ParsedDiscordEmoji | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const custom = CUSTOM_EMOJI_PATTERN.exec(trimmed);
  if (custom) {
    const animated = custom[1] === 'a';
    const name = custom[2] ?? 'emoji';
    const id = custom[3] ?? '';
    return {
      kind: 'custom',
      raw: trimmed,
      name,
      id,
      animated,
      cdnUrl: `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'png'}?size=48&quality=lossless`,
    };
  }

  // Unicode emoji / emoji sequences from the picker — reject plain latin words.
  if (/^[\p{Extended_Pictographic}\uFE0F\u200D\u20E3\u{1F3FB}-\u{1F3FF}]+$/u.test(trimmed)) {
    return { kind: 'unicode', raw: trimmed };
  }

  return null;
}

export function discordEmojiToApi(
  value: string | null,
): { id?: string; name: string; animated?: boolean } | null {
  if (!value?.trim()) return null;
  const parsed = parseDiscordEmoji(value);
  if (!parsed) return null;
  if (parsed.kind === 'custom' && parsed.id && parsed.name) {
    return {
      id: parsed.id,
      name: parsed.name,
      ...(parsed.animated ? { animated: true } : {}),
    };
  }
  return { name: parsed.raw };
}
