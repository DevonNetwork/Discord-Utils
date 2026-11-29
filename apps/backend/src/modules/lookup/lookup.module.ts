import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { DiscordBotClient } from './discord-bot.client';
import { LookupController } from './lookup.controller';
import { LookupService } from './lookup.service';

@Module({
  imports: [AuthModule, AccountsModule],
  controllers: [LookupController],
  providers: [DiscordBotClient, LookupService],
})
export class LookupModule {}
