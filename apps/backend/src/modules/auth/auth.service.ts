import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { AuthMeResponse, LogoutResponse } from '@discord-utils/shared';
import { OAuthService } from '../oauth/oauth.service';
import type { SessionDocument } from '../sessions/schemas/session.schema';
import { SessionsService } from '../sessions/sessions.service';
import type { UserDocument } from '../users/schemas/user.schema';
import { UsersService } from '../users/users.service';
import { DiscordOAuthClient } from './discord-oauth.client';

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

@Injectable()
export class AuthService {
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
      {
        discordId: discordProfile.id,
        username: discordProfile.username,
        globalName: discordProfile.global_name ?? null,
        discriminator: discordProfile.discriminator ?? null,
        avatar: discordProfile.avatar ?? null,
        banner: discordProfile.banner ?? null,
        accentColor: discordProfile.accent_color ?? null,
        email: discordProfile.email ?? null,
        verified: discordProfile.verified ?? null,
        locale: discordProfile.locale ?? null,
        flags: discordProfile.flags ?? null,
        publicFlags: discordProfile.public_flags ?? null,
        premiumType: discordProfile.premium_type ?? null,
      },
      now,
    );

    const scopes = tokenResponse.scope
      .split(/\s+/)
      .map((scope) => scope.trim())
      .filter(Boolean);

    await this.oauthService.upsertDiscordTokens(
      {
        userId: user._id,
        discordId: discordProfile.id,
        accessToken: tokenResponse.access_token,
        refreshToken: tokenResponse.refresh_token ?? null,
        tokenType: tokenResponse.token_type,
        scopes,
        expiresAt: new Date(now.getTime() + tokenResponse.expires_in * 1000),
      },
      now,
    );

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
        user: {
          id: user._id.toString(),
          discordId: user.discordId,
          username: user.username,
          globalName: user.globalName,
          displayName: user.displayName,
          avatar: user.avatar,
          avatarUrl: user.avatarUrl,
          banner: user.banner ?? null,
          accentColor: user.accentColor ?? null,
          firstLoginAt: user.firstLoginAt.toISOString(),
          lastLoginAt: user.lastLoginAt.toISOString(),
        },
        session: {
          sessionId: session.sessionId,
          isActive: session.isActive,
          status: session.status,
          firstLoginAt: session.firstLoginAt.toISOString(),
          lastActiveAt: session.lastActiveAt.toISOString(),
          expiresAt: session.expiresAt.toISOString(),
        },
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
  ): Promise<AuthMeResponse> {
    const { user, session } = await this.resolveAuthenticatedContext(rawToken, clientIp);

    return {
      authenticated: true,
      user: {
        id: user._id.toString(),
        discordId: user.discordId,
        username: user.username,
        globalName: user.globalName,
        displayName: user.displayName,
        avatar: user.avatar,
        avatarUrl: user.avatarUrl,
        banner: user.banner ?? null,
        accentColor: user.accentColor ?? null,
        firstLoginAt: user.firstLoginAt.toISOString(),
        lastLoginAt: user.lastLoginAt.toISOString(),
      },
      session: {
        sessionId: session.sessionId,
        isActive: session.isActive,
        status: session.status,
        firstLoginAt: session.firstLoginAt.toISOString(),
        lastActiveAt: session.lastActiveAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
      },
    };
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
}
