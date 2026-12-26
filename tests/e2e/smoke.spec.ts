import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

function documentResponse(page: Page, pathname: string) {
  return page.waitForResponse(
    (response) =>
      response.request().isNavigationRequest() &&
      response.request().resourceType() === 'document' &&
      new URL(response.url()).pathname === pathname
  );
}

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:3000').origin;
  await context.route(
    (url) => ['http:', 'https:'].includes(url.protocol) && url.origin !== origin,
    (route) => route.abort('blockedbyclient')
  );
});

test.describe('Astras AI smoke suite', () => {
  test('homepage renders cleanly with a single <main> landmark', async ({ page }) => {
    const res = await page.goto('/');
    expect(res?.status()).toBe(200);
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('/login renders Sign In and Create Account tabs', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.getByRole('tab', { name: 'Sign In' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Create Account' })).toBeVisible();

    await page.getByRole('tab', { name: 'Create Account' }).click();
    await expect(page.getByLabel(/Full Name/i)).toBeVisible();
    await expect(page.getByLabel(/Confirm Password/i)).toBeVisible();
  });

  test('/demo-preview gates unauthenticated visitors', async ({ page }) => {
    await page.goto('/demo-preview');
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.getByText(/Sign in to generate/i).first()).toBeVisible();
  });

  test('demo generation distinguishes an unauthenticated request from a forbidden origin', async ({
    request,
    baseURL,
  }) => {
    const data = { businessName: 'Test Biz', industry: 'SaaS' };
    const unauthenticated = await request.post('/api/generate-demo', {
      headers: { Origin: baseURL ?? 'http://127.0.0.1:3000' },
      data,
    });
    expect(unauthenticated.status()).toBe(401);
    expect(await unauthenticated.json()).toMatchObject({ requiresAuth: true });

    const forbidden = await request.post('/api/generate-demo', {
      headers: { Origin: 'https://untrusted.invalid' },
      data,
    });
    expect(forbidden.status()).toBe(403);
  });

  test('installs the preview document CSP on entry and restores the public CSP on exit', async ({
    page,
  }) => {
    const previewHosts = [
      'https://cdn.tailwindcss.com',
      'https://fonts.googleapis.com',
      'https://fonts.gstatic.com',
    ];
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Sign In', exact: true }).first()).toBeVisible();

    const [preview] = await Promise.all([
      documentResponse(page, '/demo-preview'),
      page.locator('footer').getByRole('link', { name: 'Website Builder', exact: true }).click(),
    ]);
    expect(preview.status()).toBe(200);
    const previewPolicy = (await preview.headerValue('content-security-policy')) ?? '';
    for (const host of previewHosts) expect(previewPolicy).toContain(host);
    await expect(page.getByText(/Sign in to generate/i).first()).toBeVisible();

    const [home] = await Promise.all([
      documentResponse(page, '/'),
      page.locator('footer a[href="/"]').first().click(),
    ]);
    expect(home.status()).toBe(200);
    const publicPolicy = (await home.headerValue('content-security-policy')) ?? '';
    expect(publicPolicy).toContain("default-src 'self'");
    for (const host of previewHosts) expect(publicPolicy).not.toContain(host);
  });

  for (const path of ['/dashboard', '/admin']) {
    test(`${path} redirects guests to sign in`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(
        (url) => url.pathname === '/login' && url.searchParams.get('next') === path
      );
      await expect(page.getByRole('tab', { name: 'Sign In' })).toBeVisible();
    });
  }

  test('private APIs reject a guest while session discovery returns an anonymous state', async ({
    request,
  }) => {
    const session = await request.get('/api/auth/session');
    expect(session.status()).toBe(200);
    expect(await session.json()).toMatchObject({ user: null, quotas: null });

    const routes = ['/api/account/activity', '/api/admin/overview', '/api/previews'];
    for (const path of routes) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(401);
    }
  });

  test('chat opens by keyboard and restores focus on Escape at mobile width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await page.goto('/');
    const trigger = page.getByRole('button', { name: 'Ask AI Assistant' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Astra AI Assistant' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('a signed-in dashboard fixture opens and downloads the saved preview in a sandbox', async ({
    page,
  }) => {
    await page.route('**/api/auth/session', (route) =>
      route.fulfill({
        json: {
          user: {
            uid: 'preview-fixture',
            displayName: 'Test User',
            email: 'fixture@example.test',
            role: 'user',
            plan: 'free',
            tier: 'free',
            disabled: false,
          },
          quotas: null,
        },
      })
    );
    await page.route('**/api/previews', (route) =>
      route.fulfill({
        json: {
          previews: [
            {
              id: 'preview-fixture',
              businessName: 'Fixture Preview',
              industry: 'Testing',
              createdAt: '2026-01-01T00:00:00.000Z',
              theme: 'light',
              version: 1,
            },
          ],
        },
      })
    );
    await page.route('**/api/account/activity', (route) => route.fulfill({ json: { events: [] } }));
    await page.route('**/api/previews/preview-fixture', (route) =>
      route.fulfill({
        json: {
          html: '<!doctype html><html><head></head><body><h1>Fixture Website</h1></body></html>',
        },
      })
    );

    await page.goto('/dashboard');
    await page.getByRole('tab', { name: /Saved Previews/ }).click();
    const preview = page.getByRole('button', { name: 'Preview', exact: true });
    await preview.click();
    const dialog = page.getByRole('dialog', { name: 'Preview Fixture Preview' });
    await expect(dialog.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts');
    await expect(
      dialog.frameLocator('iframe').getByRole('heading', { name: 'Fixture Website' })
    ).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Download' }).click(),
    ]);
    const file = await download.path();
    expect(file).toBeTruthy();
    const exported = await page.context().newPage();
    await exported.setContent(await readFile(file!, 'utf8'));
    await expect(exported.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts');
    await expect(
      exported.frameLocator('iframe').getByRole('heading', { name: 'Fixture Website' })
    ).toBeVisible();
  });

  test('/pricing toggles between INR and USD', async ({ page }) => {
    await page.goto('/pricing');
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.getByText('₹15,000').first()).toBeVisible();

    const usdBtn = page.getByRole('button', { name: /USD/i }).first();
    await usdBtn.click();
    await expect(page.getByText(/\$162/).first()).toBeVisible();
  });

  test('legal pages reflect Firebase Auth, HttpOnly cookies, and self-service deletion', async ({
    page,
  }) => {
    await page.goto('/privacy-policy');
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.getByText(/__astras_session|HttpOnly/i).first()).toBeVisible();
    await expect(page.getByText(/DELETE/i).first()).toBeVisible();

    await page.goto('/terms-of-service');
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.getByText(/Firebase/i).first()).toBeVisible();
    await expect(page.getByText(/DELETE/i).first()).toBeVisible();
  });
});
