import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { createShield } from '../index';
import { ShieldGovernanceError } from './consentStore';
import {
  RULE7_DETAIL_WINDOW_HOURS,
  SHIELD_GOVERNANCE_COLLECTIONS,
  type IncidentSeverity,
  type IncidentStatus,
  type PrivacyIncidentRecord,
  type Rule7NoticeDraft,
} from './types';

const scrubber = createShield({ profile: 'india-strict' });

function scrub(text: string, maxLen: number): string {
  const clipped = text.trim().slice(0, maxLen);
  const res = scrubber.redact({ text: clipped, blockHighRiskSecrets: false, mode: 'typed' });
  return (res.protectedText ?? clipped).slice(0, maxLen);
}

/**
 * Computes DPDP Rule 7 detailed report deadline (+72 hours from discovery).
 */
export function computeRule7Deadline(discoveredAtIso: string): string {
  const ms = Date.parse(discoveredAtIso);
  const base = Number.isFinite(ms) ? ms : Date.now();
  return new Date(base + RULE7_DETAIL_WINDOW_HOURS * 3_600_000).toISOString();
}

export function getRule7SlaStatus(
  incident: Pick<PrivacyIncidentRecord, 'status' | 'detailDeadlineAt'>,
  nowMs = Date.now()
): {
  remainingMs: number;
  remainingHours: number;
  overdue: boolean;
  resolved: boolean;
} {
  const resolved = incident.status === 'detail_report_approved' || incident.status === 'closed';
  const deadlineMs = Date.parse(incident.detailDeadlineAt);
  const remainingMs = Number.isFinite(deadlineMs) ? deadlineMs - nowMs : 0;
  return {
    remainingMs,
    remainingHours: Math.round((remainingMs / 3_600_000) * 10) / 10,
    overdue: !resolved && remainingMs < 0,
    resolved,
  };
}

/**
 * Generates human-approval-gated DPDP Rule 7 draft notices (zero raw victim PII, never auto-sent).
 */
export function generateRule7Drafts(
  incident: PrivacyIncidentRecord,
  stage: 'initial_without_delay' | 'detailed_72h'
): Rule7NoticeDraft {
  const drillBanner = incident.isDrill ? '[SYNTHETIC DRILL — NOT A REAL BREACH] ' : '';
  const cats =
    incident.affectedCategories.length > 0
      ? incident.affectedCategories.join(', ')
      : 'under assessment';
  const now = new Date().toISOString();

  if (stage === 'initial_without_delay') {
    return {
      audience: 'dpbi',
      stage,
      subject: `${drillBanner}Initial Personal Data Breach Intimation — ${incident.title}`,
      body: [
        `${drillBanner}DPDP Rules 2025 · Rule 7 Initial Intimation (Draft — Human Approval Required)`,
        `Incident ID: ${incident.id}`,
        `Workspace: ${incident.workspaceId}`,
        `Discovered At: ${incident.discoveredAt}`,
        `72-Hour Detailed Report Deadline: ${incident.detailDeadlineAt}`,
        `Severity: ${incident.severity.toUpperCase()}`,
        `Affected Data Categories (counts/types only): ${cats}`,
        `Estimated Affected Principals: ${incident.estimatedSubjects}`,
        `Summary: ${incident.summary}`,
        `Immediate Containment: ${incident.containmentActions || 'In progress'}`,
        '',
        'NOTE: Review with legal counsel before any external filing. This draft is never auto-sent.',
      ].join('\n'),
      generatedAt: now,
      humanApprovalRequired: true,
    };
  }

  return {
    audience: 'dpbi',
    stage,
    subject: `${drillBanner}72-Hour Detailed Breach Report — ${incident.title}`,
    body: [
      `${drillBanner}DPDP Rules 2025 · Rule 7 Detailed Report (Draft — Human Approval Required)`,
      `Incident ID: ${incident.id}`,
      `Discovered At: ${incident.discoveredAt}`,
      `Detailed Report Deadline: ${incident.detailDeadlineAt}`,
      `Severity: ${incident.severity.toUpperCase()}`,
      `Affected Categories: ${cats}`,
      `Estimated Affected Principals: ${incident.estimatedSubjects}`,
      `Root Cause: ${incident.rootCause || 'Pending investigation'}`,
      `Containment Actions: ${incident.containmentActions || 'Pending update'}`,
      `Remediation & Prevention: ${incident.remediationPlan || 'Pending update'}`,
      `Notice Proof Status: Human review and legal sign-off required prior to submission.`,
      '',
      'NOTE: Do not attach raw personal data or secrets. Verify facts with engineering and counsel.',
    ].join('\n'),
    generatedAt: now,
    humanApprovalRequired: true,
  };
}

export async function createPrivacyIncident(
  db: Firestore,
  input: {
    workspaceId: string;
    title: string;
    summary: string;
    severity: IncidentSeverity;
    isDrill?: boolean;
    affectedCategories?: string[];
    estimatedSubjects?: number;
    containmentActions?: string;
    discoveredAt?: string;
    createdBy: string;
  }
): Promise<PrivacyIncidentRecord> {
  const discoveredAt =
    input.discoveredAt && Number.isFinite(Date.parse(input.discoveredAt))
      ? new Date(Date.parse(input.discoveredAt)).toISOString()
      : new Date().toISOString();
  const id = `inc_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const record: PrivacyIncidentRecord = {
    id,
    workspaceId: input.workspaceId,
    title: scrub(input.title, 120),
    summary: scrub(input.summary, 600),
    severity: input.severity,
    status: 'detected',
    isDrill: Boolean(input.isDrill),
    affectedCategories: (input.affectedCategories ?? [])
      .map((c) => c.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40))
      .slice(0, 20),
    estimatedSubjects: Math.max(0, Math.floor(input.estimatedSubjects ?? 0)),
    containmentActions: scrub(input.containmentActions ?? '', 500),
    rootCause: '',
    remediationPlan: '',
    discoveredAt,
    detailDeadlineAt: computeRule7Deadline(discoveredAt),
    createdBy: input.createdBy,
    updatedAt: now,
  };
  await db.collection(SHIELD_GOVERNANCE_COLLECTIONS.incidents).doc(id).set(record);
  return record;
}

export async function listPrivacyIncidents(
  db: Firestore,
  workspaceId: string
): Promise<PrivacyIncidentRecord[]> {
  const snap = await db
    .collection(SHIELD_GOVERNANCE_COLLECTIONS.incidents)
    .where('workspaceId', '==', workspaceId)
    .limit(50)
    .get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PrivacyIncidentRecord, 'id'>) }))
    .sort((a, b) => b.discoveredAt.localeCompare(a.discoveredAt));
}

const VALID_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  detected: ['triaging', 'contained', 'initial_notice_drafted', 'detail_report_drafted', 'closed'],
  triaging: ['contained', 'initial_notice_drafted', 'detail_report_drafted', 'closed'],
  contained: ['initial_notice_drafted', 'detail_report_drafted', 'closed'],
  initial_notice_drafted: ['initial_notice_drafted', 'initial_notice_approved', 'contained'],
  initial_notice_approved: ['detail_report_drafted', 'closed'],
  detail_report_drafted: ['detail_report_drafted', 'detail_report_approved'],
  detail_report_approved: ['closed'],
  closed: [],
};

export async function updatePrivacyIncident(
  db: Firestore,
  input: {
    incidentId: string;
    workspaceId: string;
    actorUid: string;
    action:
      | 'update_fields'
      | 'draft_initial_notice'
      | 'approve_initial_notice'
      | 'draft_detail_report'
      | 'approve_detail_report'
      | 'close';
    containmentActions?: string;
    rootCause?: string;
    remediationPlan?: string;
  }
): Promise<PrivacyIncidentRecord> {
  const ref = db.collection(SHIELD_GOVERNANCE_COLLECTIONS.incidents).doc(input.incidentId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new ShieldGovernanceError('INCIDENT_NOT_FOUND', 'Incident not found.', 404);
  }
  const current = { id: snap.id, ...(snap.data() as Omit<PrivacyIncidentRecord, 'id'>) };
  if (current.workspaceId !== input.workspaceId) {
    throw new ShieldGovernanceError('FORBIDDEN', 'Incident belongs to another workspace.', 403);
  }
  if (current.status === 'closed') {
    throw new ShieldGovernanceError(
      'INCIDENT_CLOSED',
      'Closed incidents are immutable and cannot be modified or reopened.',
      409
    );
  }

  const now = new Date().toISOString();
  const next: PrivacyIncidentRecord = {
    ...current,
    ...(input.containmentActions !== undefined
      ? { containmentActions: scrub(input.containmentActions, 500) }
      : {}),
    ...(input.rootCause !== undefined ? { rootCause: scrub(input.rootCause, 500) } : {}),
    ...(input.remediationPlan !== undefined
      ? { remediationPlan: scrub(input.remediationPlan, 500) }
      : {}),
    updatedAt: now,
  };

  const assertTransition = (target: IncidentStatus) => {
    if (!VALID_TRANSITIONS[current.status].includes(target)) {
      throw new ShieldGovernanceError(
        'INVALID_TRANSITION',
        `Cannot move incident from ${current.status} to ${target}.`,
        409
      );
    }
  };

  if (input.action === 'draft_initial_notice') {
    assertTransition('initial_notice_drafted');
    next.initialNoticeDraft = generateRule7Drafts(next, 'initial_without_delay');
    next.status = 'initial_notice_drafted';
  } else if (input.action === 'approve_initial_notice') {
    if (!next.initialNoticeDraft) {
      throw new ShieldGovernanceError(
        'MISSING_DRAFT',
        'Generate the initial notice draft first.',
        400
      );
    }
    assertTransition('initial_notice_approved');
    next.initialNoticeDraft = {
      ...next.initialNoticeDraft,
      approvedBy: input.actorUid,
      approvedAt: now,
    };
    next.dpbiNoticeApprovedBy = input.actorUid;
    next.dpbiNoticeApprovedAt = now;
    next.status = 'initial_notice_approved';
  } else if (input.action === 'draft_detail_report') {
    assertTransition('detail_report_drafted');
    next.detailReportDraft = generateRule7Drafts(next, 'detailed_72h');
    next.status = 'detail_report_drafted';
  } else if (input.action === 'approve_detail_report') {
    if (!next.detailReportDraft) {
      throw new ShieldGovernanceError(
        'MISSING_DRAFT',
        'Generate the 72-hour detailed report draft first.',
        400
      );
    }
    assertTransition('detail_report_approved');
    next.detailReportDraft = {
      ...next.detailReportDraft,
      approvedBy: input.actorUid,
      approvedAt: now,
    };
    next.status = 'detail_report_approved';
  } else if (input.action === 'close') {
    assertTransition('closed');
    next.status = 'closed';
  } else if (current.status === 'detected') {
    next.status = 'triaging';
  }

  await ref.set(next);
  return next;
}
