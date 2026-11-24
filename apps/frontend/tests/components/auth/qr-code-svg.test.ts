import { describe, expect, it } from 'vitest';
import { buildQrCodeSvgData } from '@/components/auth/qr-code-svg';

describe('buildQrCodeSvgData', () => {
  it('encodes a Discord Remote Auth URL into a valid SVG module path with quiet zone', () => {
    const url = 'https://discord.com/ra/dGVzdC1maW5nZXJwcmludC1mb3ItcXItY29kZQ';
    const data = buildQrCodeSvgData(url);

    expect(data.size).toBeGreaterThanOrEqual(21);
    expect(data.quietZone).toBe(2);
    expect(data.viewBoxSize).toBe(data.size + 4);
    expect(data.pathData.startsWith('M')).toBe(true);
    expect(data.pathData).toContain('h1v1h-1z');
  });
});
