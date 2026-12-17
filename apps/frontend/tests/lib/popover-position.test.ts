import { describe, expect, it } from 'vitest';
import { placePopover } from '@/lib/popover-position';

const base = {
  width: 300,
  height: 480,
  viewportWidth: 1200,
  viewportHeight: 900,
  alignEnd: false,
};

describe('placePopover', () => {
  it('opens below the trigger when it fits', () => {
    const trigger = { left: 100, right: 500, top: 200, bottom: 244 };
    expect(placePopover({ ...base, trigger })).toEqual({ left: 100, top: 252 });
  });

  it('flips above when the bottom would be cut off', () => {
    const trigger = { left: 100, right: 500, top: 600, bottom: 644 };
    expect(placePopover({ ...base, trigger })).toEqual({ left: 100, top: 112 });
  });

  it('stays inside the viewport when neither side has room', () => {
    const trigger = { left: 100, right: 500, top: 300, bottom: 344 };
    expect(placePopover({ ...base, viewportHeight: 600, trigger }).top).toBe(112);
    expect(placePopover({ ...base, viewportHeight: 400, trigger }).top).toBe(8);
  });

  it('aligns to the right edge for right-to-left layouts and clamps to narrow screens', () => {
    const trigger = { left: 100, right: 500, top: 100, bottom: 144 };
    expect(placePopover({ ...base, alignEnd: true, trigger }).left).toBe(200);
    expect(placePopover({ ...base, viewportWidth: 350, trigger }).left).toBe(42);
  });
});
