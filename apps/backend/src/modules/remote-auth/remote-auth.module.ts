import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { DiscordRemoteAuthClient } from './discord-remote-auth.client';
import { RemoteAuthController } from './remote-auth.controller';
import { RemoteAuthService } from './remote-auth.service';

@Module({
  imports: [AuthModule, AccountsModule],
  controllers: [RemoteAuthController],
  providers: [DiscordRemoteAuthClient, RemoteAuthService],
})
export class RemoteAuthModule {}
