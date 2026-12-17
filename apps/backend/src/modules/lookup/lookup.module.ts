import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { OAuthModule } from '../oauth/oauth.module';
import { DiscordBotClient } from './discord-bot.client';
import { LookupBotTokenService } from './lookup-bot-token.service';
import { LookupController } from './lookup.controller';
import { LookupService } from './lookup.service';
import { LookupBotToken, LookupBotTokenSchema } from './schemas/lookup-bot-token.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: LookupBotToken.name, schema: LookupBotTokenSchema }]),
    AuthModule,
    AccountsModule,
    OAuthModule,
  ],
  controllers: [LookupController],
  providers: [DiscordBotClient, LookupBotTokenService, LookupService],
})
export class LookupModule {}
