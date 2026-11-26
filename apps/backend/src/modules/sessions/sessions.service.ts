import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import type { AppEnv } from '../../config/env.validation';
import { Session, type SessionDocument } from './schemas/session.schema';

const MAX_LISTED_SESSIONS = 50;

export interface CreateSessionInput {
  userId: Types.ObjectId;
  discordId: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface CreatedSessionResult {
  rawToken: string;
  session: SessionDocument;
}

@Injectable()
export class SessionsService {
  constructor(
    @InjectModel(Session.name)
    private readonly sessionModel: Model<SessionDocument>,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  hashSessionToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  async createSession(
    input: CreateSessionInput,
    now: Date = new Date(),
  ): Promise<CreatedSessionResult> {
    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = this.hashSessionToken(rawToken);
    const ttlMs = this.configService.get('SESSION_TTL_MS', { infer: true });
    const expiresAt = new Date(now.getTime() + ttlMs);

    const session = await this.sessionModel.create({
      sessionId: randomUUID(),
      tokenHash,
      userId: input.userId,
      discordId: input.discordId,
      isActive: true,
      status: 'active',
      firstLoginAt: now,
      lastActiveAt: now,
      expiresAt,
      loggedOutAt: null,
      logoutReason: null,
      ipAddress: input.ipAddress,
      lastIpAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    return { rawToken, session };
  }

  async validateAndTouchSession(
    rawToken: string,
    clientIp: string | null,
    now: Date = new Date(),
  ): Promise<SessionDocument | null> {
    if (!rawToken || rawToken.trim().length === 0) {
      return null;
    }

    const tokenHash = this.hashSessionToken(rawToken);
    const session = await this.sessionModel
      .findOne({ tokenHash, isActive: true, status: 'active' })
      .exec();

    if (!session) {
      return null;
    }

    if (session.expiresAt.getTime() <= now.getTime()) {
      await this.sessionModel
        .updateOne(
          { _id: session._id },
          {
            $set: {
              isActive: false,
              status: 'expired',
              loggedOutAt: now,
              logoutReason: 'expired',
              lastActiveAt: now,
              ...(clientIp ? { lastIpAddress: clientIp } : {}),
            },
          },
        )
        .exec();

      return null;
    }

    const updated = await this.sessionModel
      .findOneAndUpdate(
        { _id: session._id, isActive: true, status: 'active' },
        {
          $set: {
            lastActiveAt: now,
            ...(clientIp ? { lastIpAddress: clientIp } : {}),
          },
        },
        { returnDocument: 'after' },
      )
      .exec();

    return updated;
  }

  /**
   * Lists unexpired active sessions for one user, most recently active first.
   */
  async listActiveSessionsForUser(
    userId: Types.ObjectId,
    now: Date = new Date(),
  ): Promise<SessionDocument[]> {
    return this.sessionModel
      .find({ userId, isActive: true, status: 'active', expiresAt: { $gt: now } })
      .sort({ lastActiveAt: -1 })
      .limit(MAX_LISTED_SESSIONS)
      .exec();
  }

  /**
   * Revokes one active session owned by the user. Returns null when the session does not
   * exist, belongs to someone else, or has already ended.
   */
  async revokeSessionForUser(
    userId: Types.ObjectId,
    sessionId: string,
    now: Date = new Date(),
  ): Promise<SessionDocument | null> {
    return this.sessionModel
      .findOneAndUpdate(
        { userId, sessionId, isActive: true },
        { $set: this.buildRevokedUpdate(now) },
        { returnDocument: 'after' },
      )
      .exec();
  }

  /**
   * Revokes every active session owned by the user except the one making the request.
   */
  async revokeOtherSessionsForUser(
    userId: Types.ObjectId,
    keepSessionId: string,
    now: Date = new Date(),
  ): Promise<number> {
    const result = await this.sessionModel
      .updateMany(
        { userId, isActive: true, sessionId: { $ne: keepSessionId } },
        { $set: this.buildRevokedUpdate(now) },
      )
      .exec();
    return result.modifiedCount;
  }

  private buildRevokedUpdate(now: Date) {
    return {
      isActive: false,
      status: 'revoked' as const,
      loggedOutAt: now,
      logoutReason: 'revoked_by_user',
    };
  }

  /**
   * Marks a session as logged out without deleting the document so historical audit metadata
   * (firstLoginAt, lastActiveAt, IP, loggedOutAt) stays preserved in MongoDB.
   */
  async markSessionLoggedOut(
    rawToken: string,
    clientIp: string | null,
    reason: string = 'user_logout',
    now: Date = new Date(),
  ): Promise<SessionDocument | null> {
    if (!rawToken || rawToken.trim().length === 0) {
      return null;
    }

    const tokenHash = this.hashSessionToken(rawToken);

    return this.sessionModel
      .findOneAndUpdate(
        { tokenHash, isActive: true },
        {
          $set: {
            isActive: false,
            status: 'logged_out',
            loggedOutAt: now,
            logoutReason: reason,
            lastActiveAt: now,
            ...(clientIp ? { lastIpAddress: clientIp } : {}),
          },
        },
        { returnDocument: 'after' },
      )
      .exec();
  }
}
