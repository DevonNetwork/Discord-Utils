import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NestInterceptor,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Observable, tap } from 'rxjs';
import type { AppEnv } from '../../config/env.validation';
import { formatLogPayload, isDevLogMode } from '../logging/log-utils';

/**
 * Emits structured HTTP access logs with request duration and request correlation ID.
 * When LOG_MODE=dev, also logs sanitized request details and failure diagnostics.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');
  private readonly isDevLogging: boolean;

  constructor(@Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>) {
    this.isDevLogging = isDevLogMode(config);
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const reply = context.switchToHttp().getResponse<FastifyReply>();
    const startedAt = process.hrtime.bigint();

    if (this.isDevLogging) {
      const details = buildRequestDetails(request);
      if (details) {
        this.logger.debug(
          `Incoming ${request.method} ${request.url} [req:${request.id}] ${details}`,
        );
      }
    }

    return next.handle().pipe(
      tap({
        next: () => {
          const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
          this.logger.log(
            `${request.method} ${request.url} ${reply.statusCode} - ${durationMs.toFixed(1)}ms [req:${request.id}]`,
          );
        },
        error: (err: unknown) => {
          const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
          const statusCode = err instanceof HttpException ? err.getStatus() : 500;
          const reason = err instanceof Error ? err.message : 'Unknown error';
          this.logger.warn(
            `${request.method} ${request.url} ${statusCode} FAILED - ${durationMs.toFixed(1)}ms [req:${request.id}] (${reason})`,
          );

          if (this.isDevLogging) {
            const requestDetails = buildRequestDetails(request);
            const errorResponse =
              err instanceof HttpException ? formatLogPayload(err.getResponse()) : undefined;
            const parts = [
              requestDetails ? `request=${requestDetails}` : undefined,
              errorResponse ? `response=${errorResponse}` : undefined,
            ].filter(Boolean);

            if (parts.length > 0) {
              this.logger.debug(`[req:${request.id}] failure details: ${parts.join(' | ')}`);
            }
            if (err instanceof Error && err.stack) {
              this.logger.debug(`[req:${request.id}] stack:\n${err.stack}`);
            }
          }
        },
      }),
    );
  }
}

const SENSITIVE_BODY_ROUTE_PATTERN = /\/accounts\/login-session(\/|$)/i;

function buildRequestDetails(request: FastifyRequest): string | undefined {
  const summary: Record<string, unknown> = {};
  if (hasKeys(request.params)) {
    summary.params = request.params;
  }
  if (hasKeys(request.query)) {
    summary.query = request.query;
  }
  if (
    request.body !== undefined &&
    request.body !== null &&
    !SENSITIVE_BODY_ROUTE_PATTERN.test(request.url)
  ) {
    summary.body = request.body;
  }
  return Object.keys(summary).length > 0 ? formatLogPayload(summary) : undefined;
}

function hasKeys(value: unknown): boolean {
  return typeof value === 'object' && value !== null && Object.keys(value).length > 0;
}
