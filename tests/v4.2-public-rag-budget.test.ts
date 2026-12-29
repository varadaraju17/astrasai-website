import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMBEDDING_DIM, EMBEDDING_MODEL_ID } from '@/lib/agent/rag/vectorStore';

const mocks = vi.hoisted(() => ({
  embedBudget: vi.fn(),
  answerBudget: vi.fn(),
  search: vi.fn(),
}));

vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => ({
    collection: () => ({
      doc: () => ({
        get: async () => ({
          exists: true,
          data: () => ({ active: true, workspaceId: 'kb', userId: 'owner' }),
        }),
      }),
      add: async () => ({}),
    }),
  }),
}));
vi.mock('@/lib/agent/rag/firestoreVectorStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/agent/rag/firestoreVectorStore')>()),
  canUsePublicRagWorkspace: async () => true,
  searchFirestoreVectors: mocks.search,
}));
vi.mock('@/lib/security/providerBudget', () => ({
  checkAutoMaintenance: async () => ({ underMaintenance: false }),
  reserveProviderCall: mocks.embedBudget,
  reserveModelCall: mocks.answerBudget,
  recordProviderTokens: async () => {},
}));
vi.mock('@/lib/security/rateLimit', () => ({
  checkRateLimit: async () => ({ ok: true }),
  getUtcDayBucket: () => '2026-01-01',
}));
vi.mock('@/lib/system/settings', () => ({
  getSystemSettings: async () => ({}),
  isSkillEnabled: () => true,
}));

import { POST as widgetChat } from '@/app/api/tools/rag-widget-chat/route';
import { generateWhatsAppReply } from '@/lib/whatsapp/handlers';

const channels = [
  {
    name: 'Widget',
    reply: () =>
      widgetChat(
        new Request('http://localhost:3000/api/tools/rag-widget-chat', {
          method: 'POST',
          headers: { Origin: 'http://localhost:3000', 'Content-Type': 'application/json' },
          body: JSON.stringify({ widgetId: 'fixture-widget', question: 'How does setup work?' }),
        })
      ),
  },
  {
    name: 'WhatsApp',
    reply: () =>
      generateWhatsAppReply({
        id: 'fixture-message',
        from: 'fixture-user',
        profileName: 'Fixture',
        type: 'text',
        text: 'How does setup work?',
      }),
  },
];

describe.each(channels)('$name RAG quota boundaries', ({ reply }) => {
  const vector = Array.from({ length: EMBEDDING_DIM }, (_, index) => Number(index === 0));
  const fetchFixture = vi.fn();
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('GEMINI_API_KEY', 'fixture-key');
    vi.stubEnv('WHATSAPP_DEFAULT_WORKSPACE_ID', 'kb');
    vi.stubGlobal('fetch', fetchFixture);
    mocks.embedBudget.mockResolvedValue({ ok: true });
    mocks.answerBudget.mockResolvedValue({ ok: true });
    mocks.search.mockResolvedValue({
      hits: [{ id: 1, label: 'Setup', text: 'Open the setup guide.', score: 95 }],
    });
    fetchFixture.mockImplementation(async (url: string) =>
      url.endsWith(':embedContent')
        ? Response.json({ embedding: { values: vector } })
        : Response.json({
            candidates: [{ content: { parts: [{ text: 'Open the setup guide. [Source #1]' }] } }],
          })
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('reserves one embedding unit and the answer model separately', async () => {
    await reply();

    expect(mocks.embedBudget).toHaveBeenCalledExactlyOnceWith(
      'gemini',
      channels[0].reply === reply ? expect.any(AbortSignal) : undefined,
      1,
      { model: EMBEDDING_MODEL_ID }
    );
    expect(mocks.answerBudget).toHaveBeenCalledExactlyOnceWith(
      'gemini',
      'gemini-3.5-flash-lite',
      expect.objectContaining({ estimatedTokens: expect.any(Number) })
    );
    expect(fetchFixture).toHaveBeenCalledTimes(2);
  });

  it('skips generation when evidence is missing or the answer model is at capacity', async () => {
    mocks.search.mockResolvedValueOnce({ hits: [] });
    await reply();
    expect(mocks.answerBudget).not.toHaveBeenCalled();
    expect(fetchFixture).toHaveBeenCalledTimes(1);

    mocks.answerBudget.mockResolvedValueOnce({ ok: false, reason: 'budget' });
    await reply();
    expect(mocks.answerBudget).toHaveBeenCalledTimes(1);
    expect(fetchFixture).toHaveBeenCalledTimes(2);
    expect(fetchFixture.mock.calls.every(([url]) => url.endsWith(':embedContent'))).toBe(true);
  });
});
