import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { QuestsController } from './quests.controller';
import { QuestsService } from './quests.service';

@Module({
  imports: [AuthModule, AccountsModule],
  controllers: [QuestsController],
  providers: [QuestsService],
})
export class QuestsModule {}
