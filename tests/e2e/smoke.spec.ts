import { expect, test } from '@playwright/test';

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

  test('/demo-preview gates unauthenticated visitors and API returns 401', async ({
    page,
    request,
    baseURL,
  }) => {
    await page.goto('/demo-preview');
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.getByText(/Sign In Free/i).first()).toBeVisible();

    const apiRes = await request.post('/api/generate-demo', {
      headers: { Origin: baseURL || 'http://127.0.0.1:3000' },
      data: { businessName: 'Test Biz', industry: 'SaaS' },
    });
    expect([401, 403]).toContain(apiRes.status());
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
