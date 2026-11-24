import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { extractClientIp, type ClientIpRequest } from '../http/client-ip';

/**
 * Throttler guard that keys rate-limit buckets on the resolved real client IP
 * (accounting for Railway's edge proxy and Cloudflare headers) rather than raw
 * `request.ip`, while preserving `@nestjs/throttler`'s IPv6 subnet normalization.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const resolvedIp = extractClientIp(req as unknown as ClientIpRequest);
    if (resolvedIp !== null) {
      return super.getTracker({ ...req, ip: resolvedIp });
    }
    return super.getTracker(req);
  }
}
