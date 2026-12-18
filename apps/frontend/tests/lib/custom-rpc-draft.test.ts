import { describe, expect, it } from 'vitest';
import {
  createEmptyRpcDraft,
  draftFromConfig,
  draftToInput,
  formatRpcDuration,
  isSameRpcDraft,
  resolveRpcImageUrl,
  validateRpcDraft,
} from '@/lib/custom-rpc-draft';

const APP_ID = '1234567890123456789';

describe('custom RPC draft', () => {
  it('requires an activity name', () => {
    const { config, issues } = validateRpcDraft(createEmptyRpcDraft());
    expect(config).toBeNull();
    expect(issues.appName).toBeDefined();
  });

  it('round-trips a valid draft through the shared schema', () => {
    const draft = {
      ...createEmptyRpcDraft(),
      appName: 'Elden Ring',
      details: 'Exploring',
      partySize: '2',
      partyMax: '4',
      buttons: [{ label: 'Watch', url: 'https://example.com' }],
    };
    const { config, issues } = validateRpcDraft(draft);
    expect(issues).toEqual({});
    expect(config).not.toBeNull();
    expect(isSameRpcDraft(draftFromConfig(config!), draft)).toBe(true);
  });

  it('flags party size above the party max', () => {
    const draft = { ...createEmptyRpcDraft(), appName: 'Game', partySize: '5', partyMax: '4' };
    expect(validateRpcDraft(draft).issues.partySize).toBeDefined();
  });

  it('drops stream URL and custom times when they do not apply', () => {
    const input = draftToInput({
      ...createEmptyRpcDraft(),
      appName: 'Game',
      streamUrl: 'not a url',
      startTime: 10,
      endTime: 5,
    });
    expect(input.streamUrl).toBeNull();
    expect(input.startTime).toBeNull();
    expect(input.endTime).toBeNull();
  });

  it('requires a stream URL for Streaming', () => {
    const draft = { ...createEmptyRpcDraft(), appName: 'Live', type: 1 as const };
    expect(validateRpcDraft(draft).issues.streamUrl).toBeDefined();
  });

  it('treats a blank draft field change as dirty', () => {
    const base = createEmptyRpcDraft();
    expect(isSameRpcDraft(base, { ...base })).toBe(true);
    expect(isSameRpcDraft(base, { ...base, state: 'x' })).toBe(false);
  });
});

describe('resolveRpcImageUrl', () => {
  it('passes through http links', () => {
    expect(resolveRpcImageUrl(' https://a.dev/x.png ', '')).toBe('https://a.dev/x.png');
  });

  it('maps Discord external keys to the media proxy', () => {
    expect(resolveRpcImageUrl('mp:external/abc/https/a.dev/x.png', '')).toBe(
      'https://media.discordapp.net/external/abc/https/a.dev/x.png',
    );
  });

  it('resolves asset keys only with an application ID', () => {
    expect(resolveRpcImageUrl('logo', '')).toBeNull();
    expect(resolveRpcImageUrl('logo', APP_ID)).toBe(
      `https://cdn.discordapp.com/app-assets/${APP_ID}/logo.png`,
    );
  });

  it('returns null for empty values', () => {
    expect(resolveRpcImageUrl('   ', APP_ID)).toBeNull();
  });
});

describe('formatRpcDuration', () => {
  it('formats minutes and hours', () => {
    expect(formatRpcDuration(0)).toBe('00:00');
    expect(formatRpcDuration(65_000)).toBe('01:05');
    expect(formatRpcDuration(3_725_000)).toBe('1:02:05');
  });

  it('clamps negative values', () => {
    expect(formatRpcDuration(-5000)).toBe('00:00');
  });
});
