import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  CustomRpcConfigInputSchema,
  type CustomRpcConfig,
  type CustomRpcResponse,
  type CustomRpcRuntimeStatus,
} from '@discord-utils/shared';
import { Types, type Model } from 'mongoose';
import { AccountsService } from '../accounts/accounts.service';
import { CustomRpcGatewayManager } from './custom-rpc.gateway';
import {
  CustomRpcConfigEntity,
  type CustomRpcConfigDocument,
} from './schemas/custom-rpc-config.schema';

@Injectable()
export class CustomRpcService implements OnModuleInit, OnModuleDestroy {
  private unsubscribeAccountChanges: (() => void) | null = null;

  constructor(
    @InjectModel(CustomRpcConfigEntity.name)
    private readonly configModel: Model<CustomRpcConfigDocument>,
    private readonly accountsService: AccountsService,
    private readonly gatewayManager: CustomRpcGatewayManager,
  ) {}

  onModuleInit(): void {
    this.unsubscribeAccountChanges = this.accountsService.onAccountChanged((event) => {
      // Stop any live Gateway session when the underlying account is removed or its token changes.
      this.gatewayManager.stopSession(this.buildSessionKey(event.ownerUserId, event.accountId));
    });
  }

  onModuleDestroy(): void {
    this.unsubscribeAccountChanges?.();
    this.unsubscribeAccountChanges = null;
  }

  async getForOwner(ownerUserId: Types.ObjectId, accountId?: string): Promise<CustomRpcResponse> {
    const account = await this.accountsService.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      return {
        account: null,
        config: null,
        enabled: false,
        runtime: {
          state: 'disconnected',
          connectedAt: null,
          lastUpdatedAt: null,
          lastError: null,
        },
        updatedAt: null,
      };
    }

    const connectedAccountId = new Types.ObjectId(account.id);
    const doc = await this.configModel.findOne({ ownerUserId, connectedAccountId }).exec();
    const runtime = this.gatewayManager.getStatus(this.buildSessionKey(ownerUserId, account.id));

    return {
      account,
      config: doc ? this.toConfig(doc) : null,
      enabled: doc?.enabled ?? false,
      runtime,
      updatedAt: doc?.updatedAt ? doc.updatedAt.toISOString() : null,
    };
  }

  async upsertConfig(
    ownerUserId: Types.ObjectId,
    rawInput: unknown,
    accountId?: string,
  ): Promise<CustomRpcResponse> {
    const config = this.parseConfig(rawInput);
    const account = await this.accountsService.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      throw new NotFoundException('Connect a Discord account before configuring Custom RPC.');
    }

    const connectedAccountId = new Types.ObjectId(account.id);
    const doc = await this.configModel
      .findOneAndUpdate(
        { ownerUserId, connectedAccountId },
        {
          $set: {
            applicationId: config.applicationId,
            type: config.type,
            appName: config.appName,
            details: config.details,
            state: config.state,
            streamUrl: config.streamUrl,
            timestampMode: config.timestampMode,
            startTime: config.startTime,
            endTime: config.endTime,
            imageBig: config.imageBig,
            imageBigTooltip: config.imageBigTooltip,
            imageSmall: config.imageSmall,
            imageSmallTooltip: config.imageSmallTooltip,
            buttons: config.buttons,
            partySize: config.partySize,
            partyMax: config.partyMax,
            status: config.status,
          },
          $setOnInsert: {
            enabled: false,
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .exec();

    const sessionKey = this.buildSessionKey(ownerUserId, account.id);
    let runtime: CustomRpcRuntimeStatus;
    if (this.gatewayManager.isSessionActive(sessionKey)) {
      const resolved = await this.accountsService.resolveDecryptedAccount(ownerUserId, account.id);
      runtime = resolved
        ? await this.gatewayManager.updatePresenceIfActive(sessionKey, resolved.token, config)
        : this.gatewayManager.stopSession(sessionKey);
    } else {
      runtime = this.gatewayManager.getStatus(sessionKey);
    }

    return {
      account,
      config: this.toConfig(doc),
      enabled: doc.enabled,
      runtime,
      updatedAt: doc.updatedAt ? doc.updatedAt.toISOString() : null,
    };
  }

  async startRpc(
    ownerUserId: Types.ObjectId,
    accountId?: string,
    rawInput?: unknown,
  ): Promise<CustomRpcResponse> {
    const resolved = await this.accountsService.resolveDecryptedAccount(ownerUserId, accountId);
    if (!resolved) {
      throw new NotFoundException('Connect a Discord account before starting Custom RPC.');
    }

    const connectedAccountId = new Types.ObjectId(resolved.account.id);
    let doc: CustomRpcConfigDocument | null;
    let config: CustomRpcConfig;

    if (rawInput !== undefined && rawInput !== null) {
      config = this.parseConfig(rawInput);
      doc = await this.configModel
        .findOneAndUpdate(
          { ownerUserId, connectedAccountId },
          {
            $set: {
              applicationId: config.applicationId,
              type: config.type,
              appName: config.appName,
              details: config.details,
              state: config.state,
              streamUrl: config.streamUrl,
              timestampMode: config.timestampMode,
              startTime: config.startTime,
              endTime: config.endTime,
              imageBig: config.imageBig,
              imageBigTooltip: config.imageBigTooltip,
              imageSmall: config.imageSmall,
              imageSmallTooltip: config.imageSmallTooltip,
              buttons: config.buttons,
              partySize: config.partySize,
              partyMax: config.partyMax,
              status: config.status,
            },
            $setOnInsert: {
              enabled: false,
            },
          },
          { upsert: true, returnDocument: 'after' },
        )
        .exec();
    } else {
      doc = await this.configModel.findOne({ ownerUserId, connectedAccountId }).exec();
      if (!doc) {
        throw new BadRequestException('Save a Custom RPC configuration before starting.');
      }
      config = this.toConfig(doc);
    }

    const sessionKey = this.buildSessionKey(ownerUserId, resolved.account.id);
    // Start the Gateway session before persisting enabled: true so failed starts don't drift DB state.
    const runtime = await this.gatewayManager.startSession(sessionKey, resolved.token, config);

    const enabled = runtime.state === 'connecting' || runtime.state === 'connected';
    const updatedDoc = await this.configModel
      .findOneAndUpdate(
        { ownerUserId, connectedAccountId },
        { $set: { enabled } },
        { returnDocument: 'after' },
      )
      .exec();
    const finalDoc = updatedDoc ?? doc;

    return {
      account: resolved.account,
      config: this.toConfig(finalDoc),
      enabled,
      runtime,
      updatedAt: finalDoc.updatedAt ? finalDoc.updatedAt.toISOString() : null,
    };
  }

  async stopRpc(ownerUserId: Types.ObjectId, accountId?: string): Promise<CustomRpcResponse> {
    const account = await this.accountsService.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      throw new NotFoundException('No connected Discord account found.');
    }

    const connectedAccountId = new Types.ObjectId(account.id);
    const runtime: CustomRpcRuntimeStatus = this.gatewayManager.stopSession(
      this.buildSessionKey(ownerUserId, account.id),
    );

    const doc = await this.configModel
      .findOneAndUpdate(
        { ownerUserId, connectedAccountId },
        { $set: { enabled: false } },
        { returnDocument: 'after' },
      )
      .exec();

    return {
      account,
      config: doc ? this.toConfig(doc) : null,
      enabled: false,
      runtime,
      updatedAt: doc?.updatedAt ? doc.updatedAt.toISOString() : null,
    };
  }

  async deleteForOwner(
    ownerUserId: Types.ObjectId,
    accountId?: string,
  ): Promise<CustomRpcResponse> {
    const account = await this.accountsService.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      throw new NotFoundException('No connected Discord account found.');
    }

    const runtime = this.gatewayManager.stopSession(this.buildSessionKey(ownerUserId, account.id));
    await this.configModel
      .deleteOne({ ownerUserId, connectedAccountId: new Types.ObjectId(account.id) })
      .exec();

    return {
      account,
      config: null,
      enabled: false,
      runtime,
      updatedAt: null,
    };
  }

  private parseConfig(rawInput: unknown): CustomRpcConfig {
    const parsed = CustomRpcConfigInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new BadRequestException(
        firstIssue?.message ?? 'Invalid Custom RPC configuration payload.',
      );
    }
    return parsed.data;
  }

  private buildSessionKey(ownerUserId: Types.ObjectId, connectedAccountId: string): string {
    return `${ownerUserId.toString()}:${connectedAccountId}`;
  }

  private toConfig(doc: CustomRpcConfigDocument): CustomRpcConfig {
    return {
      applicationId: doc.applicationId ?? null,
      type: doc.type,
      appName: doc.appName,
      details: doc.details ?? null,
      state: doc.state ?? null,
      streamUrl: doc.streamUrl ?? null,
      timestampMode: doc.timestampMode,
      startTime: doc.startTime ?? null,
      endTime: doc.endTime ?? null,
      imageBig: doc.imageBig ?? null,
      imageBigTooltip: doc.imageBigTooltip ?? null,
      imageSmall: doc.imageSmall ?? null,
      imageSmallTooltip: doc.imageSmallTooltip ?? null,
      buttons: doc.buttons.map((button) => ({
        label: button.label,
        url: button.url,
      })),
      partySize: doc.partySize ?? null,
      partyMax: doc.partyMax ?? null,
      status: doc.status,
    };
  }
}
