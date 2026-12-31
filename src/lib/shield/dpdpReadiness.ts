export const DPDP_PHASE3_DEADLINE_ISO = '2027-05-13T00:00:00.000Z';

export type DpdpRuleCategory =
  | 'Rule 3 · Notice'
  | 'Rule 6 · Safeguards'
  | 'Rule 7 · Breach (72h)'
  | 'Rule 8 · Retention'
  | 'Rule 14 · Rights'
  | 'Governance';

export interface DpdpQuestion {
  id: string;
  rule: DpdpRuleCategory;
  question: string;
  detail: string;
  weight: number;
  critical: boolean;
  remediationHref: string;
  remediationLabel: string;
}

export const DPDP_READINESS_QUESTIONS: readonly DpdpQuestion[] = [
  {
    id: 'notice_versioned',
    rule: 'Rule 3 · Notice',
    question: 'Do you serve clear, versioned privacy notices detailing exact data purposes?',
    detail:
      'Notices must explain what personal data is collected, why, and how to withdraw consent.',
    weight: 15,
    critical: true,
    remediationHref: '/workspace/shield/governance',
    remediationLabel: 'Configure Consent & Notices',
  },
  {
    id: 'notice_languages',
    rule: 'Rule 3 · Notice',
    question:
      'Are privacy notices accessible in English and relevant Indian languages for your users?',
    detail: 'Supports informed consent across your Indian customer base.',
    weight: 10,
    critical: false,
    remediationHref: '/workspace/shield/governance',
    remediationLabel: 'Review Notice Metadata',
  },
  {
    id: 'ai_egress_redaction',
    rule: 'Rule 6 · Safeguards',
    question:
      'Do you redact Aadhaar, PAN, GSTIN, UPI, phones, and secrets before calling external AI APIs?',
    detail: 'Prevents inadvertent cross-border exposure inside third-party LLM prompts and logs.',
    weight: 20,
    critical: true,
    remediationHref: '/tools/pii-detector',
    remediationLabel: 'Test Local PII Redactor',
  },
  {
    id: 'employee_paste_guard',
    rule: 'Rule 6 · Safeguards',
    question: 'Are employees prevented from pasting raw customer PII into public AI chat tools?',
    detail: 'Browser-local paste guards stop accidental leaks without storing clipboard content.',
    weight: 10,
    critical: false,
    remediationHref: '/tools/pii-detector',
    remediationLabel: 'Use Shield Local Mode',
  },
  {
    id: 'breach_72h_workflow',
    rule: 'Rule 7 · Breach (72h)',
    question: 'Can your team draft and approve DPBI breach reports within 72 hours of discovery?',
    detail: 'Rule 7 requires immediate intimation plus a detailed report within 72 hours.',
    weight: 15,
    critical: true,
    remediationHref: '/workspace/shield/governance',
    remediationLabel: 'Run Rule 7 Tabletop Drill',
  },
  {
    id: 'retention_and_holds',
    rule: 'Rule 8 · Retention',
    question:
      'Do you enforce purpose-based retention schedules with explicit legal-hold exceptions?',
    detail:
      'Avoids both indefinite storage and accidental destruction of legally required records.',
    weight: 15,
    critical: false,
    remediationHref: '/workspace/shield/governance',
    remediationLabel: 'Review Retention Policy',
  },
  {
    id: 'rights_erasure_receipts',
    rule: 'Rule 14 · Rights',
    question: 'Do you support access, correction, withdrawal, and verifiable erasure receipts?',
    detail: 'Track per-target erasure completion across DB, knowledge bases, and caches.',
    weight: 15,
    critical: true,
    remediationHref: '/workspace/shield/governance',
    remediationLabel: 'Open Rights Queue',
  },
];

export type ReadinessBand = 'strong' | 'moderate' | 'at_risk';

export interface DpdpReadinessReport {
  score: number;
  band: ReadinessBand;
  daysUntilPhase3: number;
  answeredYes: number;
  totalQuestions: number;
  criticalGaps: DpdpQuestion[];
  allGaps: DpdpQuestion[];
  disclaimer: string;
}

export function daysUntilDpdpPhase3(nowMs = Date.now()): number {
  const diff = Date.parse(DPDP_PHASE3_DEADLINE_ISO) - nowMs;
  return Math.max(0, Math.ceil(diff / 86_400_000));
}

export function computeDpdpReadiness(
  answers: Readonly<Record<string, boolean>>,
  nowMs = Date.now()
): DpdpReadinessReport {
  const totalWeight = DPDP_READINESS_QUESTIONS.reduce((s, q) => s + q.weight, 0);
  let earned = 0;
  let answeredYes = 0;
  const allGaps: DpdpQuestion[] = [];
  const criticalGaps: DpdpQuestion[] = [];

  for (const q of DPDP_READINESS_QUESTIONS) {
    if (answers[q.id] === true) {
      earned += q.weight;
      answeredYes += 1;
    } else {
      allGaps.push(q);
      if (q.critical) criticalGaps.push(q);
    }
  }

  const score = totalWeight > 0 ? Math.round((earned / totalWeight) * 100) : 0;
  const band: ReadinessBand =
    score >= 80 && criticalGaps.length === 0 ? 'strong' : score >= 50 ? 'moderate' : 'at_risk';

  return {
    score,
    band,
    daysUntilPhase3: daysUntilDpdpPhase3(nowMs),
    answeredYes,
    totalQuestions: DPDP_READINESS_QUESTIONS.length,
    criticalGaps,
    allGaps,
    disclaimer:
      'Self-assessment engineering checklist only — not legal advice, statutory certification, or DPBI Consent Manager registration.',
  };
}

export function exportReadinessMarkdown(report: DpdpReadinessReport): string {
  const lines = [
    '# DPDP Rules 2025 — Engineering Readiness Self-Check',
    '',
    `- **Score:** ${report.score}% (${report.band.replace('_', ' ').toUpperCase()})`,
    `- **Checks Passed:** ${report.answeredYes} / ${report.totalQuestions}`,
    `- **Critical Gaps:** ${report.criticalGaps.length}`,
    `- **Days Until Phase 3 (May 13, 2027):** ${report.daysUntilPhase3}`,
    '',
    `> ${report.disclaimer}`,
    '',
    '## Prioritized Gaps',
  ];
  if (report.allGaps.length === 0) {
    lines.push(
      '- All engineering self-check items marked complete. Proceed to legal counsel review.'
    );
  } else {
    for (const gap of report.allGaps) {
      lines.push(
        `- [${gap.critical ? 'CRITICAL' : 'RECOMMENDED'}] **${gap.rule}** — ${gap.question}`
      );
    }
  }
  return lines.join('\n');
}
