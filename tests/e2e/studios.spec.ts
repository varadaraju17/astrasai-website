import { expect, test } from '@playwright/test';

const STUDIOS = [
  'claim-evidence',
  'doc-studio',
  'image-studio',
  'invoice-auditor',
  'marketing-studio',
  'rag-sandbox',
  'seo-snapshot',
  'url-inspector',
  'voice-studio',
] as const;

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:3000').origin;
  await context.route(
    (url) => ['http:', 'https:'].includes(url.protocol) && url.origin !== origin,
    (route) => route.abort('blockedbyclient')
  );
});

for (const studio of STUDIOS) {
  test(`/tools/${studio} renders within the mobile viewport`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    const response = await page.goto(`/tools/${studio}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const fitsViewport = await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    );
    expect(fitsViewport).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('Voice Studio releases microphone access when recorder setup fails', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => ({
        getTracks: () => [
          { stop: () => sessionStorage.setItem('fixture-microphone-stopped', 'true') },
        ],
      }),
    });
    Object.defineProperty(window, 'MediaRecorder', {
      value: class {
        constructor() {
          throw new Error('Fixture recorder setup failure');
        }
      },
    });
  });

  await page.goto('/tools/voice-studio');
  const record = page.getByRole('button', { name: 'Record from Microphone' });
  await record.click();
  await expect(
    page.getByText('Could not record from the microphone.', { exact: false })
  ).toBeVisible();
  await expect(record).toBeEnabled();
  expect(await page.evaluate(() => sessionStorage.getItem('fixture-microphone-stopped'))).toBe(
    'true'
  );
});
