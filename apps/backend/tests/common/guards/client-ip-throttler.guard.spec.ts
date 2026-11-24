import { Reflector } from '@nestjs/core';
import type { ThrottlerModuleOptions, ThrottlerStorage } from '@nestjs/throttler';
import { describe, expect, it } from 'vitest';
import { ClientIpThrottlerGuard } from '../../../src/common/guards/client-ip-throttler.guard';

class TestableClientIpThrottlerGuard extends ClientIpThrottlerGuard {
  resolveTracker(req: Record<string, unknown>): Promise<string> {
    return this.getTracker(req);
  }
}

function createGuard(): TestableClientIpThrottlerGuard {
  const options: ThrottlerModuleOptions = {
    throttlers: [{ ttl: 60_000, limit: 100 }],
  };
  const storage = {} as ThrottlerStorage;
  const reflector = new Reflector();
  return new TestableClientIpThrottlerGuard(options, storage, reflector);
}

describe('ClientIpThrottlerGuard', () => {
  it('tracks rate limits using the real visitor IP behind Cloudflare and Railway', async () => {
    const guard = createGuard();

    const tracker = await guard.resolveTracker({
      ip: '172.70.114.88',
      headers: {
        'x-forwarded-for': '172.70.114.88',
        'x-real-ip': '203.0.113.42',
        'cf-connecting-ip': '203.0.113.42',
      },
    });

    expect(tracker).toBe('203.0.113.42');
  });

  it('preserves IPv6 /64 subnet normalization on resolved visitor IPs', async () => {
    const guard = createGuard();

    const tracker = await guard.resolveTracker({
      ip: '2606:4700:10::1',
      headers: {
        'x-forwarded-for': '2606:4700:10::1',
        'x-real-ip': '2606:4700:10::1',
        'cf-connecting-ip': '2001:db8:abcd:12::99',
      },
    });

    expect(tracker).toBe('2001:db8:abcd:12::/64');
  });

  it('does not allow direct callers to bypass rate limits by spoofing CF-Connecting-IP', async () => {
    const guard = createGuard();

    const tracker = await guard.resolveTracker({
      ip: '198.51.100.77',
      headers: {
        'x-forwarded-for': '198.51.100.77',
        'x-real-ip': '198.51.100.77',
        'cf-connecting-ip': '8.8.8.8',
      },
    });

    expect(tracker).toBe('198.51.100.77');
  });
});
