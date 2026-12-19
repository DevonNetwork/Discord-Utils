import { describe, expect, it } from 'vitest';
import {
  buildCustomRpcTimestamps,
  buildDiscordGatewayActivity,
  CustomRpcConfigInputSchema,
} from './custom-rpc';

describe('CustomRpcConfigInputSchema', () => {
  it('parses a minimal Playing activity with defaults', () => {
    const result = CustomRpcConfigInputSchema.parse({
      appName: 'Visual Studio Code',
    });

    expect(result).toEqual({
      applicationId: null,
      type: 0,
      appName: 'Visual Studio Code',
      details: null,
      state: null,
      streamUrl: null,
      timestampMode: 'none',
      startTime: null,
      endTime: null,
      imageBig: null,
      imageBigTooltip: null,
      imageSmall: null,
      imageSmallTooltip: null,
      buttons: [],
      partySize: null,
      partyMax: null,
      status: 'online',
    });
  });

  it('requires streamUrl when type is 1 (Streaming)', () => {
    const parsed = CustomRpcConfigInputSchema.safeParse({
      type: 1,
      appName: 'Live Coding',
    });

    expect(parsed.success).toBe(false);
  });

  it('validates partySize and partyMax together and enforces partySize <= partyMax', () => {
    expect(
      CustomRpcConfigInputSchema.safeParse({
        appName: 'Co-op Game',
        partySize: 2,
      }).success,
    ).toBe(false);

    expect(
      CustomRpcConfigInputSchema.safeParse({
        appName: 'Co-op Game',
        partySize: 5,
        partyMax: 4,
      }).success,
    ).toBe(false);

    expect(
      CustomRpcConfigInputSchema.safeParse({
        appName: 'Co-op Game',
        partySize: 2,
        partyMax: 4,
      }).success,
    ).toBe(true);
  });

  it('rejects custom endTime earlier than startTime', () => {
    const parsed = CustomRpcConfigInputSchema.safeParse({
      appName: 'Countdown',
      timestampMode: 'custom',
      startTime: 2_000,
      endTime: 1_000,
    });

    expect(parsed.success).toBe(false);
  });

  it('rejects non-http(s) button URLs and more than 2 buttons', () => {
    expect(
      CustomRpcConfigInputSchema.safeParse({
        appName: 'App',
        buttons: [{ label: 'Bad', url: 'javascript:alert(1)' }],
      }).success,
    ).toBe(false);

    expect(
      CustomRpcConfigInputSchema.safeParse({
        appName: 'App',
        buttons: [
          { label: 'One', url: 'https://example.com/1' },
          { label: 'Two', url: 'https://example.com/2' },
          { label: 'Three', url: 'https://example.com/3' },
        ],
      }).success,
    ).toBe(false);
  });
});

describe('buildCustomRpcTimestamps', () => {
  const fixedNow = Date.UTC(2026, 5, 15, 14, 30, 0);

  it('returns undefined for none', () => {
    expect(
      buildCustomRpcTimestamps({ timestampMode: 'none', startTime: 100, endTime: 200 }, fixedNow),
    ).toBeUndefined();
  });

  it('returns current time for now', () => {
    expect(
      buildCustomRpcTimestamps({ timestampMode: 'now', startTime: null, endTime: null }, fixedNow),
    ).toEqual({ start: fixedNow });
  });

  it('returns UTC midnight for time', () => {
    expect(
      buildCustomRpcTimestamps({ timestampMode: 'time', startTime: null, endTime: null }, fixedNow),
    ).toEqual({ start: Date.UTC(2026, 5, 15, 0, 0, 0) });
  });

  it('returns explicit start and end for custom', () => {
    expect(
      buildCustomRpcTimestamps(
        { timestampMode: 'custom', startTime: 1000, endTime: 5000 },
        fixedNow,
      ),
    ).toEqual({ start: 1000, end: 5000 });
  });
});

describe('buildDiscordGatewayActivity', () => {
  it('builds a full Discord Gateway activity payload with resolved assets, party, and buttons', () => {
    const config = CustomRpcConfigInputSchema.parse({
      applicationId: '123456789012345678',
      type: 1,
      appName: 'Streaming TypeScript',
      details: 'Building Custom RPC',
      state: 'In Workspace',
      streamUrl: 'https://twitch.tv/example',
      timestampMode: 'now',
      imageBig: 'https://example.com/big.png',
      imageBigTooltip: 'Large Tooltip',
      imageSmall: 'small_key',
      imageSmallTooltip: 'Small Tooltip',
      partySize: 2,
      partyMax: 5,
      buttons: [
        { label: 'Repo', url: 'https://github.com/example/repo' },
        { label: 'Docs', url: 'https://example.com/docs' },
      ],
    });

    const activity = buildDiscordGatewayActivity(config, {
      nowMs: 1_700_000_000_000,
      resolvedAssets: {
        imageBig: 'mp:external/abc/https/example.com/big.png',
      },
    });

    expect(activity).toEqual({
      name: 'Streaming TypeScript',
      type: 1,
      application_id: '123456789012345678',
      url: 'https://twitch.tv/example',
      details: 'Building Custom RPC',
      state: 'In Workspace',
      timestamps: { start: 1_700_000_000_000 },
      assets: {
        large_image: 'mp:external/abc/https/example.com/big.png',
        large_text: 'Large Tooltip',
        small_image: 'small_key',
        small_text: 'Small Tooltip',
      },
      party: { size: [2, 5] },
      buttons: ['Repo', 'Docs'],
      metadata: {
        button_urls: ['https://github.com/example/repo', 'https://example.com/docs'],
      },
    });
  });

  it('omits unresolved external image URLs when resolvedAssets explicitly passes null', () => {
    const config = CustomRpcConfigInputSchema.parse({
      applicationId: '123456789012345678',
      appName: 'Game',
      imageBig: 'https://example.com/missing.png',
      imageSmall: 'small_key',
    });

    const activity = buildDiscordGatewayActivity(config, {
      resolvedAssets: {
        imageBig: null,
      },
    });

    expect(activity.assets).toEqual({
      small_image: 'small_key',
    });
  });
});
