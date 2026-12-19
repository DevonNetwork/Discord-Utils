import { describe, expect, it } from 'vitest';
import {
  mapClientPointToViewport,
  mapKeyboardEventToBrowserAction,
} from '@/lib/browser-login-input';

describe('browser-login-input helpers', () => {
  describe('mapClientPointToViewport', () => {
    it('scales DOM coordinates into viewport coordinates', () => {
      const point = mapClientPointToViewport(
        260,
        350,
        { left: 100, top: 100, width: 260, height: 340 },
        { width: 520, height: 680 },
      );

      expect(point).toEqual({ x: 320, y: 500 });
    });

    it('accounts for horizontal object-contain letterboxing when container is wider than viewport aspect', () => {
      // Container is 520x560; a 520x680 image contained inside renders at 428.235x560 centered with ~45.88px sidebars.
      const rightEdgeClick = mapClientPointToViewport(
        45.88 + 428.24,
        280,
        { left: 0, top: 0, width: 520, height: 560 },
        { width: 520, height: 680 },
      );
      expect(rightEdgeClick).toEqual({ x: 520, y: 340 });

      const leftEdgeClick = mapClientPointToViewport(
        45.88,
        280,
        { left: 0, top: 0, width: 520, height: 560 },
        { width: 520, height: 680 },
      );
      expect(leftEdgeClick).toEqual({ x: 0, y: 340 });
    });

    it('clamps out-of-bounds coordinates safely within viewport edges', () => {
      const topLeft = mapClientPointToViewport(
        0,
        0,
        { left: 50, top: 50, width: 200, height: 200 },
        { width: 520, height: 680 },
      );
      const bottomRight = mapClientPointToViewport(
        999,
        999,
        { left: 50, top: 50, width: 200, height: 200 },
        { width: 520, height: 680 },
      );

      expect(topLeft).toEqual({ x: 0, y: 0 });
      expect(bottomRight).toEqual({ x: 520, y: 680 });
    });

    it('returns null for zero-dimension rectangles', () => {
      expect(
        mapClientPointToViewport(
          10,
          10,
          { left: 0, top: 0, width: 0, height: 100 },
          { width: 520, height: 680 },
        ),
      ).toBeNull();
    });
  });

  describe('mapKeyboardEventToBrowserAction', () => {
    it('maps allowed control keys and Space', () => {
      expect(
        mapKeyboardEventToBrowserAction({
          key: 'Enter',
          ctrlKey: false,
          metaKey: false,
          altKey: false,
        }),
      ).toEqual({ type: 'key', key: 'Enter' });

      expect(
        mapKeyboardEventToBrowserAction({
          key: ' ',
          ctrlKey: false,
          metaKey: false,
          altKey: false,
        }),
      ).toEqual({ type: 'key', key: 'Space' });
    });

    it('maps single printable characters to type actions', () => {
      expect(
        mapKeyboardEventToBrowserAction({
          key: '7',
          ctrlKey: false,
          metaKey: false,
          altKey: false,
        }),
      ).toEqual({ type: 'type', text: '7' });
    });

    it('ignores modifier shortcuts and unsupported keys', () => {
      expect(
        mapKeyboardEventToBrowserAction({
          key: 'v',
          ctrlKey: true,
          metaKey: false,
          altKey: false,
        }),
      ).toBeNull();

      expect(
        mapKeyboardEventToBrowserAction({
          key: 'F12',
          ctrlKey: false,
          metaKey: false,
          altKey: false,
        }),
      ).toBeNull();
    });
  });
});
