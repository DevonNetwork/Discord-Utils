import { describe, expect, it } from 'vitest';
import { cleanDisplayName } from '@/lib/showcase-profile';

describe('cleanDisplayName', () => {
  it('drops leading sort characters and collapses spaces', () => {
    expect(cleanDisplayName('!                           Meer')).toBe('Meer');
    expect(cleanDisplayName('Mod  Team')).toBe('Mod Team');
  });

  it('keeps names that are only symbols', () => {
    expect(cleanDisplayName(' !!! ')).toBe('!!!');
  });
});
