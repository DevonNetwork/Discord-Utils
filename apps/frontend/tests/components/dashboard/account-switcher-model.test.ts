import type { ConnectedAccount } from '@discord-utils/shared';
import { describe, expect, it } from 'vitest';
import { buildAccountSwitcherModel } from '@/components/dashboard/account-switcher-model';

const MAIN_USER = {
  discordId: '175928847299117063',
};

function makeConnectedAccount(
  overrides: Partial<ConnectedAccount> & Pick<ConnectedAccount, 'id' | 'discordId' | 'username'>,
): ConnectedAccount {
  return {
    globalName: overrides.username,
    displayName: overrides.username,
    avatar: null,
    avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
    banner: null,
    accentColor: null,
    isActive: false,
    addedAt: '2026-11-24T00:00:00.000Z',
    lastUsedAt: null,
    ...overrides,
  };
}

describe('buildAccountSwitcherModel', () => {
  it('always includes the main website account when no token accounts are connected', () => {
    const model = buildAccountSwitcherModel(MAIN_USER, [], null);

    expect(model.mainConnectedAccount).toBeNull();
    expect(model.otherConnectedAccounts).toEqual([]);
    expect(model.isMainSelected).toBe(true);
    expect(model.isUsingMainAsActiveToken).toBe(false);
    expect(model.isUsingDifferentTokenAccount).toBe(false);
    expect(model.totalSwitchableCount).toBe(1);
  });

  it('keeps the main account visible when an alt token account is active', () => {
    const altAccount = makeConnectedAccount({
      id: 'acc-alt-1',
      discordId: '999999999999999999',
      username: 'alt_user',
      isActive: true,
    });

    const model = buildAccountSwitcherModel(MAIN_USER, [altAccount], altAccount);

    expect(model.mainConnectedAccount).toBeNull();
    expect(model.otherConnectedAccounts).toEqual([altAccount]);
    expect(model.isMainSelected).toBe(false);
    expect(model.isUsingMainAsActiveToken).toBe(false);
    expect(model.isUsingDifferentTokenAccount).toBe(true);
    expect(model.totalSwitchableCount).toBe(2);
  });

  it('deduplicates the main account when its token is also linked alongside an alt account', () => {
    const mainToken = makeConnectedAccount({
      id: 'acc-main',
      discordId: MAIN_USER.discordId,
      username: 'main_user',
      isActive: true,
    });
    const altAccount = makeConnectedAccount({
      id: 'acc-alt-2',
      discordId: '888888888888888888',
      username: 'second_alt',
      isActive: false,
    });

    const model = buildAccountSwitcherModel(MAIN_USER, [mainToken, altAccount], mainToken);

    expect(model.mainConnectedAccount).toEqual(mainToken);
    expect(model.otherConnectedAccounts).toEqual([altAccount]);
    expect(model.isMainSelected).toBe(true);
    expect(model.isUsingMainAsActiveToken).toBe(true);
    expect(model.isUsingDifferentTokenAccount).toBe(false);
    expect(model.totalSwitchableCount).toBe(2);
  });

  it('marks main as selected when alt accounts exist but none is active', () => {
    const altAccount = makeConnectedAccount({
      id: 'acc-alt-1',
      discordId: '999999999999999999',
      username: 'alt_user',
      isActive: false,
    });

    const model = buildAccountSwitcherModel(MAIN_USER, [altAccount], null);

    expect(model.isMainSelected).toBe(true);
    expect(model.isUsingDifferentTokenAccount).toBe(false);
    expect(model.otherConnectedAccounts).toEqual([altAccount]);
    expect(model.totalSwitchableCount).toBe(2);
  });
});
