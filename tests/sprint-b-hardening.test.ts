import { EventEmitter } from 'node:events';
import https from 'node:https';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleMcpJsonRpc, SUPPORTED_MCP_PROTOCOL_VERSIONS } from '@/lib/agent/mcp/server';
import { POST as mcpPost } from '@/app/api/mcp/route';
import { canRemoveWorkspaceMember } from '@/lib/workspace/rbac';
import { callAllowlistedMcpServer } from '@/lib/agent/mcp/client';
import * as urlSafety from '@/lib/demo/urlSafety';

describe('Sprint B hardening regression suite (F-09 through F-13)', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // F-09: MCP client enforces DNS IP pinning, Content-Type, envelope validation, and 128 KB streaming cap
  it('F-09: aborts oversized streaming MCP responses immediately and validates JSON-RPC envelope', async () => {
    vi.spyOn(urlSafety, 'resolvePublicHost').mockResolvedValue({
      ok: true,
      address: '93.184.216.34',
      family: 4,
    });

    const mockReq = (statusCode: number, contentType: string, chunks: Buffer[]) => {
      const req = new EventEmitter() as EventEmitter & {
        write: ReturnType<typeof vi.fn>;
        end: ReturnType<typeof vi.fn>;
        destroy: ReturnType<typeof vi.fn>;
      };
      req.write = vi.fn();
      req.destroy = vi.fn();
      req.end = vi.fn(() => {
        const res = new EventEmitter() as EventEmitter & {
          statusCode: number;
          headers: Record<string, string>;
          destroy: ReturnType<typeof vi.fn>;
        };
        res.statusCode = statusCode;
        res.headers = { 'content-type': contentType };
        res.destroy = vi.fn();
        const cb = capturedCb;
        if (cb) cb(res);
        for (const chunk of chunks) {
          res.emit('data', chunk);
          if (res.destroy.mock.calls.length > 0) return;
        }
        res.emit('end');
      });
      return req;
    };

    let capturedCb: ((res: EventEmitter) => void) | null = null;
    vi.spyOn(https, 'request').mockImplementation((_opts: unknown, cb: unknown) => {
      capturedCb = cb as (res: EventEmitter) => void;
      return mockReq(200, 'application/json', [
        Buffer.alloc(100 * 1024, 'a'),
        Buffer.alloc(40 * 1024, 'b'),
      ]) as unknown as ReturnType<typeof https.request>;
    });

    const oversized = await callAllowlistedMcpServer({
      endpointUrl: 'https://trusted.example/mcp',
      allowedOrigins: ['https://trusted.example'],
      method: 'tools/list',
    });
    expect(oversized.ok).toBe(false);
    expect(oversized.error).toMatch(/size limit/i);

    vi.spyOn(https, 'request').mockImplementation((_opts: unknown, cb: unknown) => {
      capturedCb = cb as (res: EventEmitter) => void;
      return mockReq(200, 'text/html', [
        Buffer.from('<html>not json</html>'),
      ]) as unknown as ReturnType<typeof https.request>;
    });
    const badType = await callAllowlistedMcpServer({
      endpointUrl: 'https://trusted.example/mcp',
      allowedOrigins: ['https://trusted.example'],
      method: 'tools/list',
    });
    expect(badType.ok).toBe(false);
    expect(badType.error).toMatch(/application\/json/i);

    vi.spyOn(https, 'request').mockImplementation((_opts: unknown, cb: unknown) => {
      capturedCb = cb as (res: EventEmitter) => void;
      return mockReq(200, 'application/json', [
        Buffer.from(JSON.stringify({ hello: 'not-jsonrpc' })),
      ]) as unknown as ReturnType<typeof https.request>;
    });
    const badEnv = await callAllowlistedMcpServer({
      endpointUrl: 'https://trusted.example/mcp',
      allowedOrigins: ['https://trusted.example'],
      method: 'tools/list',
    });
    expect(badEnv.ok).toBe(false);
    expect(badEnv.error).toMatch(/JSON-RPC/i);
  });

  // F-10: POST /api/mcp fails closed when Redis rate-limiter is unavailable in production
  it('F-10: fails closed on /api/mcp when Redis is unavailable in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');

    const req = new Request('https://astrasai.in/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
    });
    const res = await mcpPost(req);
    expect([429, 503]).toContain(res.status);
  });

  // F-11: Peer admins cannot remove each other; owner cannot be removed
  it('F-11: enforces strict ROLE_RANK checks for workspace member removal', () => {
    expect(canRemoveWorkspaceMember('admin', 'admin')).toBe(false);
    expect(canRemoveWorkspaceMember('admin', 'owner')).toBe(false);
    expect(canRemoveWorkspaceMember('editor', 'viewer')).toBe(false);
    expect(canRemoveWorkspaceMember('admin', 'editor')).toBe(true);
    expect(canRemoveWorkspaceMember('owner', 'admin')).toBe(true);
    expect(canRemoveWorkspaceMember('owner', 'owner')).toBe(false);
  });

  // F-13: MCP notifications/initialized returns 202, batching & prompt arg interpolation work
  it('F-13: supports notifications/initialized (202), JSON-RPC batches, and prompt args', async () => {
    const notif = await handleMcpJsonRpc(
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { requestId: 'mcp-notif' }
    );
    expect(notif.status).toBe(202);
    expect(notif.body).toBeNull();

    const batch = await handleMcpJsonRpc(
      [
        { jsonrpc: '2.0', id: 1, method: 'ping' },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', id: 2, method: 'resources/list' },
      ],
      { requestId: 'mcp-batch' }
    );
    expect(batch.status).toBe(200);
    expect(Array.isArray(batch.body)).toBe(true);
    expect((batch.body as unknown[]).length).toBe(2);

    const badBatch = await handleMcpJsonRpc([], { requestId: 'mcp-bad-batch' });
    expect(badBatch.status).toBe(400);

    const promptOk = await handleMcpJsonRpc(
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'prompts/get',
        params: { name: 'site_audit_brief', arguments: { url: 'https://astrasai.in' } },
      },
      { requestId: 'mcp-prompt-ok' }
    );
    const promptText = JSON.stringify(promptOk.body);
    expect(promptText).toContain('https://astrasai.in');

    const promptMissing = await handleMcpJsonRpc(
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'prompts/get',
        params: { name: 'site_audit_brief', arguments: { wrong: 'value' } },
      },
      { requestId: 'mcp-prompt-miss' }
    );
    expect((promptMissing.body as { error?: { code: number } }).error?.code).toBe(-32602);
  });

  // F-13: Mcp-Protocol-Version header negotiation
  it('F-13: rejects unsupported Mcp-Protocol-Version header with 400 and echoes supported version', async () => {
    const unsupported = await mcpPost(
      new Request('https://astrasai.in/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Mcp-Protocol-Version': '1999-01-01',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      })
    );
    expect(unsupported.status).toBe(400);

    const supported = await mcpPost(
      new Request('https://astrasai.in/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Mcp-Protocol-Version': SUPPORTED_MCP_PROTOCOL_VERSIONS[1],
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' }),
      })
    );
    expect(supported.status).toBe(200);
    expect(supported.headers.get('Mcp-Protocol-Version')).toBe(SUPPORTED_MCP_PROTOCOL_VERSIONS[1]);
  });
});
