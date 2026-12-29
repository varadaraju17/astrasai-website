import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';
import { appendMessageSchema } from '@/lib/v4/foundation';
import {
  appendConversationMessage,
  canUseProjectLink,
  getConversationById,
  listConversationMessages,
  ResourceNotFoundError,
} from '@/lib/v4/store';

export const runtime = 'nodejs';

async function authorizeConversation(
  conversationId: string,
  userId: string,
  isAdmin: boolean,
  requireWrite: boolean
): Promise<{ ok: true } | { response: NextResponse }> {
  const conv = conversationId.length <= 80 ? await getConversationById(conversationId) : null;
  if (!conv) {
    return { response: NextResponse.json({ error: 'Conversation not found.' }, { status: 404 }) };
  }
  if (conv.workspaceId) {
    const summary = await getWorkspaceForMember(conv.workspaceId, userId, isAdmin);
    if (
      !summary ||
      !(await canUseProjectLink({
        workspaceId: conv.workspaceId,
        projectId: conv.projectId,
        userId,
      }))
    ) {
      return { response: NextResponse.json({ error: 'Conversation not found.' }, { status: 404 }) };
    }
    if (requireWrite && !isRoleAtLeast(summary.role, 'editor')) {
      return {
        response: NextResponse.json(
          { error: 'Viewers cannot post to workspace conversations.' },
          { status: 403 }
        ),
      };
    }
    return { ok: true };
  }
  if (conv.projectId || (conv.userId !== userId && !isAdmin)) {
    return { response: NextResponse.json({ error: 'Conversation not found.' }, { status: 404 }) };
  }
  return { ok: true };
}

export async function GET(req: Request, context: { params: Promise<{ conversationId: string }> }) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const { conversationId } = await context.params;
  const check = await authorizeConversation(
    conversationId,
    auth.user.uid,
    auth.user.role === 'admin',
    false
  );
  if ('response' in check) return check.response;

  const messages = await listConversationMessages(conversationId);
  return NextResponse.json({ messages }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request, context: { params: Promise<{ conversationId: string }> }) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v4-msg-write', auth.user.uid, 60, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many messages.', limit.retryAfter);

  const { conversationId } = await context.params;
  const check = await authorizeConversation(
    conversationId,
    auth.user.uid,
    auth.user.role === 'admin',
    true
  );
  if ('response' in check) return check.response;

  const body = await readJsonWithLimit(req, 32 * 1024);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const parsed = appendMessageSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a valid message.' }, { status: 400 });
  }

  try {
    const message = await appendConversationMessage({
      conversationId,
      userId: auth.user.uid,
      role: parsed.data.role,
      content: parsed.data.content,
      modelId: parsed.data.modelId,
      tokensUsed: parsed.data.tokensUsed,
      citations: parsed.data.citations,
    });
    return NextResponse.json(
      { message },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    if (err instanceof ResourceNotFoundError) {
      return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Unable to save message.' }, { status: 503 });
  }
}
