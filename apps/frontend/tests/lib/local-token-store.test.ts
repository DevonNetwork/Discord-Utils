import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearAllCachedLocalTokens,
  clearCachedLocalToken,
  getCachedLocalToken,
  resolveLocalAccountToken,
  setCachedLocalToken,
} from '@/lib/local-token-store';

const mockFetchLocalAccountToken = vi.fn();

vi.mock('@/lib/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api-client')>();
  return {
    ...actual,
    fetchLocalAccountToken: (...args: unknown[]) => mockFetchLocalAccountToken(...args),
  };
});

const SAMPLE_ACCOUNT = {
  id: 'acc-1',
  discordId: '175928847299117063',
  username: 'devon',
  globalName: 'Devon',
  displayName: 'Devon',
  avatar: null,
  avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
};

describe('local-token-store', () => {
  beforeEach(() => {
    clearAllCachedLocalTokens();
    mockFetchLocalAccountToken.mockReset();
  });

  afterEach(() => {
    clearAllCachedLocalTokens();
  });

  it('fetches once, caches strictly in memory, and deduplicates concurrent requests', async () => {
    const setItemSpy = vi.fn();
    vi.stubGlobal('window', {
      localStorage: { setItem: setItemSpy },
      sessionStorage: { setItem: setItemSpy },
    });

    mockFetchLocalAccountToken.mockResolvedValue({
      account: SAMPLE_ACCOUNT,
      token: 'in-memory-secret-token',
    });

    const [first, second] = await Promise.all([
      resolveLocalAccountToken('acc-1'),
      resolveLocalAccountToken('acc-1'),
    ]);

    expect(mockFetchLocalAccountToken).toHaveBeenCalledTimes(1);
    expect(first.token).toBe('in-memory-secret-token');
    expect(second.token).toBe('in-memory-secret-token');
    expect(getCachedLocalToken('acc-1')?.token).toBe('in-memory-secret-token');
    expect(setItemSpy).not.toHaveBeenCalled();

    const third = await resolveLocalAccountToken('acc-1');
    expect(third.token).toBe('in-memory-secret-token');
    expect(mockFetchLocalAccountToken).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
  });

  it('supports seeding and clearing individual or all cached tokens', () => {
    setCachedLocalToken(SAMPLE_ACCOUNT, 'token-one');
    setCachedLocalToken({ ...SAMPLE_ACCOUNT, id: 'acc-2' }, 'token-two');

    expect(getCachedLocalToken('acc-1')?.token).toBe('token-one');
    expect(getCachedLocalToken('acc-2')?.token).toBe('token-two');

    clearCachedLocalToken('acc-1');
    expect(getCachedLocalToken('acc-1')).toBeNull();
    expect(getCachedLocalToken('acc-2')?.token).toBe('token-two');

    clearAllCachedLocalTokens();
    expect(getCachedLocalToken('acc-2')).toBeNull();
  });
});
