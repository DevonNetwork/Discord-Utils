import { describe, expect, it } from 'vitest';
import {
  decodeDiscordBrowserClientContext,
  encodeDiscordBrowserClientContext,
} from './discord-browser-context';

const CONTEXT = {
  browser: 'Chrome',
  browserVersion: '152.0.7977.167',
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36',
  os: 'Windows',
  osVersion: '10',
  locale: 'en-US',
  timezone: 'Africa/Cairo',
};

describe('discord-browser-context', () => {
  it('round-trips a browser client context through base64', () => {
    const encoded = encodeDiscordBrowserClientContext(CONTEXT);
    expect(decodeDiscordBrowserClientContext(encoded)).toEqual(CONTEXT);
  });

  it('returns null for missing, malformed, or incomplete values', () => {
    expect(decodeDiscordBrowserClientContext(null)).toBeNull();
    expect(decodeDiscordBrowserClientContext('   ')).toBeNull();
    expect(decodeDiscordBrowserClientContext('not-base64')).toBeNull();
    expect(
      decodeDiscordBrowserClientContext(encodeDiscordBrowserClientContext({ ...CONTEXT, os: '' })),
    ).toBeNull();
  });
});
