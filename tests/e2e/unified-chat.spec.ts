import { expect, test } from '@playwright/test';

test('loads a saved thread before sending and keeps the active thread stable during a reply', async ({
  page,
  context,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:3000').origin;
  await context.route(
    (url) => ['http:', 'https:'].includes(url.protocol) && url.origin !== origin,
    (route) => route.abort('blockedbyclient')
  );

  const createdAt = '2026-01-01T00:00:00.000Z';
  const savedConversation = { id: 'saved', title: 'Saved thread', updatedAt: createdAt };
  let allowHistory!: () => void;
  const historyAllowed = new Promise<void>((resolve) => {
    allowHistory = resolve;
  });
  let allowReply!: () => void;
  const replyAllowed = new Promise<void>((resolve) => {
    allowReply = resolve;
  });
  const savedRoles: string[] = [];
  let inferenceRequests = 0;

  await page.route('**/api/workspaces', (route) => route.fulfill({ json: { workspaces: [] } }));
  await page.route('**/api/gateway/models', (route) => route.fulfill({ json: { models: [] } }));
  await page.route('**/api/memories?*', (route) => route.fulfill({ json: { memories: [] } }));
  await page.route('**/api/conversations?*', (route) =>
    route.fulfill({ json: { conversations: [savedConversation] } })
  );
  await page.route('**/api/conversations/saved/messages', async (route) => {
    if (route.request().method() === 'POST') {
      savedRoles.push(route.request().postDataJSON().role);
      await route.fulfill({ status: 201, json: {} });
      return;
    }
    await historyAllowed;
    await route.fulfill({
      json: { messages: [{ id: 'old', role: 'user', content: 'Saved prompt', createdAt }] },
    });
  });
  await page.route('**/api/gateway/chat', async (route) => {
    inferenceRequests += 1;
    await replyAllowed;
    await route.fulfill({ json: { ok: true, text: 'Fixture reply' } });
  });

  try {
    await page.goto('/workspace/chat');
    await page.getByRole('button', { name: 'Saved thread', exact: true }).click();
    const prompt = page.getByRole('textbox', { name: 'Message prompt' });
    await prompt.fill('New prompt');
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
    await prompt.press('Enter');
    expect(inferenceRequests).toBe(0);
    allowHistory();
    await expect(page.getByText('Saved prompt', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'New Chat', exact: true })).toBeDisabled();
    allowReply();
    await expect(page.getByText('Fixture reply', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0);
    expect(inferenceRequests).toBe(1);
    expect(savedRoles).toEqual(['user', 'assistant']);
  } finally {
    allowHistory();
    allowReply();
  }
});
