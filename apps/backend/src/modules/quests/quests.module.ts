import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { BadgesModule } from '../badges/badges.module';
import { TokenCryptoService } from '../oauth/token-crypto.service';
import { DiscordWebhookClient } from './discord-webhook.client';
import { QuestBannerColorService } from './quest-banner-color.service';
import { QuestCompletionClient } from './quest-completion.client';
import { QuestCompletionService } from './quest-completion.service';
import { QuestNotificationScheduler } from './quest-notification.scheduler';
import { QuestNotificationService } from './quest-notification.service';
import { QuestsController } from './quests.controller';
import { QuestsService } from './quests.service';
import { QuestWebhook, QuestWebhookSchema } from './schemas/quest-webhook.schema';
import { SeenQuests, SeenQuestsSchema } from './schemas/seen-quests.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SeenQuests.name, schema: SeenQuestsSchema },
      { name: QuestWebhook.name, schema: QuestWebhookSchema },
    ]),
    AuthModule,
    AccountsModule,
    BadgesModule,
  ],
  controllers: [QuestsController],
  providers: [
    QuestsService,
    QuestCompletionClient,
    QuestCompletionService,
    TokenCryptoService,
    DiscordWebhookClient,
    QuestBannerColorService,
    QuestNotificationService,
    QuestNotificationScheduler,
  ],
})
export class QuestsModule {}
