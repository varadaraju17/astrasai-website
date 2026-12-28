import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { deleteRagWidgetCascade } from '@/lib/agent/rag/firestoreVectorStore';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';

const widgetSchema = z.object({
  workspaceId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(60),
  primaryColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a valid #RRGGBB color.')
    .default('#0C7C92'),
  greeting: z.string().trim().min(1).max(180).default('Hi! How can I help you today?'),
  allowedOrigins: z.array(z.string().trim().url().max(160)).max(10).default([]),
  active: z.boolean().default(true),
});

function sanitizeWidgetOrigin(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return parsed.origin;
    if (parsed.protocol === 'http:' && parsed.hostname === 'localhost') return parsed.origin;
    return '';
  } catch {
    return '';
  }
}

async function assertRagEnabled(isAdmin: boolean): Promise<NextResponse | null> {
  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'rag_sandbox') && !isAdmin) {
      return NextResponse.json(
        { error: 'Assistant widgets are currently paused.' },
        { status: 503 }
      );
    }
    return null;
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }
}

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const isAdmin = auth.user.role === 'admin';

  const disabled = await assertRagEnabled(isAdmin);
  if (disabled) return disabled;

  const rate = await checkRateLimit('rag-widget-read', auth.user.uid, 60, 60, req.signal);
  if (!rate.ok) {
    return rateLimitedResponse('Too many widget requests. Please wait a moment.', rate.retryAfter);
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const enterpriseWorkspaceId =
    new URL(req.url).searchParams.get('enterpriseWorkspaceId')?.trim() || '';
  let docs: FirebaseFirestore.QueryDocumentSnapshot[];
  if (enterpriseWorkspaceId) {
    if (enterpriseWorkspaceId.length > 80) {
      return NextResponse.json({ error: 'Invalid enterprise workspace id.' }, { status: 400 });
    }
    const member = await getWorkspaceForMember(enterpriseWorkspaceId, auth.user.uid, isAdmin);
    if (!member) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    const wsSnap = await db
      .collection('rag_workspaces')
      .where('enterpriseWorkspaceId', '==', enterpriseWorkspaceId)
      .select()
      .limit(30)
      .get();
    const wsIds = wsSnap.docs.map((d) => d.id);
    if (wsIds.length === 0) {
      return NextResponse.json({ widgets: [] }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const snap = await db
      .collection('rag_widgets')
      .where('workspaceId', 'in', wsIds.slice(0, 30))
      .limit(50)
      .get();
    docs = snap.docs;
  } else {
    const snap = await db
      .collection('rag_widgets')
      .where('userId', '==', auth.user.uid)
      .limit(50)
      .get();
    docs = snap.docs;
  }

  const widgets = docs.map((doc) => {
    const d = doc.data();
    const rawColor = String(d.primaryColor || '').trim();
    return {
      id: doc.id,
      workspaceId: String(d.workspaceId || ''),
      name: String(d.name || 'Support Widget'),
      primaryColor: /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#0C7C92',
      greeting: String(d.greeting || 'Hi! How can I help you today?'),
      allowedOrigins: Array.isArray(d.allowedOrigins) ? d.allowedOrigins.map(String) : [],
      active: d.active !== false,
    };
  });
  return NextResponse.json({ widgets }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;
  const isAdmin = user.role === 'admin';

  const disabled = await assertRagEnabled(isAdmin);
  if (disabled) return disabled;

  const rate = await checkRateLimit('rag-widget-write', user.uid, 20, 60, req.signal);
  if (!rate.ok) {
    return rateLimitedResponse('Too many widget updates. Please wait a moment.', rate.retryAfter);
  }

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = widgetSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid widget configuration.' },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const wsDoc = await db.collection('rag_workspaces').doc(parsed.data.workspaceId).get();
  if (!wsDoc.exists) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }
  const wsData = wsDoc.data();
  const linkedEntId =
    typeof wsData?.enterpriseWorkspaceId === 'string' ? wsData.enterpriseWorkspaceId : '';
  if (linkedEntId) {
    const member = await getWorkspaceForMember(linkedEntId, user.uid, isAdmin);
    if (!member) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(member.role, 'editor')) {
      return NextResponse.json(
        { error: 'Workspace viewers cannot create widgets.' },
        { status: 403 }
      );
    }
  } else if (wsData?.userId !== user.uid && !isAdmin) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }
  const ownerUid = String(wsData?.userId || user.uid);

  const cap = isAdmin ? 50 : user.plan === 'pro' ? 15 : 3;
  const sanitizedOrigins = Array.from(
    new Set(parsed.data.allowedOrigins.map(sanitizeWidgetOrigin).filter(Boolean))
  );

  const ref = db.collection('rag_widgets').doc();
  const created = await db.runTransaction(async (tx) => {
    const existingQuery = db.collection('rag_widgets').where('userId', '==', ownerUid).select();
    const existingSnap = await tx.get(existingQuery);
    if (existingSnap.size >= cap && !isAdmin) {
      return false;
    }
    tx.set(ref, {
      userId: ownerUid,
      workspaceId: parsed.data.workspaceId,
      name: parsed.data.name,
      primaryColor: parsed.data.primaryColor,
      greeting: parsed.data.greeting,
      allowedOrigins: sanitizedOrigins,
      active: parsed.data.active,
      createdAt: FieldValue.serverTimestamp(),
    });
    return true;
  });

  if (!created) {
    return NextResponse.json(
      { error: `Widget limit reached (${cap} max on your current plan).` },
      { status: 403 }
    );
  }

  return NextResponse.json(
    {
      widget: {
        id: ref.id,
        ...parsed.data,
        allowedOrigins: sanitizedOrigins,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const isAdmin = auth.user.role === 'admin';

  const disabled = await assertRagEnabled(isAdmin);
  if (disabled) return disabled;

  const rate = await checkRateLimit('rag-widget-del', auth.user.uid, 15, 60, req.signal);
  if (!rate.ok) {
    return rateLimitedResponse('Too many delete requests. Please wait a moment.', rate.retryAfter);
  }

  const id = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!id || id.length > 80) {
    return NextResponse.json({ error: 'Missing widget id.' }, { status: 400 });
  }

  try {
    let allowLinkedWorkspaceMember = false;
    const db = getAdminDb();
    if (db) {
      const widgetSnap = await db.collection('rag_widgets').doc(id).get();
      const wsId =
        widgetSnap.exists && typeof widgetSnap.data()?.workspaceId === 'string'
          ? widgetSnap.data()!.workspaceId
          : '';
      if (wsId) {
        const wsSnap = await db.collection('rag_workspaces').doc(wsId).get();
        const linkedEntId =
          typeof wsSnap.data()?.enterpriseWorkspaceId === 'string'
            ? wsSnap.data()!.enterpriseWorkspaceId
            : '';
        if (linkedEntId) {
          const member = await getWorkspaceForMember(linkedEntId, auth.user.uid, isAdmin);
          if (!member) {
            return NextResponse.json({ error: 'Widget not found.' }, { status: 404 });
          }
          if (!isRoleAtLeast(member.role, 'editor')) {
            return NextResponse.json(
              { error: 'Workspace viewers cannot delete widgets.' },
              { status: 403 }
            );
          }
          allowLinkedWorkspaceMember = true;
        }
      }
    }

    const deleted = await deleteRagWidgetCascade(
      auth.user.uid,
      id,
      isAdmin,
      allowLinkedWorkspaceMember
    );
    if (!deleted) {
      return NextResponse.json({ error: 'Widget not found.' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not delete widget.' }, { status: 503 });
  }
}
