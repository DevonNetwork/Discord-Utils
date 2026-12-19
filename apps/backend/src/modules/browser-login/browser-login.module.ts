import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { BrowserLoginController } from './browser-login.controller';
import { BROWSER_LOGIN_DRIVER, PlaywrightBrowserLoginDriver } from './browser-login.driver';
import { BrowserLoginService } from './browser-login.service';

@Module({
  imports: [AuthModule, AccountsModule],
  controllers: [BrowserLoginController],
  providers: [
    PlaywrightBrowserLoginDriver,
    {
      provide: BROWSER_LOGIN_DRIVER,
      useExisting: PlaywrightBrowserLoginDriver,
    },
    BrowserLoginService,
  ],
  exports: [BrowserLoginService],
})
export class BrowserLoginModule {}
