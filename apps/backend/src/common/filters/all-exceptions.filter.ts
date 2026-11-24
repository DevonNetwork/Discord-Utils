import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiError } from '@discord-utils/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppEnv } from '../../config/env.validation';
import { formatLogPayload, isDevLogMode } from '../logging/log-utils';

/**
 * Normalizes all thrown exceptions into a consistent, safe API error envelope.
 * Internal error details and stack traces are never exposed in production.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);
  private readonly isDevLogging: boolean;

  constructor(@Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>) {
    this.isDevLogging = isDevLogMode(config);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    const isHttpException = exception instanceof HttpException;
    const statusCode = isHttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    let error = HttpStatus[statusCode] ?? 'INTERNAL_SERVER_ERROR';
    let message: string | string[] = 'An unexpected error occurred';

    if (isHttpException) {
      const response = exception.getResponse();
      if (typeof response === 'string') {
        message = response;
      } else if (typeof response === 'object' && response !== null) {
        const record = response as Record<string, unknown>;
        if (typeof record.error === 'string') {
          error = record.error;
        }
        if (typeof record.message === 'string' || Array.isArray(record.message)) {
          message = record.message as string | string[];
        }
      }

      if (this.isDevLogging) {
        this.logger.debug(
          `[req:${request.id}] ${request.method} ${request.url} -> ${statusCode} ${error}: ${formatLogPayload(message)}`,
        );
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `Unhandled exception on ${request.method} ${request.url} [req:${request.id}]: ${exception.message}`,
        exception.stack,
      );
    } else {
      this.logger.error(
        `Unhandled non-Error exception on ${request.method} ${request.url} [req:${request.id}]`,
      );
    }

    const payload: ApiError = {
      statusCode,
      error,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
      requestId: request.id,
    };

    void reply.status(statusCode).send(payload);
  }
}
