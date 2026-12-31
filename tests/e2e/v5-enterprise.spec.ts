import { expect, test } from '@playwright/test';

const V5_ROUTES = ['/workspace/runs', '/workspace/projects', '/workspace/support'] as const;

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:3000').origin;
  await context.route(
    (url) => ['http:', 'https:'].includes(url.protocol) && url.origin !== origin,
    (route) => route.abort('blockedbyclient')
  );
});

test.describe('V5.0 Enterprise Modules E2E smoke suite', () => {
  for (const route of V5_ROUTES) {
    test(`${route} renders cleanly with a single <main> landmark`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on('pageerror', (err) => consoleErrors.push(err.message));

      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      await expect(page.locator('main')).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(consoleErrors).toEqual([]);
    });

    test(`${route} avoids horizontal overflow on mobile (320px)`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 844 });
      await page.goto(route);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true
      );
    });
  }

  test('/api/tools/rag-unanswered fails closed for unauthenticated guests', async ({
    request,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:3000';
    const res = await request.get('/api/tools/rag-unanswered', {
      headers: { Origin: origin },
    });
    expect(res.status()).toBe(401);
  });
});
