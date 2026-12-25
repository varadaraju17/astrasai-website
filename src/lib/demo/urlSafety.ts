import dns from 'node:dns/promises';
import net from 'node:net';
import type { LookupFunction } from 'node:net';

const ALLOWED_PORTS = new Set(['', '80', '443']);
const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
]);

const MAX_REFERENCE_URL_LENGTH = 300;

export function normalizeReferenceUrl(rawInput: string | undefined): {
  url: URL | null;
  invalid: boolean;
} {
  const raw = (rawInput || '').replace(/\0/g, '').trim();
  if (!raw) return { url: null, invalid: false };
  if (raw.length > MAX_REFERENCE_URL_LENGTH) return { url: null, invalid: true };
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { url: null, invalid: true };
    }
    if (parsed.username || parsed.password) {
      return { url: null, invalid: true };
    }
    if (!ALLOWED_PORTS.has(parsed.port)) {
      return { url: null, invalid: true };
    }
    if (
      !parsed.hostname ||
      (!parsed.hostname.includes('.') && net.isIP(parsed.hostname.slice(1, -1)) !== 6)
    ) {
      return { url: null, invalid: true };
    }
    return { url: parsed, invalid: false };
  } catch {
    return { url: null, invalid: true };
  }
}

export function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 192 && b === 0 && c === 2) return true;
  if (a === 192 && b === 88 && c === 99) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function parseHexMappedIpv4(ipv6: string): string | null {
  const hexMatch = ipv6.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (!hexMatch) return null;
  const hi = Number.parseInt(hexMatch[1], 16);
  const lo = Number.parseInt(hexMatch[2], 16);
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

export function isPrivateIp(ip: string): boolean {
  const normalized = ip
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  const kind = net.isIP(normalized);
  if (kind === 4) return isPrivateIpv4(normalized);
  if (kind === 6) {
    if (normalized === '::' || normalized === '::1') return true;
    const dottedMatch = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (dottedMatch) return isPrivateIpv4(dottedMatch[1]);
    const hexMapped = parseHexMappedIpv4(normalized);
    if (hexMapped) return isPrivateIpv4(hexMapped);
    if (normalized.includes('%')) return true;
    const canonical = new URL(`http://[${normalized}]`).hostname.slice(1, -1);
    const [first, second] = canonical.split(':').map((part) => Number.parseInt(part, 16) || 0);
    return (
      first < 0x2000 ||
      first > 0x3fff ||
      (first === 0x2001 && (second < 0x200 || second === 0xdb8)) ||
      first === 0x2002 ||
      (first === 0x3fff && second < 0x1000)
    );
  }
  return true;
}

function isBlockedHostname(host: string): boolean {
  return (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  );
}

export async function resolvePublicHost(
  hostname: string
): Promise<{ ok: true; address: string; family: 4 | 6 } | { ok: false }> {
  const host = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (isBlockedHostname(host)) return { ok: false };

  const ipKind = net.isIP(host);
  if (ipKind === 4 || ipKind === 6) {
    return isPrivateIp(host) ? { ok: false } : { ok: true, address: host, family: ipKind };
  }
  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) return { ok: false };
    // Every resolved address must be public (defeats dual-stack / round-robin SSRF bypasses).
    if (!records.every((rec) => !isPrivateIp(rec.address))) return { ok: false };
    // Prefer IPv4 when available to avoid IPv6-only egress failures on serverless hosts.
    const chosen = records.find((rec) => rec.family === 4) ?? records[0];
    return {
      ok: true,
      address: chosen.address,
      family: chosen.family === 6 ? 6 : 4,
    };
  } catch {
    return { ok: false };
  }
}

export async function assertPublicHost(hostname: string): Promise<boolean> {
  const resolved = await resolvePublicHost(hostname);
  return resolved.ok;
}

export function pinnedAddressLookup(address: string, family: 4 | 6): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) callback(null, [{ address, family }]);
    else callback(null, address, family);
  };
}
