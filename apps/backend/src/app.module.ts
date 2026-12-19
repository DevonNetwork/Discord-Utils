import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ClientIpThrottlerGuard } from './common/guards/client-ip-throttler.guard';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { validateEnv, type AppEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { AccountsModule } from './modules/accounts/accounts.module';
import { AuthModule } from './modules/auth/auth.module';
import { BadgesModule } from './modules/badges/badges.module';
import { BrowserLoginModule } from './modules/browser-login/browser-login.module';
import { CustomRpcModule } from './modules/custom-rpc/custom-rpc.module';
import { HealthModule } from './modules/health/health.module';
import { QuestsModule } from './modules/quests/quests.module';
import { RemoteAuthModule } from './modules/remote-auth/remote-auth.module';
import { LookupModule } from './modules/lookup/lookup.module';
import { SnowflakeModule } from './modules/snowflake/snowflake.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: [resolve(process.cwd(), '.env'), resolve(__dirname, '..', '.env')],
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) => [
        {
          ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
          limit: config.get('THROTTLE_LIMIT', { infer: true }),
        },
      ],
    }),
    DatabaseModule,
    AuthModule,
    AccountsModule,
    BrowserLoginModule,
    RemoteAuthModule,
    QuestsModule,
    BadgesModule,
    CustomRpcModule,
    HealthModule,
    SnowflakeModule,
    LookupModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ClientIpThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
  ],
})
export class AppModule {}
