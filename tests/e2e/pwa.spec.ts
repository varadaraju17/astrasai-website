import { expect, test } from '@playwright/test';

test('keeps unrelated caches and serves the offline page through the service worker', async ({
  page,
  context,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:3000').origin;
  await context.route(
    (url) => ['http:', 'https:'].includes(url.protocol) && url.origin !== origin,
    (route) => route.abort('blockedbyclient')
  );

  // Open a same-origin resource that doesn't register the worker.
  await page.goto('/manifest.json');
  await page.evaluate(async () => {
    await caches.open('unrelated-component-cache');
    await caches.open('astras-pwa-old-fixture');
  });

  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const keys = await page.evaluate(() => caches.keys());
  expect(keys).toContain('unrelated-component-cache');
  expect(keys).not.toContain('astras-pwa-old-fixture');

  try {
    await context.setOffline(true);
    await page.goto('/about', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
