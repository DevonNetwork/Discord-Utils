import { describe, expect, it } from 'vitest';
import { checkBotToken } from '@/lib/bot-token';

const OWN_ID = '175928847299117063';
const BOT_ID = '218779355461976064';

function fakeToken(id: string): string {
  return `${btoa(id).replace(/=+$/, '')}.${'b'.repeat(6)}.${'c'.repeat(38)}`;
}

describe('checkBotToken', () => {
  it('accepts a bot token and strips whitespace and the Bot prefix', () => {
    const token = fakeToken(BOT_ID);
    expect(checkBotToken(`  Bot ${token} `, [OWN_ID])).toEqual({ status: 'ok', token });
  });

  it('flags a token that belongs to one of the user accounts', () => {
    expect(checkBotToken(fakeToken(OWN_ID), [BOT_ID, OWN_ID])).toEqual({ status: 'account' });
  });

  it('rejects empty, malformed and header-breaking values', () => {
    for (const value of ['', 'nope', 'a.b.c', `${fakeToken(BOT_ID)}\r\nX: 1`]) {
      expect(checkBotToken(value, [])).toEqual({ status: 'invalid' });
    }
  });
});
