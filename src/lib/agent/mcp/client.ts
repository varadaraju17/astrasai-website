import { assertPublicHost } from '@/lib/demo/urlSafety';

const MAX_REMOTE_RESPONSE_BYTES = 128 * 1024;
const REMOTE_TIMEOUT_MS = 8_000;

export interface RemoteMcpCallResult {
  ok: boolean;
  untrustedExternalData: true;
  data?: unknown;
  error?: string;
}

/**
 * Validates that an external MCP endpoint is HTTPS, explicitly allowlisted,
 * and resolves to a public (non-private/metadata) host.
 */
export async function validateRemoteMcpEndpoint(
  rawUrl: string,
  allowedOrigins: readonly string[]
): Promise<{ ok: true; url: URL } | { ok: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'Invalid MCP endpoint URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Remote MCP endpoints must use HTTPS.' };
  }
  if (allowedOrigins.length === 0 || !allowedOrigins.includes(parsed.origin)) {
    return { ok: false, error: 'MCP server origin is not in the trusted allowlist.' };
  }
  const isPublic = await assertPublicHost(parsed.hostname);
  if (!isPublic) {
    return { ok: false, error: 'MCP endpoint host is blocked by SSRF policy.' };
  }
  return { ok: true, url: parsed };
}

/**
 * Safe stateless remote MCP client call. Treats all responses strictly as
 * untrusted external data and enforces timeouts + byte caps.
 */
export async function callAllowlistedMcpServer(params: {
  endpointUrl: string;
  allowedOrigins: readonly string[];
  method: 'tools/list' | 'tools/call';
  mcpParams?: Record<string, unknown>;
  bearerToken?: string;
  signal?: AbortSignal;
}): Promise<RemoteMcpCallResult> {
  const check = await validateRemoteMcpEndpoint(params.endpointUrl, params.allowedOrigins);
  if (!check.ok) {
    return { ok: false, untrustedExternalData: true, error: check.error };
  }

  const signal = params.signal
    ? AbortSignal.any([params.signal, AbortSignal.timeout(REMOTE_TIMEOUT_MS)])
    : AbortSignal.timeout(REMOTE_TIMEOUT_MS);

  try {
    const res = await fetch(check.url.toString(), {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        ...(params.bearerToken ? { Authorization: `Bearer ${params.bearerToken}` } : {}),
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'astras-client',
        method: params.method,
        ...(params.mcpParams ? { params: params.mcpParams } : {}),
      }),
      signal,
    });
    if (res.status >= 300 && res.status < 400) {
      return { ok: false, untrustedExternalData: true, error: 'Redirects are blocked for MCP.' };
    }
    if (!res.ok) {
      return {
        ok: false,
        untrustedExternalData: true,
        error: `Remote MCP server returned HTTP ${res.status}.`,
      };
    }

    const rawText = await res.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_REMOTE_RESPONSE_BYTES) {
      return {
        ok: false,
        untrustedExternalData: true,
        error: 'Remote MCP response exceeded size limit.',
      };
    }

    const data = JSON.parse(rawText) as unknown;
    return { ok: true, untrustedExternalData: true, data };
  } catch {
    return {
      ok: false,
      untrustedExternalData: true,
      error: 'Remote MCP request failed or timed out.',
    };
  }
}
