import type { ConfigService } from '@nestjs/config';
import { Types, type Model } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../../src/config/env.validation';
import type { SessionDocument } from '../../../src/modules/sessions/schemas/session.schema';
import { SessionsService } from '../../../src/modules/sessions/sessions.service';

function createConfigStub(ttlMs = 3_600_000): ConfigService<AppEnv, true> {
  return {
    get: (key: keyof AppEnv) => {
      if (key === 'SESSION_TTL_MS') {
        return ttlMs;
      }
      return undefined;
    },
  } as unknown as ConfigService<AppEnv, true>;
}

describe('SessionsService', () => {
  it('creates a new active session storing a hashed token and login metadata', async () => {
    const createMock = vi.fn().mockImplementation((doc: Record<string, unknown>) =>
      Promise.resolve({
        _id: new Types.ObjectId(),
        ...doc,
      }),
    );

    const modelStub = {
      create: createMock,
    } as unknown as Model<SessionDocument>;

    const service = new SessionsService(modelStub, createConfigStub(60_000));
    const userId = new Types.ObjectId();
    const now = new Date('2026-11-23T05:00:00.000Z');

    const result = await service.createSession(
      {
        userId,
        discordId: '175928847299117063',
        ipAddress: '203.0.113.10',
        userAgent: 'Mozilla/5.0 TestBrowser',
      },
      now,
    );

    expect(result.rawToken).toBeTruthy();
    expect(createMock).toHaveBeenCalledTimes(1);

    const inserted = createMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(inserted.tokenHash).toBe(service.hashSessionToken(result.rawToken));
    expect(inserted.tokenHash).not.toBe(result.rawToken);
    expect(inserted.isActive).toBe(true);
    expect(inserted.status).toBe('active');
    expect(inserted.firstLoginAt).toEqual(now);
    expect(inserted.lastActiveAt).toEqual(now);
    expect(inserted.expiresAt).toEqual(new Date('2026-11-23T05:01:00.000Z'));
    expect(inserted.loggedOutAt).toBeNull();
    expect(inserted.ipAddress).toBe('203.0.113.10');
    expect(inserted.lastIpAddress).toBe('203.0.113.10');
    expect(inserted.userAgent).toBe('Mozilla/5.0 TestBrowser');
  });

  it('marks an expired session inactive without deleting it and returns null', async () => {
    const sessionId = new Types.ObjectId();
    const findOneExec = vi.fn().mockResolvedValue({
      _id: sessionId,
      isActive: true,
      status: 'active',
      expiresAt: new Date('2026-11-23T04:00:00.000Z'),
    });
    const updateOneExec = vi.fn().mockResolvedValue({ modifiedCount: 1 });
    const updateOneMock = vi.fn().mockReturnValue({ exec: updateOneExec });
    const deleteOneMock = vi.fn();

    const modelStub = {
      findOne: vi.fn().mockReturnValue({ exec: findOneExec }),
      updateOne: updateOneMock,
      deleteOne: deleteOneMock,
    } as unknown as Model<SessionDocument>;

    const service = new SessionsService(modelStub, createConfigStub());
    const now = new Date('2026-11-23T05:00:00.000Z');
    const result = await service.validateAndTouchSession('raw-token', '198.51.100.7', now);

    expect(result).toBeNull();
    expect(deleteOneMock).not.toHaveBeenCalled();
    expect(updateOneMock).toHaveBeenCalledWith(
      { _id: sessionId },
      {
        $set: {
          isActive: false,
          status: 'expired',
          loggedOutAt: now,
          logoutReason: 'expired',
          lastActiveAt: now,
          lastIpAddress: '198.51.100.7',
        },
      },
    );
  });

  it('marks a session logged out without deleting the database record', async () => {
    const updatedDoc = {
      sessionId: 'sess-123',
      isActive: false,
      status: 'logged_out',
    };
    const findOneAndUpdateExec = vi.fn().mockResolvedValue(updatedDoc);
    const findOneAndUpdateMock = vi.fn().mockReturnValue({ exec: findOneAndUpdateExec });
    const deleteOneMock = vi.fn();

    const modelStub = {
      findOneAndUpdate: findOneAndUpdateMock,
      deleteOne: deleteOneMock,
    } as unknown as Model<SessionDocument>;

    const service = new SessionsService(modelStub, createConfigStub());
    const now = new Date('2026-11-23T06:00:00.000Z');
    const result = await service.markSessionLoggedOut(
      'raw-session-token',
      '198.51.100.9',
      'user_logout',
      now,
    );

    expect(result).toEqual(updatedDoc);
    expect(deleteOneMock).not.toHaveBeenCalled();
    expect(findOneAndUpdateMock).toHaveBeenCalledWith(
      {
        tokenHash: service.hashSessionToken('raw-session-token'),
        isActive: true,
      },
      {
        $set: {
          isActive: false,
          status: 'logged_out',
          loggedOutAt: now,
          logoutReason: 'user_logout',
          lastActiveAt: now,
          lastIpAddress: '198.51.100.9',
        },
      },
      { returnDocument: 'after' },
    );
  });

  it('lists only unexpired active sessions for the user, newest activity first', async () => {
    const exec = vi.fn().mockResolvedValue([{ sessionId: 'a' }]);
    const limit = vi.fn().mockReturnValue({ exec });
    const sort = vi.fn().mockReturnValue({ limit });
    const find = vi.fn().mockReturnValue({ sort });
    const service = new SessionsService(
      { find } as unknown as Model<SessionDocument>,
      createConfigStub(),
    );
    const userId = new Types.ObjectId();
    const now = new Date('2026-11-27T00:00:00.000Z');

    const result = await service.listActiveSessionsForUser(userId, now);

    expect(result).toEqual([{ sessionId: 'a' }]);
    expect(find).toHaveBeenCalledWith({
      userId,
      isActive: true,
      status: 'active',
      expiresAt: { $gt: now },
    });
    expect(sort).toHaveBeenCalledWith({ lastActiveAt: -1 });
    expect(limit).toHaveBeenCalledWith(50);
  });

  it('revokes one owned active session without deleting it', async () => {
    const exec = vi.fn().mockResolvedValue({ sessionId: 'b', status: 'revoked' });
    const findOneAndUpdate = vi.fn().mockReturnValue({ exec });
    const service = new SessionsService(
      { findOneAndUpdate } as unknown as Model<SessionDocument>,
      createConfigStub(),
    );
    const userId = new Types.ObjectId();
    const now = new Date('2026-11-27T00:00:00.000Z');

    await service.revokeSessionForUser(userId, 'b', now);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { userId, sessionId: 'b', isActive: true },
      {
        $set: {
          isActive: false,
          status: 'revoked',
          loggedOutAt: now,
          logoutReason: 'revoked_by_user',
        },
      },
      { returnDocument: 'after' },
    );
  });

  it('revokes every other active session and reports how many changed', async () => {
    const exec = vi.fn().mockResolvedValue({ modifiedCount: 3 });
    const updateMany = vi.fn().mockReturnValue({ exec });
    const service = new SessionsService(
      { updateMany } as unknown as Model<SessionDocument>,
      createConfigStub(),
    );
    const userId = new Types.ObjectId();

    const count = await service.revokeOtherSessionsForUser(userId, 'current');

    expect(count).toBe(3);
    expect(updateMany.mock.calls[0]?.[0]).toEqual({
      userId,
      isActive: true,
      sessionId: { $ne: 'current' },
    });
  });
});
