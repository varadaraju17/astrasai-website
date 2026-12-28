import { listRegisteredTools } from '@/lib/agent/tools/registry';
import type { ToolSideEffect } from '@/lib/agent/tools/types';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import type { WorkspaceRole } from '@/lib/workspace/types';

export interface VerifiedMcpConnector {
  id: string;
  title: string;
  description: string;
  costTier: 'zero';
  sideEffect: ToolSideEffect;
  verified: true;
  builtin: true;
  endpoint: '/api/mcp';
  requiresAuth: boolean;
  requiresApproval: boolean;
  minRole: WorkspaceRole;
}

export interface McpConnectorAuthResult {
  allowed: boolean;
  connectorId: string;
  connector?: VerifiedMcpConnector;
  reason?: string;
}

export interface SanitizedMcpToolOutput<T = unknown> {
  untrustedExternalData: true;
  sanitized: true;
  strippedControlCharsCount: number;
  data: T;
}

const VALID_WORKSPACE_ROLES = new Set<WorkspaceRole>(['viewer', 'editor', 'admin', 'owner']);
const DISALLOWED_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_SANITIZE_DEPTH = 12;

// Strip ASCII C0 controls (except \t, \n, \r), DEL (0x7F), and C1 controls (0x80-0x9F).
const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

function isWorkspaceRole(value: string): value is WorkspaceRole {
  return VALID_WORKSPACE_ROLES.has(value as WorkspaceRole);
}

/**
 * Returns only genuinely functional, zero-cost, built-in MCP connectors
 * registered in Astras AI's tool registry (zero fake or placeholder listings).
 */
export function listVerifiedMcpConnectors(): VerifiedMcpConnector[] {
  return listRegisteredTools({ mcpOnly: true, zeroCostOnly: true })
    .filter((tool) => tool.costTier === 'zero' && tool.exposeOverMcp)
    .map((tool) => ({
      id: tool.id,
      title: tool.title,
      description: tool.description,
      costTier: 'zero' as const,
      sideEffect: tool.sideEffect,
      verified: true as const,
      builtin: true as const,
      endpoint: '/api/mcp' as const,
      requiresAuth: tool.requiresAuth,
      requiresApproval: tool.requiresApproval,
      minRole: tool.requiresApproval || tool.sideEffect !== 'read' ? 'admin' : 'editor',
    }));
}

/**
 * Authorizes an MCP connector invocation against verified built-in connectors
 * and workspace RBAC roles. Fails closed on unknown connectors or roles.
 */
export function authorizeMcpConnectorCall(
  connectorId: string,
  userRole: string | null | undefined
): McpConnectorAuthResult {
  const normalizedId = typeof connectorId === 'string' ? connectorId.trim() : '';
  const connector = listVerifiedMcpConnectors().find((item) => item.id === normalizedId);

  if (!connector) {
    return {
      allowed: false,
      connectorId: normalizedId,
      reason: 'Connector is not a verified zero-cost built-in MCP connector.',
    };
  }

  const normalizedRole = typeof userRole === 'string' ? userRole.trim().toLowerCase() : '';
  if (!isWorkspaceRole(normalizedRole)) {
    return {
      allowed: false,
      connectorId: connector.id,
      connector,
      reason: 'Unrecognized or missing workspace role for MCP connector execution.',
    };
  }

  if (!isRoleAtLeast(normalizedRole, connector.minRole)) {
    return {
      allowed: false,
      connectorId: connector.id,
      connector,
      reason: `Role "${normalizedRole}" lacks minimum "${connector.minRole}" permission for "${connector.id}".`,
    };
  }

  return {
    allowed: true,
    connectorId: connector.id,
    connector,
  };
}

function stripControlCharsFromString(input: string, counter: { count: number }): string {
  return input.replace(CONTROL_CHAR_REGEX, () => {
    counter.count += 1;
    return '';
  });
}

function sanitizeValueRecursive(
  value: unknown,
  depth: number,
  seen: WeakSet<object>,
  counter: { count: number }
): unknown {
  if (typeof value === 'string') {
    return stripControlCharsFromString(value, counter);
  }
  if (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    typeof value === 'number'
  ) {
    return value;
  }
  if (depth >= MAX_SANITIZE_DEPTH) {
    return '[Truncated nested MCP payload]';
  }
  if (typeof value !== 'object') {
    return stripControlCharsFromString(String(value), counter);
  }
  if (seen.has(value)) {
    return '[Circular MCP reference]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValueRecursive(item, depth + 1, seen, counter));
  }

  const out: Record<string, unknown> = {};
  for (const [rawKey, rawVal] of Object.entries(value as Record<string, unknown>)) {
    const cleanKey = stripControlCharsFromString(rawKey, counter);
    if (!cleanKey || DISALLOWED_OBJECT_KEYS.has(cleanKey)) {
      continue;
    }
    out[cleanKey] = sanitizeValueRecursive(rawVal, depth + 1, seen, counter);
  }
  return out;
}

/**
 * Marks any MCP tool output as untrusted external data and recursively strips
 * ASCII/C1 control characters (preserving standard whitespace \t, \n, \r).
 */
export function sanitizeMcpToolOutput<T = unknown>(raw: T): SanitizedMcpToolOutput<T> {
  const counter = { count: 0 };
  const sanitized = sanitizeValueRecursive(raw, 0, new WeakSet<object>(), counter) as T;

  return {
    untrustedExternalData: true,
    sanitized: true,
    strippedControlCharsCount: counter.count,
    data: sanitized,
  };
}
