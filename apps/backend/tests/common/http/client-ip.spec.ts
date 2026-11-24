import { describe, expect, it } from 'vitest';
import {
  extractClientIp,
  isCloudflareIp,
  normalizeClientIp,
} from '../../../src/common/http/client-ip';

describe('normalizeClientIp', () => {
  it('normalizes valid IPv4 and IPv6 addresses', () => {
    expect(normalizeClientIp(' 203.0.113.42 ')).toBe('203.0.113.42');
    expect(normalizeClientIp('2001:DB8::1')).toBe('2001:db8::1');
    expect(normalizeClientIp('::1')).toBe('::1');
  });

  it('strips IPv4-mapped IPv6 prefixes, brackets, ports, and zone IDs', () => {
    expect(normalizeClientIp('::ffff:203.0.113.42')).toBe('203.0.113.42');
    expect(normalizeClientIp('::FFFF:127.0.0.1')).toBe('127.0.0.1');
    expect(normalizeClientIp('0:0:0:0:0:ffff:198.51.100.9')).toBe('198.51.100.9');
    expect(normalizeClientIp('203.0.113.42:54321')).toBe('203.0.113.42');
    expect(normalizeClientIp('[2001:db8::42]')).toBe('2001:db8::42');
    expect(normalizeClientIp('[2001:db8::42]:443')).toBe('2001:db8::42');
    expect(normalizeClientIp('fe80::1%eth0')).toBe('fe80::1');
  });

  it('rejects empty, malformed, or non-IP values', () => {
    expect(normalizeClientIp(undefined)).toBeNull();
    expect(normalizeClientIp(null)).toBeNull();
    expect(normalizeClientIp('')).toBeNull();
    expect(normalizeClientIp('   ')).toBeNull();
    expect(normalizeClientIp('not-an-ip')).toBeNull();
    expect(normalizeClientIp('999.0.0.1')).toBeNull();
    expect(normalizeClientIp('203.0.113.42:99999')).toBeNull();
    expect(normalizeClientIp('[2001:db8::1]junk')).toBeNull();
    expect(normalizeClientIp('fe80::1%bad zone')).toBeNull();
  });
});

describe('isCloudflareIp', () => {
  it('matches official Cloudflare IPv4 and IPv6 edge ranges', () => {
    expect(isCloudflareIp('172.70.114.88')).toBe(true);
    expect(isCloudflareIp('162.158.74.12')).toBe(true);
    expect(isCloudflareIp('104.21.55.10')).toBe(true);
    expect(isCloudflareIp('::ffff:173.245.48.10')).toBe(true);
    expect(isCloudflareIp('2606:4700:10::1')).toBe(true);
    expect(isCloudflareIp('2a06:98c0:3600::103')).toBe(true);
  });

  it('does not match non-Cloudflare or invalid addresses', () => {
    expect(isCloudflareIp('203.0.113.42')).toBe(false);
    expect(isCloudflareIp('198.51.100.77')).toBe(false);
    expect(isCloudflareIp('127.0.0.1')).toBe(false);
    expect(isCloudflareIp('100.64.1.5')).toBe(false);
    expect(isCloudflareIp('2001:db8::1')).toBe(false);
    expect(isCloudflareIp('invalid')).toBe(false);
  });
});

describe('extractClientIp', () => {
  it('returns the visitor IP when Cloudflare IPv4 proxies through Railway (X-Real-IP mapped)', () => {
    const ip = extractClientIp({
      ip: '172.70.114.88',
      headers: {
        'x-forwarded-for': '172.70.114.88',
        'x-real-ip': '203.0.113.42',
        'cf-connecting-ip': '203.0.113.42',
      },
      socket: { remoteAddress: '127.0.0.1' },
    });

    expect(ip).toBe('203.0.113.42');
  });

  it('returns CF-Connecting-IP when both X-Real-IP and X-Forwarded-For hold a Cloudflare IPv4', () => {
    const ip = extractClientIp({
      ip: '162.158.74.12',
      headers: {
        'x-forwarded-for': '162.158.74.12',
        'x-real-ip': '162.158.74.12',
        'cf-connecting-ip': '203.0.113.42',
      },
      socket: { remoteAddress: '127.0.0.1' },
    });

    expect(ip).toBe('203.0.113.42');
  });

  it('returns CF-Connecting-IP when Cloudflare connects to Railway over IPv6', () => {
    const ip = extractClientIp({
      ip: '2606:4700:10::1',
      headers: {
        'x-forwarded-for': '2606:4700:10::1',
        'x-real-ip': '2606:4700:10::1',
        'cf-connecting-ip': '2001:db8::99',
      },
      socket: { remoteAddress: '127.0.0.1' },
    });

    expect(ip).toBe('2001:db8::99');
  });

  it('skips Railway internal CGNAT and loopback hops when verifying the Cloudflare peer', () => {
    const ip = extractClientIp({
      ip: '172.70.114.88',
      headers: {
        'x-forwarded-for': '172.70.114.88, 100.64.1.5, 127.0.0.1',
        'x-real-ip': '172.70.114.88',
        'cf-connecting-ip': '198.51.100.25',
      },
      socket: { remoteAddress: '::ffff:127.0.0.1' },
    });

    expect(ip).toBe('198.51.100.25');
  });

  it('supports True-Client-IP as a fallback when verified behind Cloudflare', () => {
    const ip = extractClientIp({
      ip: '172.70.114.88',
      headers: {
        'x-forwarded-for': '172.70.114.88',
        'x-real-ip': '172.70.114.88',
        'true-client-ip': '198.51.100.33',
      },
    });

    expect(ip).toBe('198.51.100.33');
  });

  it('blocks spoofed CF-Connecting-IP when a caller hits Railway directly without Cloudflare', () => {
    const ip = extractClientIp({
      ip: '198.51.100.77',
      headers: {
        'x-forwarded-for': '198.51.100.77',
        'x-real-ip': '198.51.100.77',
        'cf-connecting-ip': '8.8.8.8',
      },
      socket: { remoteAddress: '127.0.0.1' },
    });

    expect(ip).toBe('198.51.100.77');
  });

  it('ignores a spoofed Cloudflare IP prepended to X-Forwarded-For by a direct client', () => {
    const ip = extractClientIp({
      ip: '172.70.114.88',
      headers: {
        'x-forwarded-for': '172.70.114.88, 198.51.100.77',
        'x-real-ip': '198.51.100.77',
        'cf-connecting-ip': '8.8.8.8',
      },
      socket: { remoteAddress: '127.0.0.1' },
    });

    expect(ip).toBe('198.51.100.77');
  });

  it('returns X-Real-IP for direct Railway requests without Cloudflare', () => {
    const ip = extractClientIp({
      ip: '198.51.100.77',
      headers: {
        'x-forwarded-for': '198.51.100.77',
        'x-real-ip': '198.51.100.77',
      },
    });

    expect(ip).toBe('198.51.100.77');
  });

  it('ignores malformed proxy headers and falls back safely to Fastify IP or socket', () => {
    expect(
      extractClientIp({
        ip: '::ffff:203.0.113.10',
        headers: {
          'x-real-ip': 'not-an-ip',
          'cf-connecting-ip': 'spoofed\r\nheader',
        },
      }),
    ).toBe('203.0.113.10');

    expect(
      extractClientIp({
        headers: {},
        socket: { remoteAddress: '::ffff:127.0.0.1' },
      }),
    ).toBe('127.0.0.1');

    expect(extractClientIp({})).toBeNull();
  });

  it('handles case-insensitive headers and array header values', () => {
    const ip = extractClientIp({
      ip: '172.70.114.88',
      headers: {
        'X-Real-IP': '172.70.114.88',
        'CF-Connecting-IP': ['192.0.2.1', '203.0.113.99'],
      },
    });

    expect(ip).toBe('203.0.113.99');
  });
});
