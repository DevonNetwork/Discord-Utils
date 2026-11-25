import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { BadgesModule } from '../badges/badges.module';
import { QuestCompletionClient } from './quest-completion.client';
import { QuestCompletionService } from './quest-completion.service';
import { QuestsController } from './quests.controller';
import { QuestsService } from './quests.service';

@Module({
  imports: [AuthModule, AccountsModule, BadgesModule],
  controllers: [QuestsController],
  providers: [QuestsService, QuestCompletionClient, QuestCompletionService],
})
export class QuestsModule {}
