import { BlockList, isIP } from 'node:net';

/**
 * Minimal structural subset of a Fastify or Node HTTP request required to resolve
 * the visitor's real IP address behind Railway's edge proxy and Cloudflare.
 */
export interface ClientIpRequest {
  headers?: Record<string, string | string[] | undefined>;
  ip?: string | undefined;
  ips?: readonly string[] | undefined;
  socket?: { remoteAddress?: string | undefined } | undefined;
}

/**
 * Official Cloudflare edge IPv4 ranges (https://www.cloudflare.com/ips-v4).
 */
const CLOUDFLARE_IPV4_CIDRS: ReadonlyArray<readonly [string, number]> = [
  ['173.245.48.0', 20],
  ['103.21.244.0', 22],
  ['103.22.200.0', 22],
  ['103.31.4.0', 22],
  ['141.101.64.0', 18],
  ['108.162.192.0', 18],
  ['190.93.240.0', 20],
  ['188.114.96.0', 20],
  ['197.234.240.0', 22],
  ['198.41.128.0', 17],
  ['162.158.0.0', 15],
  ['104.16.0.0', 13],
  ['104.24.0.0', 14],
  ['172.64.0.0', 13],
  ['131.0.72.0', 22],
];

/**
 * Official Cloudflare edge IPv6 ranges (https://www.cloudflare.com/ips-v6).
 */
const CLOUDFLARE_IPV6_CIDRS: ReadonlyArray<readonly [string, number]> = [
  ['2400:cb00::', 32],
  ['2606:4700::', 32],
  ['2803:f800::', 32],
  ['2405:b500::', 32],
  ['2405:8100::', 32],
  ['2a06:98c0::', 29],
  ['2c0f:f248::', 32],
];

/**
 * Non-routable / internal proxy address ranges (loopback, RFC 1918, CGNAT used by
 * Railway's internal network, link-local, and IPv6 ULA).
 */
const NON_PUBLIC_IPV4_CIDRS: ReadonlyArray<readonly [string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
];

const NON_PUBLIC_IPV6_CIDRS: ReadonlyArray<readonly [string, number]> = [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
];

const IPV4_WITH_PORT_PATTERN = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})$/;
const IPV4_MAPPED_IPV6_PATTERN = /^(?:::ffff:|(?:0{1,4}:){5}ffff:)(\d{1,3}(?:\.\d{1,3}){3})$/i;

const cloudflareBlockList = buildBlockList(CLOUDFLARE_IPV4_CIDRS, CLOUDFLARE_IPV6_CIDRS);
const nonPublicBlockList = buildBlockList(NON_PUBLIC_IPV4_CIDRS, NON_PUBLIC_IPV6_CIDRS);

function buildBlockList(
  ipv4Cidrs: ReadonlyArray<readonly [string, number]>,
  ipv6Cidrs: ReadonlyArray<readonly [string, number]>,
): BlockList {
  const list = new BlockList();
  for (const [network, prefix] of ipv4Cidrs) {
    list.addSubnet(network, prefix, 'ipv4');
  }
  for (const [network, prefix] of ipv6Cidrs) {
    list.addSubnet(network, prefix, 'ipv6');
  }
  return list;
}

/**
 * Validates and canonicalizes a single raw IP string.
 * Strips IPv6 brackets/ports, IPv4 ports, IPv6 zone IDs, and IPv4-mapped IPv6 prefixes.
 * Returns null if the input is not a valid IPv4 or IPv6 address.
 */
export function normalizeClientIp(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }

  let candidate = raw.trim();
  if (candidate.length === 0) {
    return null;
  }

  if (candidate.startsWith('[')) {
    const closingIndex = candidate.indexOf(']');
    if (closingIndex === -1) {
      return null;
    }
    const trailing = candidate.slice(closingIndex + 1);
    if (trailing.length > 0 && !/^:\d{1,5}$/.test(trailing)) {
      return null;
    }
    candidate = candidate.slice(1, closingIndex);
  } else if (isIP(candidate) === 0) {
    const ipv4WithPort = IPV4_WITH_PORT_PATTERN.exec(candidate);
    if (ipv4WithPort?.[1] && ipv4WithPort[2]) {
      const port = Number(ipv4WithPort[2]);
      if (port >= 1 && port <= 65535) {
        candidate = ipv4WithPort[1];
      }
    }
  }

  const zoneIndex = candidate.indexOf('%');
  if (zoneIndex !== -1) {
    const zone = candidate.slice(zoneIndex + 1);
    if (zone.length === 0 || /\s/.test(zone)) {
      return null;
    }
    candidate = candidate.slice(0, zoneIndex);
  }

  const version = isIP(candidate);
  if (version === 4) {
    return candidate;
  }

  if (version === 6) {
    const mappedIpv4 = IPV4_MAPPED_IPV6_PATTERN.exec(candidate);
    if (mappedIpv4?.[1] && isIP(mappedIpv4[1]) === 4) {
      return mappedIpv4[1];
    }
    return candidate.toLowerCase();
  }

  return null;
}

/**
 * Returns true if the given IP belongs to Cloudflare's published edge ranges.
 */
export function isCloudflareIp(rawIp: string): boolean {
  const normalized = normalizeClientIp(rawIp);
  if (!normalized) {
    return false;
  }
  const version = isIP(normalized);
  if (version === 4) {
    return cloudflareBlockList.check(normalized, 'ipv4');
  }
  if (version === 6) {
    return cloudflareBlockList.check(normalized, 'ipv6');
  }
  return false;
}

function isNonPublicIp(normalizedIp: string): boolean {
  const version = isIP(normalizedIp);
  if (version === 4) {
    return nonPublicBlockList.check(normalizedIp, 'ipv4');
  }
  if (version === 6) {
    return nonPublicBlockList.check(normalizedIp, 'ipv6');
  }
  return true;
}

function readHeaderValue(
  headers: Record<string, string | string[] | undefined> | undefined,
  lowerName: string,
): string | string[] | undefined {
  if (!headers) {
    return undefined;
  }
  if (lowerName in headers) {
    return headers[lowerName];
  }
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lowerName) {
      return value;
    }
  }
  return undefined;
}

function parseHeaderIpList(header: string | string[] | undefined): string[] {
  if (header === undefined) {
    return [];
  }

  const rawValues = Array.isArray(header) ? header : [header];
  const ips: string[] = [];

  for (const entry of rawValues) {
    for (const part of entry.split(',')) {
      const normalized = normalizeClientIp(part);
      if (normalized !== null) {
        ips.push(normalized);
      }
    }
  }

  return ips;
}

function getLastHeaderIp(header: string | string[] | undefined): string | null {
  const ips = parseHeaderIpList(header);
  return ips.length > 0 ? (ips[ips.length - 1] ?? null) : null;
}

/**
 * Identifies the nearest public peer IP that connected to the outer edge proxy
 * (skipping loopback and internal proxy hops such as 127.0.0.1, 100.64.0.0/10, or fd12::/16).
 */
function findImmediatePublicPeer(
  request: ClientIpRequest,
  forwardedForChain: readonly string[],
): string | null {
  for (let i = forwardedForChain.length - 1; i >= 0; i -= 1) {
    const candidate = forwardedForChain[i];
    if (candidate && !isNonPublicIp(candidate)) {
      return candidate;
    }
  }

  if (request.ips) {
    for (const rawEntry of request.ips) {
      const candidate = normalizeClientIp(rawEntry);
      if (candidate && !isNonPublicIp(candidate)) {
        return candidate;
      }
    }
  }

  const fastifyIp = normalizeClientIp(request.ip);
  if (fastifyIp && !isNonPublicIp(fastifyIp)) {
    return fastifyIp;
  }

  const socketIp = normalizeClientIp(request.socket?.remoteAddress);
  if (socketIp && !isNonPublicIp(socketIp)) {
    return socketIp;
  }

  return null;
}

/**
 * Resolves the real client IP address for requests behind Railway and Cloudflare.
 *
 * On Railway's public HTTP edge, incoming X-Forwarded-For and X-Real-IP headers are
 * unconditionally overwritten:
 * - X-Forwarded-For is set to the direct peer IP (Cloudflare's edge IP when proxied
 *   through Cloudflare), which Fastify's `trustProxy` reads as `request.ip`.
 * - X-Real-IP is set to the visitor IP (mapped from CF-Connecting-IP for Cloudflare
 *   IPv4 peers, or the direct peer IP otherwise).
 * - CF-Connecting-IP is forwarded unchanged from Cloudflare.
 *
 * Resolution order:
 * 1. Trust CF-Connecting-IP (or True-Client-IP) when the edge peer is verified to be
 *    in Cloudflare's published IPv4/IPv6 ranges. This prevents IP spoofing if a caller
 *    connects directly to `*.up.railway.app` while still handling Cloudflare IPv6 peers.
 * 2. Trust X-Real-IP (edge-sanitized by Railway for both Cloudflare IPv4 and direct traffic).
 * 3. Fall back to Fastify's resolved `request.ip`, `X-Forwarded-For`, or socket peer.
 */
export function extractClientIp(request: ClientIpRequest): string | null {
  const headers = request.headers;
  const xRealIp = getLastHeaderIp(readHeaderValue(headers, 'x-real-ip'));
  const cfConnectingIp =
    getLastHeaderIp(readHeaderValue(headers, 'cf-connecting-ip')) ??
    getLastHeaderIp(readHeaderValue(headers, 'true-client-ip'));
  const forwardedForChain = parseHeaderIpList(readHeaderValue(headers, 'x-forwarded-for'));
  const immediatePublicPeer = findImmediatePublicPeer(request, forwardedForChain);

  const arrivedViaCloudflare =
    (xRealIp !== null && isCloudflareIp(xRealIp)) ||
    (immediatePublicPeer !== null && isCloudflareIp(immediatePublicPeer));

  if (cfConnectingIp !== null && arrivedViaCloudflare) {
    return cfConnectingIp;
  }

  if (xRealIp !== null) {
    return xRealIp;
  }

  const fastifyIp = normalizeClientIp(request.ip);
  if (fastifyIp !== null) {
    return fastifyIp;
  }

  if (forwardedForChain[0] !== undefined) {
    return forwardedForChain[0];
  }

  return normalizeClientIp(request.socket?.remoteAddress);
}
