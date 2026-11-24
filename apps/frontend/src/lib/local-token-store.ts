import type { ConnectedAccountSummary, LocalAccountTokenResponse } from '@discord-utils/shared';
import { fetchLocalAccountToken } from '@/lib/api-client';

/**
 * Strictly in-memory token store for Local Mode.
 *
 * Tokens live exclusively inside this module-scoped JavaScript Map for the
 * lifetime of the active browser tab and are NEVER persisted to localStorage,
 * sessionStorage, IndexedDB, cookies, or logs.
 */
const memoryTokens = new Map<string, LocalAccountTokenResponse>();
const inFlightRequests = new Map<string, Promise<LocalAccountTokenResponse>>();

export function getCachedLocalToken(accountId: string): LocalAccountTokenResponse | null {
  return memoryTokens.get(accountId) ?? null;
}

export function setCachedLocalToken(account: ConnectedAccountSummary, token: string): void {
  memoryTokens.set(account.id, { account, token });
}

export function clearCachedLocalToken(accountId: string): void {
  memoryTokens.delete(accountId);
  inFlightRequests.delete(accountId);
}

export function clearAllCachedLocalTokens(): void {
  memoryTokens.clear();
  inFlightRequests.clear();
}

/**
 * Returns the cached in-memory token for `accountId`, or requests an
 * authenticated, non-cacheable handoff from the backend and holds it in memory.
 */
export async function resolveLocalAccountToken(
  accountId: string,
  signal?: AbortSignal,
): Promise<LocalAccountTokenResponse> {
  const cached = memoryTokens.get(accountId);
  if (cached) {
    return cached;
  }

  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }

  let pending = inFlightRequests.get(accountId);
  if (!pending) {
    pending = fetchLocalAccountToken(accountId)
      .then((result) => {
        memoryTokens.set(accountId, result);
        return result;
      })
      .finally(() => {
        inFlightRequests.delete(accountId);
      });
    inFlightRequests.set(accountId, pending);
  }

  if (!signal) {
    return pending;
  }

  return new Promise<LocalAccountTokenResponse>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };

    if (signal.aborted) {
      onAbort();
      return;
    }

    signal.addEventListener('abort', onAbort, { once: true });
    pending.then(
      (result) => {
        signal.removeEventListener('abort', onAbort);
        resolve(result);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}
