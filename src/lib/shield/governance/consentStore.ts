import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import {
  SHIELD_GOVERNANCE_COLLECTIONS,
  type ConsentEvent,
  type ConsentRecord,
  type PrivacyPolicyVersion,
  type PrivacyPurpose,
  type ProcessorEntry,
} from './types';

export const DEFAULT_PRIVACY_POLICY_VERSION = 'dpdp-2026.1';

export const DEFAULT_PRIVACY_PURPOSES: readonly PrivacyPurpose[] = [
  {
    key: 'ai_chat_processing',
    workspaceId: 'global',
    label: 'AI Chat & Assistant Processing',
    description: 'Send Shield-redacted prompts to eligible free-tier AI models to answer queries.',
    legalBasis: 'consent',
    retentionDays: 90,
    legalHoldAllowed: false,
    requiredNoticeVersion: DEFAULT_PRIVACY_POLICY_VERSION,
    active: true,
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
  {
    key: 'knowledge_rag_indexing',
    workspaceId: 'global',
    label: 'Knowledge Base & RAG Indexing',
    description: 'Index uploaded workspace documents into isolated vector/lexical search chunks.',
    legalBasis: 'consent',
    retentionDays: 180,
    legalHoldAllowed: true,
    requiredNoticeVersion: DEFAULT_PRIVACY_POLICY_VERSION,
    active: true,
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
  {
    key: 'persistent_agent_memory',
    workspaceId: 'global',
    label: 'Persistent Agent Memory',
    description: 'Store user-approved facts across conversations to improve workspace assistance.',
    legalBasis: 'consent',
    retentionDays: 120,
    legalHoldAllowed: false,
    requiredNoticeVersion: DEFAULT_PRIVACY_POLICY_VERSION,
    active: true,
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
  {
    key: 'security_audit_logging',
    workspaceId: 'global',
    label: 'Security & Tamper-Evident Audit Logging',
    description: 'Retain redacted SHA-256 hash-chained operational and breach-response records.',
    legalBasis: 'legal_obligation',
    retentionDays: 365,
    legalHoldAllowed: true,
    requiredNoticeVersion: DEFAULT_PRIVACY_POLICY_VERSION,
    active: true,
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
];

export const DEFAULT_PROCESSOR_REGISTRY: readonly ProcessorEntry[] = [
  {
    id: 'gemini-free',
    name: 'Google Gemini API (Free Tier)',
    category: 'ai_inference',
    tier: 'free',
    region: 'global',
    purposeKeys: ['ai_chat_processing', 'knowledge_rag_indexing'],
    handlesRawPii: false,
    redactionRequired: true,
    status: 'approved',
    notes:
      'Outbound prompts pass through Shield egressGuard; raw image/audio requires explicit user consent.',
  },
  {
    id: 'groq-free',
    name: 'Groq Cloud (Free Tier)',
    category: 'ai_inference',
    tier: 'free',
    region: 'global',
    purposeKeys: ['ai_chat_processing'],
    handlesRawPii: false,
    redactionRequired: true,
    status: 'approved',
    notes: 'Outbound prompts pass through Shield egressGuard; zero-paid guardrail enforced.',
  },
  {
    id: 'openrouter-free',
    name: 'OpenRouter (:free models only)',
    category: 'ai_inference',
    tier: 'free',
    region: 'global',
    purposeKeys: ['ai_chat_processing'],
    handlesRawPii: false,
    redactionRequired: true,
    status: 'approved',
    notes: 'Strict ALLOW_PAID_INFERENCE=false; Shield redaction enforced before dispatch.',
  },
  {
    id: 'firebase-firestore',
    name: 'Firebase Auth & Cloud Firestore',
    category: 'storage',
    tier: 'existing_infra',
    region: 'configured-project-region',
    purposeKeys: ['knowledge_rag_indexing', 'persistent_agent_memory', 'security_audit_logging'],
    handlesRawPii: true,
    redactionRequired: false,
    status: 'approved',
    notes: 'Server-only Admin SDK access; default-deny rules for all privacy_* collections.',
  },
  {
    id: 'upstash-redis',
    name: 'Upstash Redis',
    category: 'cache',
    tier: 'existing_infra',
    region: 'configured-project-region',
    purposeKeys: ['ai_chat_processing'],
    handlesRawPii: false,
    redactionRequired: true,
    status: 'approved',
    notes: 'Used for rate limiting, locks, and permission-scoped redacted caches.',
  },
  {
    id: 'cloud-run-fastapi',
    name: 'Astras FastAPI Microservice (Cloud Run)',
    category: 'compute',
    tier: 'existing_infra',
    region: 'configured-project-region',
    purposeKeys: ['ai_chat_processing'],
    handlesRawPii: false,
    redactionRequired: true,
    status: 'approved',
    notes: 'Python shield_policy.py parity guard applied before all outbound LLM calls.',
  },
];

export const DEFAULT_POLICY_VERSION_DOC: PrivacyPolicyVersion = {
  id: DEFAULT_PRIVACY_POLICY_VERSION,
  version: DEFAULT_PRIVACY_POLICY_VERSION,
  title: 'Astras AI Privacy Notice (DPDP-Aligned Draft)',
  summary:
    'Explains purpose-bound processing, Shield local redaction, retention windows, and rights/erasure options. Subject to legal review; not statutory certification or Consent Manager registration.',
  language: 'en',
  status: 'published',
  publishedAt: '2026-12-31T00:00:00.000Z',
  createdBy: 'system',
  createdAt: '2026-12-31T00:00:00.000Z',
};

export function makeConsentDocId(
  workspaceId: string,
  subjectUid: string,
  purposeKey: string
): string {
  const safeWs = workspaceId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'personal';
  const safeUid = subjectUid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const safePurpose = purposeKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `${safeWs}__${safeUid}__${safePurpose}`;
}

export class ShieldGovernanceError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'ShieldGovernanceError';
    this.code = code;
    this.status = status;
  }
}

export async function listPublishedPolicies(db: Firestore): Promise<PrivacyPolicyVersion[]> {
  const snap = await db
    .collection(SHIELD_GOVERNANCE_COLLECTIONS.policies)
    .where('status', '==', 'published')
    .limit(20)
    .get();
  if (snap.empty) return [DEFAULT_POLICY_VERSION_DOC];
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PrivacyPolicyVersion, 'id'>) }));
}

export async function listActivePurposes(
  db: Firestore,
  workspaceId: string
): Promise<PrivacyPurpose[]> {
  const snap = await db
    .collection(SHIELD_GOVERNANCE_COLLECTIONS.purposes)
    .where('active', '==', true)
    .limit(50)
    .get();
  const custom = snap.docs
    .map((d) => d.data() as PrivacyPurpose)
    .filter((p) => p.workspaceId === 'global' || p.workspaceId === workspaceId);
  if (custom.length === 0) return [...DEFAULT_PRIVACY_PURPOSES];
  const byKey = new Map<string, PrivacyPurpose>();
  for (const p of DEFAULT_PRIVACY_PURPOSES) byKey.set(p.key, p);
  for (const p of custom) byKey.set(p.key, p);
  return Array.from(byKey.values());
}

export async function listProcessors(db: Firestore): Promise<ProcessorEntry[]> {
  const snap = await db.collection(SHIELD_GOVERNANCE_COLLECTIONS.processors).limit(50).get();
  if (snap.empty) return [...DEFAULT_PROCESSOR_REGISTRY];
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProcessorEntry, 'id'>) }));
}

export async function listSubjectConsents(
  db: Firestore,
  workspaceId: string,
  subjectUid: string
): Promise<ConsentRecord[]> {
  const snap = await db
    .collection(SHIELD_GOVERNANCE_COLLECTIONS.consents)
    .where('workspaceId', '==', workspaceId)
    .where('subjectUid', '==', subjectUid)
    .limit(100)
    .get();
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConsentRecord, 'id'>) }));
}

/**
 * Transactionally grants or withdraws affirmative consent for a verified active purpose
 * and published notice version, writing an append-only event record atomically.
 */
export async function recordConsentDecision(
  db: Firestore,
  input: {
    workspaceId: string;
    subjectUid: string;
    actorUid: string;
    purposeKey: string;
    noticeVersion: string;
    granted: boolean;
    channel: 'web' | 'api' | 'admin';
  }
): Promise<{ consent: ConsentRecord; event: ConsentEvent }> {
  const purposes = await listActivePurposes(db, input.workspaceId);
  const purpose = purposes.find((p) => p.key === input.purposeKey && p.active);
  if (!purpose) {
    throw new ShieldGovernanceError(
      'UNKNOWN_PURPOSE',
      'Purpose is not active or does not exist.',
      404
    );
  }
  const policies = await listPublishedPolicies(db);
  const notice = policies.find(
    (p) => p.version === input.noticeVersion && p.status === 'published'
  );
  if (!notice) {
    throw new ShieldGovernanceError(
      'INVALID_NOTICE_VERSION',
      'Consent must reference a published privacy notice version.',
      400
    );
  }

  const consentId = makeConsentDocId(input.workspaceId, input.subjectUid, input.purposeKey);
  const consentRef = db.collection(SHIELD_GOVERNANCE_COLLECTIONS.consents).doc(consentId);
  const eventRef = db
    .collection(SHIELD_GOVERNANCE_COLLECTIONS.consentEvents)
    .doc(`ce_${crypto.randomUUID()}`);

  return db.runTransaction(async (tx) => {
    const existingSnap = await tx.get(consentRef);
    const existing = existingSnap.exists ? (existingSnap.data() as ConsentRecord) : undefined;
    const now = new Date().toISOString();
    const revision = (existing?.revision ?? 0) + 1;

    const consent: ConsentRecord = {
      id: consentId,
      workspaceId: input.workspaceId,
      subjectUid: input.subjectUid,
      purposeKey: input.purposeKey,
      noticeVersion: notice.version,
      granted: input.granted,
      revision,
      channel: input.channel,
      ...(input.granted
        ? { grantedAt: now }
        : {
            ...(existing?.grantedAt ? { grantedAt: existing.grantedAt } : {}),
            withdrawnAt: now,
          }),
      updatedAt: now,
    };

    const event: ConsentEvent = {
      id: eventRef.id,
      consentId,
      workspaceId: input.workspaceId,
      subjectUid: input.subjectUid,
      purposeKey: input.purposeKey,
      action: input.granted ? 'grant' : 'withdraw',
      noticeVersion: notice.version,
      revision,
      actorUid: input.actorUid,
      recordedAt: now,
    };

    tx.set(consentRef, consent);
    tx.set(eventRef, event);
    return { consent, event };
  });
}
