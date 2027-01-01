import crypto from 'node:crypto';
import fs from 'node:fs';

/**
 * Automated 5-role staging acceptance runner (zero secrets printed or written).
 *
 * Usage:
 *   PATH="/opt/homebrew/opt/node@22/bin:$PATH" node scripts/staging-acceptance.mjs
 *   PATH="/opt/homebrew/opt/node@22/bin:$PATH" node scripts/staging-acceptance.mjs --live-llm
 *
 * Reads `.env.staging.local`:
 *   - STAGING_URL
 *   - STAGING_FIREBASE_PROJECT_ID (must NOT be astras-ai-main)
 *   - STAGING_FIREBASE_API_KEY (public Firebase Web API key for astras-ai-staging)
 *   - STAGING_OWNER_EMAIL / STAGING_OWNER_PASSWORD
 *   - STAGING_ADMIN_EMAIL / STAGING_ADMIN_PASSWORD
 *   - STAGING_EDITOR_EMAIL / STAGING_EDITOR_PASSWORD
 *   - STAGING_VIEWER_EMAIL / STAGING_VIEWER_PASSWORD
 *   - STAGING_NONMEMBER_EMAIL / STAGING_NONMEMBER_PASSWORD
 *   - Optional: STAGING_WORKSPACE_ID (defaults to discovering owner's first workspace)
 *
 * Writes sanitized pass/fail evidence to `/tmp/astras_staging_acceptance.json`.
 */

const ENV_FILE = '.env.staging.local';
const OUT_FILE = '/tmp/astras_staging_acceptance.json';
const LIVE_LLM = process.argv.includes('--live-llm');
const MAX_LLM_CALLS = 4;

function loadEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed
      .slice(eq + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
    out[key] = val;
  }
  return out;
}

const env = { ...loadEnvFile(ENV_FILE), ...process.env };
const STAGING_URL = (env.STAGING_URL || '').replace(/\/+$/, '');
const PROJECT_ID = env.STAGING_FIREBASE_PROJECT_ID || '';
const API_KEY = env.STAGING_FIREBASE_API_KEY || '';

if (!STAGING_URL || !PROJECT_ID) {
  console.error('Missing STAGING_URL or STAGING_FIREBASE_PROJECT_ID in .env.staging.local');
  process.exit(1);
}
if (PROJECT_ID === 'astras-ai-main' || !PROJECT_ID.includes('staging')) {
  console.error(`REFUSING to run against non-staging project: ${PROJECT_ID}`);
  process.exit(1);
}
if (!API_KEY) {
  console.error(
    'Missing STAGING_FIREBASE_API_KEY in .env.staging.local (public Firebase Web API key for astras-ai-staging).'
  );
  process.exit(1);
}

async function signInRole(role, email, password) {
  if (!email || !password) {
    return { ok: false, reason: 'missing_credentials' };
  }
  const authRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(API_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  if (!authRes.ok) {
    return { ok: false, reason: `firebase_auth_${authRes.status}` };
  }
  const authData = await authRes.json();
  const idToken = authData.idToken;
  if (!idToken) return { ok: false, reason: 'no_id_token' };

  const sessRes = await fetch(`${STAGING_URL}/api/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: STAGING_URL },
    body: JSON.stringify({ idToken }),
  });
  if (!sessRes.ok) {
    return { ok: false, reason: `session_${sessRes.status}` };
  }
  const setCookies =
    typeof sessRes.headers.getSetCookie === 'function'
      ? sessRes.headers.getSetCookie()
      : [sessRes.headers.get('set-cookie') || ''];
  const cookieHeader = setCookies
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean)
    .join('; ');

  if (!cookieHeader) {
    return { ok: false, reason: 'no_session_cookie' };
  }
  return { ok: true, role, uid: authData.localId, cookie: cookieHeader };
}

async function api(session, method, routePath, body) {
  const res = await fetch(`${STAGING_URL}${routePath}`, {
    method,
    headers: {
      Origin: STAGING_URL,
      Cookie: session.cookie,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

function record(checks, name, pass, detail) {
  checks.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail})`);
}

async function main() {
  const checks = [];
  const sessions = {};
  const roles = ['owner', 'admin', 'editor', 'viewer', 'nonmember'];

  for (const r of roles) {
    const upper = r.toUpperCase();
    const res = await signInRole(
      r,
      env[`STAGING_${upper}_EMAIL`],
      env[`STAGING_${upper}_PASSWORD`]
    );
    if (!res.ok) {
      record(checks, `auth.${r}`, false, res.reason);
    } else {
      sessions[r] = res;
      record(checks, `auth.${r}`, true, 'session established');
    }
  }

  // 1. Discover staging workspace from owner, then admin, then editor
  let workspaceId = env.STAGING_WORKSPACE_ID || '';
  for (const candidate of ['owner', 'admin', 'editor']) {
    if (workspaceId || !sessions[candidate]) continue;
    const list = await api(sessions[candidate], 'GET', '/api/workspaces');
    workspaceId = list.json?.workspaces?.[0]?.workspace?.id || '';
  }
  if (!workspaceId) {
    record(checks, 'workspace.discover', false, 'no workspace found for owner/admin/editor');
  } else {
    record(checks, 'workspace.discover', true, `workspaceId=${workspaceId}`);
  }

  if (workspaceId) {
    // 2. Role read matrix
    for (const r of ['owner', 'admin', 'editor', 'viewer']) {
      if (!sessions[r]) continue;
      const res = await api(sessions[r], 'GET', `/api/workspaces/${workspaceId}`);
      record(
        checks,
        `rbac.read.${r}`,
        res.status === 200,
        `status=${res.status} role=${res.json?.role ?? 'unknown'}`
      );
    }
    if (sessions.nonmember) {
      const res = await api(sessions.nonmember, 'GET', `/api/workspaces/${workspaceId}`);
      record(
        checks,
        'rbac.cross_tenant.nonmember_workspace_read',
        res.status === 404,
        `status=${res.status} (expect 404)`
      );
      const ragList = await api(
        sessions.nonmember,
        'GET',
        `/api/tools/rag-workspaces?enterpriseWorkspaceId=${encodeURIComponent(workspaceId)}`
      );
      record(
        checks,
        'rbac.cross_tenant.nonmember_rag_list',
        ragList.status === 404 ||
          (ragList.status === 200 &&
            !(ragList.json?.workspaces || []).some((w) => w.enterpriseWorkspaceId === workspaceId)),
        `status=${ragList.status} (expect 404 or filtered 200)`
      );
    }

    // 3. Viewer write denials
    const wfPayload = {
      name: `Acceptance Probe ${Date.now()}`,
      version: 1,
      description: 'Synthetic staging acceptance workflow. Safe to delete.',
      workspaceId,
      nodes: [
        { id: 'n1', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        { id: 'n2', type: 'output', position: { x: 180, y: 0 }, data: { label: 'Done' } },
      ],
      edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
    };
    if (sessions.viewer) {
      const vw = await api(sessions.viewer, 'POST', '/api/workflows/defs', wfPayload);
      record(
        checks,
        'rbac.viewer_def_write_denied',
        vw.status === 403,
        `status=${vw.status} (expect 403)`
      );
      const vr = await api(sessions.viewer, 'POST', '/api/workflows/runs', {
        workflowId: 'tpl-technical-seo-audit',
        workspaceId,
      });
      record(
        checks,
        'rbac.viewer_run_denied',
        vr.status === 403,
        `status=${vr.status} (expect 403)`
      );
    }

    // 4. Editor allowed write + lifecycle + approval denial
    if (sessions.editor) {
      const ew = await api(sessions.editor, 'POST', '/api/workflows/defs', wfPayload);
      const defId = ew.json?.def?.id;
      record(
        checks,
        'rbac.editor_def_write',
        ew.status === 201 && Boolean(defId),
        `status=${ew.status}`
      );

      if (defId) {
        const idemKey = `accept-${Date.now()}`;
        const r1 = await api(sessions.editor, 'POST', '/api/workflows/runs', {
          workflowId: defId,
          workspaceId,
          idempotencyKey: idemKey,
          dryRunNoLlm: true,
        });
        const runId1 = r1.json?.run?.id;
        record(
          checks,
          'workflow.create_executes_to_completed',
          r1.status === 201 && r1.json?.run?.status === 'completed',
          `status=${r1.status} runStatus=${r1.json?.run?.status ?? 'none'}`
        );

        const r2 = await api(sessions.editor, 'POST', '/api/workflows/runs', {
          workflowId: defId,
          workspaceId,
          idempotencyKey: idemKey,
          dryRunNoLlm: true,
        });
        record(
          checks,
          'workflow.idempotent_replay',
          r2.status === 200 && r2.json?.run?.id === runId1,
          `status=${r2.status} sameId=${r2.json?.run?.id === runId1}`
        );

        // Enqueue-only -> cancel -> replay stays cancelled
        const cancelKey = `cancel-${Date.now()}`;
        const enq = await api(sessions.editor, 'POST', '/api/workflows/runs', {
          workflowId: defId,
          workspaceId,
          idempotencyKey: cancelKey,
          execute: false,
        });
        const cancelRunId = enq.json?.run?.id;
        const can = cancelRunId
          ? await api(sessions.editor, 'PATCH', '/api/workflows/runs', {
              runId: cancelRunId,
              workspaceId,
              action: 'cancel',
              reason: 'staging acceptance cancel test',
            })
          : { status: 0, json: null };
        const replayCancelled = await api(sessions.editor, 'POST', '/api/workflows/runs', {
          workflowId: defId,
          workspaceId,
          idempotencyKey: cancelKey,
        });
        record(
          checks,
          'workflow.cancel_stays_terminal',
          can.status === 200 && replayCancelled.json?.run?.status === 'cancelled',
          `cancel=${can.status} replayStatus=${replayCancelled.json?.run?.status ?? 'none'}`
        );
      }

      const ea = await api(
        sessions.editor,
        'POST',
        `/api/approvals/${crypto.randomUUID()}/decision`,
        {
          kind: 'workflow',
          decision: 'approved',
          workspaceId,
          workflow: { id: 'editor-probe', ...wfPayload },
          dryRunNoLlm: true,
        }
      );
      record(
        checks,
        'rbac.editor_approval_denied',
        ea.status === 403 || ea.status === 503,
        `status=${ea.status} (403 role-denied, 503 if workflow_studio flag off)`
      );
    }

    // 5. Optional capped free-tier LLM smoke (<= MAX_LLM_CALLS, ALLOW_PAID_INFERENCE=false)
    const llmSession = sessions.owner || sessions.admin;
    if (LIVE_LLM && llmSession) {
      let calls = 0;
      if (calls < MAX_LLM_CALLS) {
        calls += 1;
        const gw = await api(llmSession, 'POST', '/api/gateway/chat', {
          prompt: 'Reply in one short sentence confirming you are online.',
          tier: 'low',
          maxTokens: 120,
          workspaceId,
        });
        record(
          checks,
          'llm.gateway_chat_free_tier',
          gw.status === 200 && Boolean(gw.json?.text),
          `status=${gw.status} model=${gw.json?.modelId ?? 'none'} tokens=${gw.json?.totalTokens ?? 0}`
        );
      }
      if (calls < MAX_LLM_CALLS) {
        calls += 1;
        const reactRes = await api(llmSession, 'POST', '/api/orchestrator/run', {
          task: 'Search the supplied text for the phrase "zero paid inference".',
          mode: 'react',
          workspaceId,
          suppliedText: 'Astras AI enforces zero paid inference strictly.',
          agent: {
            name: 'Acceptance ReAct Probe',
            instructions: 'Use search_supplied_text if helpful, then answer concisely.',
            tier: 'low',
            allowedTools: ['search_supplied_text'],
            maxSteps: 3,
            tokenBudget: 1500,
            requiresApprovalForActions: true,
            confidentialOnly: false,
          },
        });
        record(
          checks,
          'llm.orchestrator_react_mode',
          reactRes.status === 200 && reactRes.json?.status === 'completed',
          `status=${reactRes.status} runStatus=${reactRes.json?.status ?? 'none'} tokens=${reactRes.json?.totalTokensUsed ?? 0}`
        );
      }
    }
  }

  // Sign out cleanly
  for (const r of Object.keys(sessions)) {
    await api(sessions[r], 'DELETE', '/api/auth/session').catch(() => {});
  }

  const passed = checks.filter((c) => c.pass).length;
  const failed = checks.filter((c) => !c.pass).length;
  const summary = {
    checkedAt: new Date().toISOString(),
    target: STAGING_URL,
    projectId: PROJECT_ID,
    liveLlm: LIVE_LLM,
    passed,
    failed,
    checks,
  };
  fs.writeFileSync(OUT_FILE, JSON.stringify(summary, null, 2));
  console.log(`\nDone: ${passed} passed, ${failed} failed. Saved sanitized JSON -> ${OUT_FILE}`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Runner error:', err?.message || err);
  process.exit(1);
});
