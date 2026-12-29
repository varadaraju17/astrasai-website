import { expect, test } from '@playwright/test';

const WORKSPACE_ROUTES = [
  '/workspace',
  '/workspace/playground',
  '/workspace/agents',
  '/workspace/workflows',
  '/workspace/evals',
  '/workspace/security',
  '/workspace/observability',
  '/workspace/model-lab',
] as const;

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:3000').origin;
  await context.route(
    (url) => ['http:', 'https:'].includes(url.protocol) && url.origin !== origin,
    (route) => route.abort('blockedbyclient')
  );
});

test.describe('Enterprise Workspace E2E smoke suite', () => {
  for (const route of WORKSPACE_ROUTES) {
    test(`${route} renders cleanly with a single <main> landmark`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on('pageerror', (err) => consoleErrors.push(err.message));

      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      await expect(page.locator('main')).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(consoleErrors).toEqual([]);
    });
  }

  test('/workspace shows current readiness copy and dark-mode toggle works', async ({ page }) => {
    await page.goto('/workspace');
    await expect(page.getByText(/Upcoming Phase 2/i)).toHaveCount(0);
    await expect(page.getByText(/Current Module Readiness/i)).toBeVisible();

    const toggle = page.getByRole('button', { name: /Switch to dark theme/i });
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(page.locator('.workspace-surface')).toHaveAttribute('data-theme', 'dark');
  });

  test('workspace overview keeps its main tasks reachable on mobile', async ({ page }) => {
    for (const width of [320, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/workspace');
      await expect(page.getByRole('link', { name: 'Open AI Chat' })).toHaveAttribute(
        'href',
        '/workspace/chat'
      );
      const shortcuts = page.getByRole('list', { name: 'Workspace shortcuts' });
      await expect(shortcuts.getByRole('link', { name: /Search your knowledge/ })).toHaveAttribute(
        'href',
        '/tools/rag-sandbox'
      );
      await expect(shortcuts.getByRole('link', { name: /Build a workflow/ })).toHaveAttribute(
        'href',
        '/workspace/workflows'
      );
      const readiness = page.getByText('Current module readiness', { exact: true });
      await readiness.press('Enter');
      await expect(
        page.locator('#module-status').getByRole('link', { name: 'Team & access' })
      ).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true
      );
    }
  });

  test('workspace & Sprint A/B/B2 protected APIs fail closed for unauthenticated guests', async ({
    request,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:3000';

    const obs = await request.get('/api/observability/snapshot');
    expect(obs.status()).toBe(401);

    const wsMetrics = await request.get('/api/workspaces/ws-test/metrics');
    expect(wsMetrics.status()).toBe(401);

    const wsList = await request.get('/api/workspaces');
    expect(wsList.status()).toBe(401);

    const evals = await request.post('/api/evals/run', {
      headers: { Origin: origin },
      data: { mode: 'security' },
    });
    expect(evals.status()).toBe(401);

    const approval = await request.post(
      '/api/approvals/00000000-0000-0000-0000-000000000000/decision',
      {
        headers: { Origin: origin },
        data: { kind: 'workflow', decision: 'approved' },
      }
    );
    expect(approval.status()).toBe(401);

    const badOrigin = await request.post('/api/workflows/run', {
      headers: { Origin: 'https://untrusted.invalid' },
      data: {},
    });
    expect(badOrigin.status()).toBe(403);
  });

  test('MCP endpoint handles notifications/initialized (202) and rejects unsupported versions', async ({
    request,
  }) => {
    const badVersion = await request.post('/api/mcp', {
      headers: { 'Mcp-Protocol-Version': '1999-01-01' },
      data: { jsonrpc: '2.0', id: 1, method: 'ping' },
    });
    expect(badVersion.status()).toBe(400);

    const notif = await request.post('/api/mcp', {
      data: { jsonrpc: '2.0', method: 'notifications/initialized' },
    });
    expect([202, 429, 503]).toContain(notif.status());
  });
});
