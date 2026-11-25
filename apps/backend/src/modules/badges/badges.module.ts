import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { BadgesController } from './badges.controller';
import { BadgesService } from './badges.service';
import {
  AccountQuestCompletion,
  AccountQuestCompletionSchema,
} from './schemas/account-quest-completion.schema';
import { UserBadgeUnlock, UserBadgeUnlockSchema } from './schemas/user-badge-unlock.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AccountQuestCompletion.name, schema: AccountQuestCompletionSchema },
      { name: UserBadgeUnlock.name, schema: UserBadgeUnlockSchema },
    ]),
    AuthModule,
    AccountsModule,
  ],
  controllers: [BadgesController],
  providers: [BadgesService],
  exports: [BadgesService],
})
export class BadgesModule {}
