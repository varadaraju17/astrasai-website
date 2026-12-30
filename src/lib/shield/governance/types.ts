export const RULE7_DETAIL_WINDOW_HOURS = 72;
export const SHIELD_GOVERNANCE_VERSION = '1.0.0';

export const SHIELD_GOVERNANCE_COLLECTIONS = {
  policies: 'privacy_policies',
  purposes: 'privacy_purposes',
  consents: 'privacy_consents',
  consentEvents: 'privacy_consent_events',
  processors: 'privacy_processor_registry',
  rightsRequests: 'privacy_rights_requests',
  incidents: 'privacy_incidents',
  auditEvents: 'privacy_audit_events',
} as const;

export type LegalBasis = 'consent' | 'legitimate_use' | 'legal_obligation';

export interface PrivacyPolicyVersion {
  id: string;
  version: string;
  title: string;
  summary: string;
  language: 'en' | 'hi' | 'kn';
  status: 'draft' | 'published' | 'retired';
  publishedAt?: string;
  createdBy: string;
  createdAt: string;
}

export interface PrivacyPurpose {
  key: string;
  workspaceId: string;
  label: string;
  description: string;
  legalBasis: LegalBasis;
  retentionDays: number;
  legalHoldAllowed: boolean;
  requiredNoticeVersion: string;
  active: boolean;
  updatedAt: string;
}

export interface ConsentRecord {
  id: string;
  workspaceId: string;
  subjectUid: string;
  purposeKey: string;
  noticeVersion: string;
  granted: boolean;
  revision: number;
  channel: 'web' | 'api' | 'admin';
  grantedAt?: string;
  withdrawnAt?: string;
  updatedAt: string;
}

export interface ConsentEvent {
  id: string;
  consentId: string;
  workspaceId: string;
  subjectUid: string;
  purposeKey: string;
  action: 'grant' | 'withdraw' | 'notice_update';
  noticeVersion: string;
  revision: number;
  actorUid: string;
  recordedAt: string;
}

export interface ProcessorEntry {
  id: string;
  name: string;
  category: 'ai_inference' | 'storage' | 'cache' | 'auth' | 'email' | 'compute';
  tier: 'free' | 'self_hosted' | 'existing_infra';
  region: string;
  purposeKeys: string[];
  handlesRawPii: boolean;
  redactionRequired: boolean;
  status: 'approved' | 'review_required' | 'disabled';
  notes: string;
}

export type RightsRequestType =
  'access' | 'correction' | 'erasure' | 'grievance' | 'withdraw_consent';

export type RightsRequestStatus =
  'submitted' | 'in_review' | 'completed' | 'partially_completed' | 'rejected';

export type ErasureTargetName =
  | 'conversations'
  | 'conversation_messages'
  | 'agent_memories'
  | 'rag_knowledge'
  | 'saved_previews'
  | 'semantic_cache'
  | 'consents';

export type ErasureTargetOutcome =
  'completed' | 'pending' | 'legal_hold_exception' | 'unavailable' | 'failed';

export interface ErasureTargetReceipt {
  target: ErasureTargetName;
  outcome: ErasureTargetOutcome;
  deletedCount: number;
  reason?: string;
  processedAt: string;
}

export interface RightsRequestRecord {
  id: string;
  workspaceId: string;
  subjectUid: string;
  type: RightsRequestType;
  status: RightsRequestStatus;
  reason: string;
  idempotencyKey: string;
  legalHold: boolean;
  legalHoldReason?: string;
  receipts: ErasureTargetReceipt[];
  createdAt: string;
  updatedAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';

export type IncidentStatus =
  | 'detected'
  | 'triaging'
  | 'contained'
  | 'initial_notice_drafted'
  | 'initial_notice_approved'
  | 'detail_report_drafted'
  | 'detail_report_approved'
  | 'closed';

export interface Rule7NoticeDraft {
  audience: 'dpbi' | 'data_principal';
  stage: 'initial_without_delay' | 'detailed_72h';
  subject: string;
  body: string;
  generatedAt: string;
  humanApprovalRequired: true;
  approvedBy?: string;
  approvedAt?: string;
}

export interface PrivacyIncidentRecord {
  id: string;
  workspaceId: string;
  title: string;
  summary: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  isDrill: boolean;
  affectedCategories: string[];
  estimatedSubjects: number;
  containmentActions: string;
  rootCause: string;
  remediationPlan: string;
  discoveredAt: string;
  detailDeadlineAt: string;
  initialNoticeDraft?: Rule7NoticeDraft;
  detailReportDraft?: Rule7NoticeDraft;
  dpbiNoticeApprovedBy?: string;
  dpbiNoticeApprovedAt?: string;
  createdBy: string;
  updatedAt: string;
}

export interface PrivacyAuditEntry {
  id: string;
  seq: number;
  workspaceId: string;
  actorUid: string;
  action: string;
  target: string;
  details: string;
  prevHash: string;
  hash: string;
  createdAt: string;
}
