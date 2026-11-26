import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  parseUserAgent,
  type AccountSession,
  type AccountSessionsResponse,
  type AppLanguage,
  type AuthMeResponse,
  type AuthSessionSummary,
  type AuthUser,
  type LogoutResponse,
  type RevokeSessionsResponse,
  type UpdateLanguagePreferenceResponse,
} from '@discord-utils/shared';
import { OAuthService } from '../oauth/oauth.service';
import type { SessionDocument } from '../sessions/schemas/session.schema';
import { SessionsService } from '../sessions/sessions.service';
import type { UserDocument } from '../users/schemas/user.schema';
import { UsersService, type UpsertDiscordUserInput } from '../users/users.service';
import { DiscordOAuthClient, type DiscordUserProfile } from './discord-oauth.client';

const PROFILE_SYNC_TTL_MS = 5 * 60 * 1000;
const FORCE_REFRESH_COOLDOWN_MS = 15 * 1000;
const FAILED_SYNC_BACKOFF_MS = 60 * 1000;
const TOKEN_EXPIRY_SKEW_MS = 60 * 1000;
const MAX_TRACKED_FAILED_SYNCS = 1_000;

export interface AuthenticatedContext {
  user: UserDocument;
  session: SessionDocument;
}

export interface AuthRequestContext {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AuthorizationRequest {
  state: string;
  authorizeUrl: string;
}

export interface CompletedLoginResult {
  rawToken: string;
  auth: AuthMeResponse;
}

export interface GetAuthenticatedProfileOptions {
  forceRefresh?: boolean;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly inFlightProfileSyncs = new Map<string, Promise<UserDocument>>();
  private readonly lastFailedSyncAt = new Map<string, number>();

  constructor(
    private readonly discordOAuthClient: DiscordOAuthClient,
    private readonly usersService: UsersService,
    private readonly oauthService: OAuthService,
    private readonly sessionsService: SessionsService,
  ) {}

  isDiscordOAuthConfigured(): boolean {
    return this.discordOAuthClient.isConfigured();
  }

  createAuthorizationRequest(): AuthorizationRequest {
    const state = randomBytes(32).toString('hex');
    const authorizeUrl = this.discordOAuthClient.buildAuthorizeUrl(state);
    return { state, authorizeUrl };
  }

  verifyOAuthState(expectedState: string | undefined, receivedState: string | undefined): boolean {
    if (!expectedState || !receivedState) {
      return false;
    }

    const expectedBuf = Buffer.from(expectedState, 'utf8');
    const receivedBuf = Buffer.from(receivedState, 'utf8');

    if (expectedBuf.length !== receivedBuf.length) {
      return false;
    }

    return timingSafeEqual(expectedBuf, receivedBuf);
  }

  async completeDiscordCallback(
    code: string,
    context: AuthRequestContext,
  ): Promise<CompletedLoginResult> {
    const now = new Date();
    const tokenResponse = await this.discordOAuthClient.exchangeCodeForTokens(code);
    const discordProfile = await this.discordOAuthClient.fetchCurrentUser(
      tokenResponse.access_token,
    );

    const user = await this.usersService.upsertFromDiscord(
      this.mapDiscordProfile(discordProfile),
      now,
    );

    await this.oauthService.upsertDiscordTokens(
      {
        userId: user._id,
        discordId: discordProfile.id,
        accessToken: tokenResponse.access_token,
        refreshToken: tokenResponse.refresh_token ?? null,
        tokenType: tokenResponse.token_type,
        scopes: this.parseScopes(tokenResponse.scope),
        expiresAt: new Date(now.getTime() + tokenResponse.expires_in * 1000),
      },
      now,
    );

    this.lastFailedSyncAt.delete(discordProfile.id);

    const { rawToken, session } = await this.sessionsService.createSession(
      {
        userId: user._id,
        discordId: discordProfile.id,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      now,
    );

    return {
      rawToken,
      auth: {
        authenticated: true,
        user: this.toAuthUser(user),
        session: this.toAuthSessionSummary(session),
      },
    };
  }

  async resolveAuthenticatedContext(
    rawToken: string | undefined,
    clientIp: string | null,
  ): Promise<AuthenticatedContext> {
    if (!rawToken) {
      throw new UnauthorizedException('Not authenticated');
    }

    const now = new Date();
    const session = await this.sessionsService.validateAndTouchSession(rawToken, clientIp, now);
    if (!session) {
      throw new UnauthorizedException('Session is invalid or expired');
    }

    const user = await this.usersService.findById(session.userId);
    if (!user) {
      throw new UnauthorizedException('Associated user account was not found');
    }

    await this.usersService.touchLastActive(user._id, now);

    return { user, session };
  }

  async getAuthenticatedProfile(
    rawToken: string | undefined,
    clientIp: string | null,
    options?: GetAuthenticatedProfileOptions,
  ): Promise<AuthMeResponse> {
    const { user, session } = await this.resolveAuthenticatedContext(rawToken, clientIp);
    const syncedUser = await this.syncDiscordProfileIfNeeded(
      user,
      new Date(),
      options?.forceRefresh === true,
    );

    return {
      authenticated: true,
      user: this.toAuthUser(syncedUser),
      session: this.toAuthSessionSummary(session),
    };
  }

  async updatePreferredLanguage(
    rawToken: string | undefined,
    clientIp: string | null,
    language: AppLanguage,
  ): Promise<UpdateLanguagePreferenceResponse> {
    const { user } = await this.resolveAuthenticatedContext(rawToken, clientIp);
    const updatedUser = await this.usersService.updatePreferredLanguage(user._id, language);
    return {
      preferredLanguage: updatedUser?.preferredLanguage ?? language,
    };
  }

  async listSessions(
    rawToken: string | undefined,
    clientIp: string | null,
  ): Promise<AccountSessionsResponse> {
    const { user, session: current } = await this.resolveAuthenticatedContext(rawToken, clientIp);
    const sessions = await this.sessionsService.listActiveSessionsForUser(user._id);

    return {
      currentSessionId: current.sessionId,
      sessions: sessions.map((session) => this.toAccountSession(session, current.sessionId)),
    };
  }

  async revokeSession(
    rawToken: string | undefined,
    clientIp: string | null,
    sessionId: string,
  ): Promise<RevokeSessionsResponse> {
    const { user, session: current } = await this.resolveAuthenticatedContext(rawToken, clientIp);
    if (sessionId === current.sessionId) {
      throw new BadRequestException('Use log out to end the session you are using now.');
    }

    const now = new Date();
    const revoked = await this.sessionsService.revokeSessionForUser(user._id, sessionId, now);
    if (!revoked) {
      throw new NotFoundException('That session was not found or has already ended.');
    }

    return { revokedCount: 1, revokedAt: now.toISOString() };
  }

  async revokeOtherSessions(
    rawToken: string | undefined,
    clientIp: string | null,
  ): Promise<RevokeSessionsResponse> {
    const { user, session: current } = await this.resolveAuthenticatedContext(rawToken, clientIp);
    const now = new Date();
    const revokedCount = await this.sessionsService.revokeOtherSessionsForUser(
      user._id,
      current.sessionId,
      now,
    );

    return { revokedCount, revokedAt: now.toISOString() };
  }

  async logout(rawToken: string | undefined, clientIp: string | null): Promise<LogoutResponse> {
    const now = new Date();

    if (rawToken) {
      await this.sessionsService.markSessionLoggedOut(rawToken, clientIp, 'user_logout', now);
    }

    return {
      success: true,
      loggedOutAt: now.toISOString(),
    };
  }

  private async syncDiscordProfileIfNeeded(
    user: UserDocument,
    now: Date,
    forceRefresh: boolean,
  ): Promise<UserDocument> {
    const nowMs = now.getTime();
    const lastSyncedMs = user.profileSyncedAt?.getTime() ?? null;
    const syncAgeMs = lastSyncedMs === null ? Number.POSITIVE_INFINITY : nowMs - lastSyncedMs;
    const minAgeMs = forceRefresh ? FORCE_REFRESH_COOLDOWN_MS : PROFILE_SYNC_TTL_MS;

    if (syncAgeMs < minAgeMs) {
      return user;
    }

    const failedAt = this.lastFailedSyncAt.get(user.discordId);
    const failureCooldownMs = forceRefresh ? FORCE_REFRESH_COOLDOWN_MS : FAILED_SYNC_BACKOFF_MS;
    if (failedAt !== undefined && nowMs - failedAt < failureCooldownMs) {
      return user;
    }

    const existingSync = this.inFlightProfileSyncs.get(user.discordId);
    if (existingSync) {
      return existingSync;
    }

    const syncPromise = this.performDiscordProfileSync(user, now).finally(() => {
      this.inFlightProfileSyncs.delete(user.discordId);
    });

    this.inFlightProfileSyncs.set(user.discordId, syncPromise);
    return syncPromise;
  }

  private async performDiscordProfileSync(user: UserDocument, now: Date): Promise<UserDocument> {
    try {
      const tokens = await this.oauthService.findDecryptedDiscordTokens(user.discordId);
      if (!tokens) {
        return user;
      }

      let accessToken = tokens.accessToken;
      let refreshedInThisSync = false;

      if (tokens.expiresAt.getTime() <= now.getTime() + TOKEN_EXPIRY_SKEW_MS) {
        if (!tokens.refreshToken || !this.discordOAuthClient.isConfigured()) {
          return user;
        }
        accessToken = await this.refreshAndPersistTokens(user, tokens.refreshToken, now);
        refreshedInThisSync = true;
      }

      let discordProfile: DiscordUserProfile;
      try {
        discordProfile = await this.discordOAuthClient.fetchCurrentUser(accessToken);
      } catch (error: unknown) {
        if (
          !(error instanceof UnauthorizedException) ||
          refreshedInThisSync ||
          !tokens.refreshToken ||
          !this.discordOAuthClient.isConfigured()
        ) {
          throw error;
        }

        const refreshedAccessToken = await this.refreshAndPersistTokens(
          user,
          tokens.refreshToken,
          now,
        );
        discordProfile = await this.discordOAuthClient.fetchCurrentUser(refreshedAccessToken);
      }

      const updatedUser = await this.usersService.syncFromDiscord(
        this.mapDiscordProfile(discordProfile),
        now,
      );
      this.lastFailedSyncAt.delete(user.discordId);

      return updatedUser ?? user;
    } catch (error: unknown) {
      this.recordFailedSync(user.discordId, now.getTime());
      const reason = error instanceof Error ? error.message : 'Unknown Discord profile sync error';
      this.logger.warn(
        `Skipping Discord profile sync for user ${user.discordId}; returning cached profile: ${reason}`,
      );
      return user;
    }
  }

  private async refreshAndPersistTokens(
    user: UserDocument,
    refreshToken: string,
    now: Date,
  ): Promise<string> {
    const refreshed = await this.discordOAuthClient.refreshAccessToken(refreshToken);

    await this.oauthService.upsertDiscordTokens(
      {
        userId: user._id,
        discordId: user.discordId,
        accessToken: refreshed.access_token,
        refreshToken: refreshed.refresh_token ?? refreshToken,
        tokenType: refreshed.token_type,
        scopes: this.parseScopes(refreshed.scope),
        expiresAt: new Date(now.getTime() + refreshed.expires_in * 1000),
      },
      now,
    );

    return refreshed.access_token;
  }

  private recordFailedSync(discordId: string, nowMs: number): void {
    if (this.lastFailedSyncAt.size >= MAX_TRACKED_FAILED_SYNCS) {
      for (const [key, timestamp] of this.lastFailedSyncAt.entries()) {
        if (nowMs - timestamp >= FAILED_SYNC_BACKOFF_MS) {
          this.lastFailedSyncAt.delete(key);
        }
      }
      if (this.lastFailedSyncAt.size >= MAX_TRACKED_FAILED_SYNCS) {
        this.lastFailedSyncAt.clear();
      }
    }
    this.lastFailedSyncAt.set(discordId, nowMs);
  }

  private mapDiscordProfile(profile: DiscordUserProfile): UpsertDiscordUserInput {
    return {
      discordId: profile.id,
      username: profile.username,
      globalName: profile.global_name ?? null,
      discriminator: profile.discriminator ?? null,
      avatar: profile.avatar ?? null,
      banner: profile.banner ?? null,
      accentColor: profile.accent_color ?? null,
      email: profile.email ?? null,
      verified: profile.verified ?? null,
      locale: profile.locale ?? null,
      flags: profile.flags ?? null,
      publicFlags: profile.public_flags ?? null,
      premiumType: profile.premium_type ?? null,
    };
  }

  private parseScopes(scopeString: string): string[] {
    return scopeString
      .split(/\s+/)
      .map((scope) => scope.trim())
      .filter(Boolean);
  }

  private toAuthUser(user: UserDocument): AuthUser {
    return {
      id: user._id.toString(),
      discordId: user.discordId,
      username: user.username,
      globalName: user.globalName,
      displayName: user.displayName,
      avatar: user.avatar,
      avatarUrl: user.avatarUrl,
      banner: user.banner ?? null,
      accentColor: user.accentColor ?? null,
      preferredLanguage: user.preferredLanguage ?? null,
      firstLoginAt: user.firstLoginAt.toISOString(),
      lastLoginAt: user.lastLoginAt.toISOString(),
    };
  }

  private toAccountSession(session: SessionDocument, currentSessionId: string): AccountSession {
    const userAgent = session.userAgent ?? null;
    return {
      sessionId: session.sessionId,
      isCurrent: session.sessionId === currentSessionId,
      ipAddress: session.ipAddress ?? null,
      lastIpAddress: session.lastIpAddress ?? null,
      userAgent,
      device: parseUserAgent(userAgent),
      firstLoginAt: session.firstLoginAt.toISOString(),
      lastActiveAt: session.lastActiveAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
    };
  }

  private toAuthSessionSummary(session: SessionDocument): AuthSessionSummary {
    return {
      sessionId: session.sessionId,
      isActive: session.isActive,
      status: session.status,
      firstLoginAt: session.firstLoginAt.toISOString(),
      lastActiveAt: session.lastActiveAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
    };
  }
}
