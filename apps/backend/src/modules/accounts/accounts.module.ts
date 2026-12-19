import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import {
  AccountQuestCompletion,
  AccountQuestCompletionSchema,
} from '../badges/schemas/account-quest-completion.schema';
import { UserBadgeUnlock, UserBadgeUnlockSchema } from '../badges/schemas/user-badge-unlock.schema';
import {
  CustomRpcConfigEntity,
  CustomRpcConfigSchema,
} from '../custom-rpc/schemas/custom-rpc-config.schema';
import { OAuthModule } from '../oauth/oauth.module';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { DiscordAccountClient } from './discord-account.client';
import { ConnectedAccount, ConnectedAccountSchema } from './schemas/connected-account.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ConnectedAccount.name, schema: ConnectedAccountSchema },
      { name: AccountQuestCompletion.name, schema: AccountQuestCompletionSchema },
      { name: UserBadgeUnlock.name, schema: UserBadgeUnlockSchema },
      { name: CustomRpcConfigEntity.name, schema: CustomRpcConfigSchema },
    ]),
    AuthModule,
    OAuthModule,
  ],
  controllers: [AccountsController],
  providers: [DiscordAccountClient, AccountsService],
  exports: [DiscordAccountClient, AccountsService],
})
export class AccountsModule {}
