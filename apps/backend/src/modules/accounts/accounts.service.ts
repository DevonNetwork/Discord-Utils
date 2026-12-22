import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  AddConnectedAccountRequestSchema,
  buildDiscordAvatarUrl,
  decodeDiscordBrowserClientContext,
  encodeDiscordBrowserClientContext,
  extractDiscordUserIdFromToken,
  type AddConnectedAccountResponse,
  type ConnectedAccount as ConnectedAccountDto,
  type ConnectedAccountsListResponse,
  type ConnectedAccountSummary,
  type DiscordAccountProfile,
  type DiscordBrowserClientContext,
  type LocalAccountTokenResponse,
  type RemoveConnectedAccountResponse,
} from '@discord-utils/shared';
import { Types, type Model } from 'mongoose';
import {
  AccountQuestCompletion,
  type AccountQuestCompletionDocument,
} from '../badges/schemas/account-quest-completion.schema';
import {
  UserBadgeUnlock,
  type UserBadgeUnlockDocument,
} from '../badges/schemas/user-badge-unlock.schema';
import {
  CustomRpcConfigEntity,
  type CustomRpcConfigDocument,
} from '../custom-rpc/schemas/custom-rpc-config.schema';
import { TokenCryptoService } from '../oauth/token-crypto.service';
import { DiscordAccountClient } from './discord-account.client';
import { rememberDiscordTokenBrowserContext } from './discord-desktop-headers';
import {
  ConnectedAccount,
  type ConnectedAccountDocument,
} from './schemas/connected-account.schema';

export interface ResolvedConnectedAccountToken {
  account: ConnectedAccountSummary;
  token: string;
}

export interface SyncConnectedAccountProfileInput {
  discordId: string;
  username: string;
  globalName: string | null;
  displayName: string;
  avatar: string | null;
  avatarUrl: string;
  banner: string | null;
  accentColor: number | null;
}

export interface AccountChangedEvent {
  type: 'removed' | 'token_updated';
  ownerUserId: Types.ObjectId;
  accountId: string;
}

export type AccountChangedListener = (event: AccountChangedEvent) => void;

@Injectable()
export class AccountsService {
  private readonly accountChangedListeners = new Set<AccountChangedListener>();

  constructor(
    @InjectModel(ConnectedAccount.name)
    private readonly connectedAccountModel: Model<ConnectedAccountDocument>,
    private readonly tokenCrypto: TokenCryptoService,
    private readonly discordAccountClient: DiscordAccountClient,
    @Optional()
    @InjectModel(AccountQuestCompletion.name)
    private readonly completionModel?: Model<AccountQuestCompletionDocument>,
    @Optional()
    @InjectModel(UserBadgeUnlock.name)
    private readonly unlockModel?: Model<UserBadgeUnlockDocument>,
    @Optional()
    @InjectModel(CustomRpcConfigEntity.name)
    private readonly customRpcConfigModel?: Model<CustomRpcConfigDocument>,
  ) {}

  onAccountChanged(listener: AccountChangedListener): () => void {
    this.accountChangedListeners.add(listener);
    return () => {
      this.accountChangedListeners.delete(listener);
    };
  }

  private emitAccountChanged(event: AccountChangedEvent): void {
    for (const listener of this.accountChangedListeners) {
      listener(event);
    }
  }

  async listForOwner(
    ownerUserId: Types.ObjectId,
    syncedOwnerProfile?: SyncConnectedAccountProfileInput,
  ): Promise<ConnectedAccountsListResponse> {
    const docs = await this.connectedAccountModel
      .find({ ownerUserId })
      .sort({ isActive: -1, addedAt: -1 })
      .exec();

    if (syncedOwnerProfile) {
      const matchingDoc = docs.find((doc) => doc.discordId === syncedOwnerProfile.discordId);
      if (matchingDoc && this.hasProfileMismatch(matchingDoc, syncedOwnerProfile)) {
        await this.connectedAccountModel
          .updateOne(
            { _id: matchingDoc._id, ownerUserId },
            {
              $set: {
                username: syncedOwnerProfile.username,
                globalName: syncedOwnerProfile.globalName,
                displayName: syncedOwnerProfile.displayName,
                avatar: syncedOwnerProfile.avatar,
                avatarUrl: syncedOwnerProfile.avatarUrl,
                banner: syncedOwnerProfile.banner,
                accentColor: syncedOwnerProfile.accentColor,
              },
            },
          )
          .exec();

        matchingDoc.username = syncedOwnerProfile.username;
        matchingDoc.globalName = syncedOwnerProfile.globalName;
        matchingDoc.displayName = syncedOwnerProfile.displayName;
        matchingDoc.avatar = syncedOwnerProfile.avatar;
        matchingDoc.avatarUrl = syncedOwnerProfile.avatarUrl;
        matchingDoc.banner = syncedOwnerProfile.banner;
        matchingDoc.accentColor = syncedOwnerProfile.accentColor;
      }
    }

    const accounts = docs.map((doc) => this.toPublicAccount(doc));
    const active = accounts.find((item) => item.isActive) ?? null;

    return {
      accounts,
      activeAccountId: active?.id ?? null,
    };
  }

  async addAccount(
    ownerUserId: Types.ObjectId,
    rawToken: string,
    now: Date = new Date(),
    verifiedProfile?: DiscordAccountProfile,
    browserContext?: DiscordBrowserClientContext | null,
  ): Promise<AddConnectedAccountResponse> {
    const parsed = AddConnectedAccountRequestSchema.safeParse({
      token: rawToken,
      verifiedProfile,
    });
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Enter a valid Discord account token.',
      );
    }

    const sanitizedToken = parsed.data.token;
    if (parsed.data.verifiedProfile) {
      const embeddedUserId = extractDiscordUserIdFromToken(sanitizedToken);
      if (embeddedUserId && embeddedUserId !== parsed.data.verifiedProfile.id) {
        throw new BadRequestException(
          'The verified Discord profile does not match the supplied account token.',
        );
      }
    }

    rememberDiscordTokenBrowserContext(sanitizedToken, browserContext ?? null);
    let profile: DiscordAccountProfile;
    try {
      profile =
        parsed.data.verifiedProfile ??
        (await this.discordAccountClient.verifyTokenAndFetchProfile(sanitizedToken));
    } catch (error) {
      rememberDiscordTokenBrowserContext(sanitizedToken, null);
      throw error;
    }
    const encryptedToken = this.tokenCrypto.encrypt(sanitizedToken);

    const displayName = profile.global_name?.trim() || profile.username;
    const avatarUrl = buildDiscordAvatarUrl(
      profile.id,
      profile.avatar ?? null,
      profile.discriminator ?? null,
    );

    await this.connectedAccountModel
      .updateMany({ ownerUserId, isActive: true }, { $set: { isActive: false } })
      .exec();

    const saved = await this.connectedAccountModel
      .findOneAndUpdate(
        { ownerUserId, discordId: profile.id },
        {
          $set: {
            username: profile.username,
            globalName: profile.global_name ?? null,
            displayName,
            avatar: profile.avatar ?? null,
            avatarUrl,
            banner: profile.banner ?? null,
            accentColor: profile.accent_color ?? null,
            encryptedToken,
            browserContext: browserContext
              ? encodeDiscordBrowserClientContext(browserContext)
              : null,
            isActive: true,
            lastUsedAt: now,
          },
          $setOnInsert: {
            ownerUserId,
            discordId: profile.id,
            addedAt: now,
          },
        },
        {
          upsert: true,
          returnDocument: 'after',
          setDefaultsOnInsert: true,
        },
      )
      .exec();

    this.emitAccountChanged({
      type: 'token_updated',
      ownerUserId,
      accountId: saved._id.toString(),
    });

    const list = await this.listForOwner(ownerUserId);
    const account = this.toPublicAccount(saved);

    return {
      account,
      accounts: list.accounts,
      activeAccountId: account.id,
    };
  }

  async activateAccount(
    ownerUserId: Types.ObjectId,
    accountId: string,
    now: Date = new Date(),
  ): Promise<ConnectedAccountsListResponse> {
    const targetObjectId = this.parseObjectId(accountId);
    const existing = await this.connectedAccountModel
      .findOne({ _id: targetObjectId, ownerUserId })
      .exec();

    if (!existing) {
      throw new NotFoundException('Connected account was not found.');
    }

    await this.connectedAccountModel
      .updateMany(
        { ownerUserId, _id: { $ne: targetObjectId }, isActive: true },
        { $set: { isActive: false } },
      )
      .exec();

    await this.connectedAccountModel
      .updateOne(
        { _id: targetObjectId, ownerUserId },
        { $set: { isActive: true, lastUsedAt: now } },
      )
      .exec();

    return this.listForOwner(ownerUserId);
  }

  async deactivateActiveAccount(
    ownerUserId: Types.ObjectId,
  ): Promise<ConnectedAccountsListResponse> {
    await this.connectedAccountModel
      .updateMany({ ownerUserId, isActive: true }, { $set: { isActive: false } })
      .exec();

    return this.listForOwner(ownerUserId);
  }

  async removeAccount(
    ownerUserId: Types.ObjectId,
    accountId: string,
  ): Promise<RemoveConnectedAccountResponse> {
    const targetObjectId = this.parseObjectId(accountId);
    const deleted = await this.connectedAccountModel
      .findOneAndDelete({ _id: targetObjectId, ownerUserId })
      .exec();

    if (!deleted) {
      throw new NotFoundException('Connected account was not found.');
    }

    await Promise.all([
      this.completionModel?.deleteMany({ ownerUserId, connectedAccountId: deleted._id }).exec(),
      this.unlockModel?.deleteMany({ ownerUserId, connectedAccountId: deleted._id }).exec(),
      this.customRpcConfigModel
        ?.deleteMany({ ownerUserId, connectedAccountId: deleted._id })
        .exec(),
    ]);

    this.emitAccountChanged({
      type: 'removed',
      ownerUserId,
      accountId: deleted._id.toString(),
    });

    if (deleted.isActive) {
      const replacement = await this.connectedAccountModel
        .findOne({ ownerUserId })
        .sort({ addedAt: -1 })
        .exec();
      if (replacement) {
        await this.connectedAccountModel
          .updateOne({ _id: replacement._id }, { $set: { isActive: true } })
          .exec();
      }
    }

    const list = await this.listForOwner(ownerUserId);

    return {
      removedId: deleted._id.toString(),
      accounts: list.accounts,
      activeAccountId: list.activeAccountId,
    };
  }

  async issueLocalToken(
    ownerUserId: Types.ObjectId,
    accountId: string,
    now: Date = new Date(),
  ): Promise<LocalAccountTokenResponse> {
    const resolved = await this.resolveDecryptedAccount(ownerUserId, accountId, now);
    if (!resolved) {
      throw new NotFoundException('Connected account was not found.');
    }

    return {
      account: resolved.account,
      token: resolved.token,
    };
  }

  async resolveAccountSummary(
    ownerUserId: Types.ObjectId,
    accountId?: string,
  ): Promise<ConnectedAccountSummary | null> {
    const doc = await this.findAccountDocument(ownerUserId, accountId);
    return doc ? this.toAccountSummary(doc) : null;
  }

  async resolveDecryptedAccount(
    ownerUserId: Types.ObjectId,
    accountId?: string,
    now: Date = new Date(),
  ): Promise<ResolvedConnectedAccountToken | null> {
    const doc = await this.findAccountDocument(ownerUserId, accountId);
    if (!doc) {
      return null;
    }

    const token = this.tokenCrypto.decrypt(doc.encryptedToken);
    rememberDiscordTokenBrowserContext(
      token,
      decodeDiscordBrowserClientContext(doc.browserContext),
    );

    await this.connectedAccountModel
      .updateOne({ _id: doc._id }, { $set: { lastUsedAt: now } })
      .exec();

    return {
      account: this.toAccountSummary(doc),
      token,
    };
  }

  private async findAccountDocument(
    ownerUserId: Types.ObjectId,
    accountId?: string,
  ): Promise<ConnectedAccountDocument | null> {
    if (accountId && accountId.trim().length > 0) {
      const targetObjectId = this.parseObjectId(accountId.trim());
      const doc = await this.connectedAccountModel
        .findOne({ _id: targetObjectId, ownerUserId })
        .exec();

      if (!doc) {
        throw new NotFoundException('Requested connected account was not found.');
      }
      return doc;
    }

    return this.connectedAccountModel.findOne({ ownerUserId, isActive: true }).exec();
  }

  private hasProfileMismatch(
    doc: ConnectedAccountDocument,
    profile: SyncConnectedAccountProfileInput,
  ): boolean {
    return (
      doc.username !== profile.username ||
      doc.globalName !== profile.globalName ||
      doc.displayName !== profile.displayName ||
      doc.avatar !== profile.avatar ||
      doc.avatarUrl !== profile.avatarUrl ||
      (doc.banner ?? null) !== profile.banner ||
      (doc.accentColor ?? null) !== profile.accentColor
    );
  }

  private parseObjectId(value: string): Types.ObjectId {
    if (!Types.ObjectId.isValid(value)) {
      throw new BadRequestException('Invalid connected account identifier.');
    }
    return new Types.ObjectId(value);
  }

  private toAccountSummary(doc: ConnectedAccountDocument): ConnectedAccountSummary {
    return {
      id: doc._id.toString(),
      discordId: doc.discordId,
      username: doc.username,
      globalName: doc.globalName,
      displayName: doc.displayName,
      avatar: doc.avatar,
      avatarUrl: doc.avatarUrl,
    };
  }

  private toPublicAccount(doc: ConnectedAccountDocument): ConnectedAccountDto {
    return {
      ...this.toAccountSummary(doc),
      banner: doc.banner ?? null,
      accentColor: doc.accentColor ?? null,
      isActive: doc.isActive,
      addedAt: doc.addedAt.toISOString(),
      lastUsedAt: doc.lastUsedAt ? doc.lastUsedAt.toISOString() : null,
    };
  }
}
