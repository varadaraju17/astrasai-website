import https from 'node:https';
import { pinnedAddressLookup, resolvePublicHost } from '@/lib/demo/urlSafety';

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
 * and resolves exclusively to public (non-private/metadata) IPs.
 */
export async function validateRemoteMcpEndpoint(
  rawUrl: string,
  allowedOrigins: readonly string[]
): Promise<{ ok: true; url: URL; address: string; family: 4 | 6 } | { ok: false; error: string }> {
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
  const resolved = await resolvePublicHost(parsed.hostname);
  if (!resolved.ok) {
    return { ok: false, error: 'MCP endpoint host is blocked by SSRF policy.' };
  }
  return { ok: true, url: parsed, address: resolved.address, family: resolved.family };
}

function isValidJsonRpcEnvelope(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return record.jsonrpc === '2.0' && ('result' in record || 'error' in record);
}

/**
 * Safe stateless remote MCP client call:
 * - Pins the validated DNS IP via `pinnedAddressLookup` to prevent DNS rebinding TOCTOU.
 * - Streams response incrementally and destroys the socket immediately past 128 KB (no OOM).
 * - Requires JSON Content-Type and validates the JSON-RPC 2.0 envelope.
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

  const payload = JSON.stringify({
    jsonrpc: '2.0',
    id: 'astras-client',
    method: params.method,
    ...(params.mcpParams ? { params: params.mcpParams } : {}),
  });

  return new Promise<RemoteMcpCallResult>((resolve) => {
    let settled = false;
    const finish = (result: RemoteMcpCallResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const port = check.url.port ? Number(check.url.port) : 443;
    const req = https.request(
      {
        hostname: check.url.hostname,
        servername: check.url.hostname,
        port,
        path: `${check.url.pathname}${check.url.search}`,
        method: 'POST',
        timeout: REMOTE_TIMEOUT_MS,
        lookup: pinnedAddressLookup(check.address, check.family),
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Content-Length': Buffer.byteLength(payload, 'utf8'),
          ...(params.bearerToken ? { Authorization: `Bearer ${params.bearerToken}` } : {}),
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.destroy();
          finish({
            ok: false,
            untrustedExternalData: true,
            error: 'Redirects are blocked for MCP.',
          });
          return;
        }
        if (status < 200 || status >= 300) {
          res.destroy();
          finish({
            ok: false,
            untrustedExternalData: true,
            error: `Remote MCP server returned HTTP ${status}.`,
          });
          return;
        }
        const contentType = String(res.headers['content-type'] ?? '').toLowerCase();
        if (!contentType.includes('application/json')) {
          res.destroy();
          finish({
            ok: false,
            untrustedExternalData: true,
            error: 'Remote MCP server must respond with application/json.',
          });
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_REMOTE_RESPONSE_BYTES) {
            res.destroy();
            req.destroy();
            finish({
              ok: false,
              untrustedExternalData: true,
              error: 'Remote MCP response exceeded size limit.',
            });
            return;
          }
          chunks.push(chunk);
        });

        res.on('end', () => {
          if (settled) return;
          try {
            const rawText = Buffer.concat(chunks).toString('utf8');
            const data = JSON.parse(rawText) as unknown;
            if (!isValidJsonRpcEnvelope(data)) {
              finish({
                ok: false,
                untrustedExternalData: true,
                error: 'Invalid JSON-RPC 2.0 response envelope.',
              });
              return;
            }
            finish({ ok: true, untrustedExternalData: true, data });
          } catch {
            finish({
              ok: false,
              untrustedExternalData: true,
              error: 'Remote MCP server returned invalid JSON.',
            });
          }
        });

        res.on('error', () => {
          finish({
            ok: false,
            untrustedExternalData: true,
            error: 'Remote MCP stream failed.',
          });
        });
      }
    );

    const onAbort = () => {
      req.destroy();
      finish({
        ok: false,
        untrustedExternalData: true,
        error: 'Remote MCP request aborted.',
      });
    };
    if (params.signal) {
      if (params.signal.aborted) {
        onAbort();
        return;
      }
      params.signal.addEventListener('abort', onAbort, { once: true });
      req.on('close', () => params.signal?.removeEventListener('abort', onAbort));
    }

    req.on('timeout', () => {
      req.destroy();
      finish({
        ok: false,
        untrustedExternalData: true,
        error: 'Remote MCP request failed or timed out.',
      });
    });

    req.on('error', () => {
      finish({
        ok: false,
        untrustedExternalData: true,
        error: 'Remote MCP request failed or timed out.',
      });
    });

    req.write(payload);
    req.end();
  });
}
