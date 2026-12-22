import 'reflect-metadata';
import compress from '@fastify/compress';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { Logger, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import type { AppEnv } from './config/env.validation';
import { configureDiscordDesktopIdentity } from './modules/accounts/discord-desktop-headers';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      logger: false,
      trustProxy: true,
      bodyLimit: 1_048_576, // 1 MiB
      requestTimeout: 30_000,
    }),
  );

  const config = app.get<ConfigService<AppEnv, true>>(ConfigService);
  const nodeEnv = config.get('NODE_ENV', { infer: true });
  const logMode = config.get('LOG_MODE', { infer: true });
  const host = config.get('HOST', { infer: true });
  const port = config.get('PORT', { infer: true });
  const corsOrigins = config.get('CORS_ORIGINS', { infer: true });
  const sessionSecret = config.get('SESSION_SECRET', { infer: true });
  const swaggerFlag = config.get('SWAGGER_ENABLED', { infer: true });
  const swaggerEnabled = swaggerFlag ?? nodeEnv !== 'production';

  configureDiscordDesktopIdentity({
    profile: config.get('DISCORD_CLIENT_PROFILE', { infer: true }),
    clientVersion: config.get('DISCORD_CLIENT_VERSION', { infer: true }),
    clientBuildNumber: config.get('DISCORD_CLIENT_BUILD_NUMBER', { infer: true }),
    nativeBuildNumber: config.get('DISCORD_NATIVE_BUILD_NUMBER', { infer: true }),
    chromeVersion: config.get('DISCORD_CHROME_VERSION', { infer: true }),
    electronVersion: config.get('DISCORD_ELECTRON_VERSION', { infer: true }),
    osVersion: config.get('DISCORD_OS_VERSION', { infer: true }),
    osSdkVersion: config.get('DISCORD_OS_SDK_VERSION', { infer: true }),
    osBuildRevision: config.get('DISCORD_OS_BUILD_REVISION', { infer: true }),
  });

  await app.register(cookie, {
    secret: sessionSecret,
  });

  await app.register(helmet, {
    contentSecurityPolicy: swaggerEnabled
      ? {
          directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", 'data:', 'validator.swagger.io'],
            scriptSrc: ["'self'", "'unsafe-inline'"],
          },
        }
      : true,
  });

  await app.register(compress, {
    encodings: ['br', 'gzip', 'deflate'],
    threshold: 1024,
  });

  await app.register(cors, {
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Discord-Utils API')
      .setDescription(
        'Educational REST API powering Discord-Utils. All utilities are built strictly for educational purposes.',
      )
      .setVersion('0.1.0')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  app.enableShutdownHooks();

  await app.listen(port, host);
  logger.log(`Backend listening on http://${host}:${port}/api/v1 (${nodeEnv}, logMode=${logMode})`);
  if (swaggerEnabled) {
    logger.log(`OpenAPI docs available at http://${host}:${port}/api/docs`);
  }
}

void bootstrap();
