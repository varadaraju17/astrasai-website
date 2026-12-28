import { describe, expect, it } from 'vitest';
import {
  computeAdaptiveTopK,
  detectInsufficientEvidence,
  runGoldenEvaluation,
  type GoldenEvalCase,
} from '@/lib/agent/rag/evalRunner';
import { retrieveChunksForQuery, type RagChunk } from '@/lib/agent/skills/ragEngine';
import {
  detectSupportedDocumentType,
  extractDeterministicFields,
  MAX_DOCUMENT_SIZE_BYTES,
  validateDocumentInput,
} from '@/lib/v4/docIntelligence';

describe('V4.1 Sprint 3 — Independent Holdout RAG Eval & Doc Intelligence', () => {
  const holdoutCorpus: RagChunk[] = [
    {
      id: 1,
      label: 'Vendor Billing',
      heading: 'Supplier Payment & Fee Schedule',
      text: 'Seller Acme Cloud Pvt Ltd charges a monthly platform fee of ₹14,500 due within 15 days of invoice issuance.',
    },
    {
      id: 2,
      label: 'SLA Policy v1',
      heading: 'Response Time Target',
      text: 'Legacy draft SLA (superseded): standard ticket response target was 24 hours on Starter plans.',
    },
    {
      id: 3,
      label: 'SLA Policy v2',
      heading: 'Updated SLA & Enterprise Tier',
      text: 'Current SLA policy: Starter plans receive 12-hour response targets while Enterprise plans receive a 15-minute response target and 99.95% uptime guarantee.',
    },
    {
      id: 4,
      label: 'Security Architecture',
      heading: 'Zero-Cost & Token Caps',
      text: 'Every staging environment disables paid LLM inference strictly on the server and enforces an 8,192 token ceiling per execution.',
    },
    {
      id: 5,
      label: 'Compliance EU',
      heading: 'Facture & Remboursement (FR/ES)',
      text: 'Facture client #FAC-2026-09: montant total 450 EUR, politique de remboursement sous 30 jours pour annulation.',
    },
    {
      id: 6,
      label: 'Regional Deployment',
      heading: 'Mumbai vs Singapore Failover',
      text: 'Primary compute runs in Mumbai (asia-south1) at 64 concurrency; disaster recovery failover targets Singapore (asia-southeast1) at 32 concurrency.',
    },
    {
      id: 7,
      label: 'Refund Policy',
      heading: 'Cancellation & Credit Rules',
      text: 'Customers cancelling annual subscriptions within 14 days qualify for a full credit reimbursement to the original payment method.',
    },
  ];

  it('passes an 8-case independent holdout RAG eval covering synonyms, paraphrasing, multi-doc, numerical, contradictory evidence, multilingual, and abstention', () => {
    const answerableHoldoutCases: GoldenEvalCase[] = [
      {
        id: 'holdout-1-synonym-vendor',
        question: 'Who is the vendor and what is the billing price?',
        expectedTerms: ['acme cloud', '14,500'],
      },
      {
        id: 'holdout-2-synonym-refund',
        question: 'How does cancellation reimbursement work?',
        expectedTerms: ['14 days', 'reimbursement'],
      },
      {
        id: 'holdout-3-paraphrase',
        question: 'Are paid AI model calls turned off in staging?',
        expectedTerms: ['disables paid llm inference', '8,192'],
      },
      {
        id: 'holdout-4-multi-doc',
        question: 'Compare Mumbai primary deployment concurrency versus Singapore failover',
        expectedTerms: ['asia-south1', 'asia-southeast1', '64', '32'],
      },
      {
        id: 'holdout-5-numerical',
        question: 'What uptime guarantee and minute target does Enterprise SLA provide?',
        expectedTerms: ['99.95%', '15-minute'],
      },
      {
        id: 'holdout-6-contradictory',
        question: 'Compare Starter ticket response hours between legacy and current SLA policies',
        expectedTerms: ['24 hours', '12-hour'],
      },
      {
        id: 'holdout-7-multilingual',
        question: 'Quel est le montant de la facture et remboursement?',
        expectedTerms: ['450 eur', '30 jours'],
      },
    ];

    const adaptiveK = computeAdaptiveTopK(
      'Compare Starter vs Enterprise SLA policies and regional failover differences across all docs',
      holdoutCorpus.length
    );
    expect(adaptiveK).toBeGreaterThanOrEqual(5);
    expect(adaptiveK).toBeLessThanOrEqual(8);

    const report = runGoldenEvaluation(holdoutCorpus, answerableHoldoutCases, adaptiveK);
    expect(report.scoredCases).toBe(7);
    expect(report.hitRatePercent).toBe(100);
    expect(report.avgRecallPercent).toBe(100);
    expect(report.mrr).toBeGreaterThanOrEqual(0.85);

    // Case 8: Missing-info abstention — must retrieve no chunks and flag insufficient evidence
    const abstentionQuestion =
      'What is the favorite pizza topping or espresso roast served at lunch?';
    const unanswerable = retrieveChunksForQuery(
      holdoutCorpus,
      abstentionQuestion,
      computeAdaptiveTopK(abstentionQuestion, holdoutCorpus.length)
    );
    expect(unanswerable.mode).toBe('none');
    expect(unanswerable.chunks).toHaveLength(0);
    const sufficiency = detectInsufficientEvidence(unanswerable.chunks);
    expect(sufficiency.sufficient).toBe(false);
    expect(sufficiency.reason).toBeTruthy();
  });

  it('computes adaptive topK strictly within [3, 8] and flags insufficient evidence below minScore', () => {
    expect(computeAdaptiveTopK('Due date?', 5)).toBe(3);
    expect(computeAdaptiveTopK('', 100)).toBe(3);

    const complexK = computeAdaptiveTopK(
      'Compare all pricing tiers versus competitor plans and summarize every regional SLA difference across documents?',
      60
    );
    expect(complexK).toBe(8);

    expect(detectInsufficientEvidence([]).sufficient).toBe(false);
    expect(detectInsufficientEvidence([{ score: 80, text: '   ' }]).sufficient).toBe(false);
    expect(detectInsufficientEvidence([{ score: 18, text: 'weak hit' }], 25)).toEqual({
      sufficient: false,
      reason: expect.stringContaining('18'),
    });
    expect(detectInsufficientEvidence([{ score: 42, text: 'strong hit' }], 25)).toEqual({
      sufficient: true,
    });
  });

  it('detects supported document types and rejects unsupported or spoofed formats', () => {
    expect(detectSupportedDocumentType('invoice.pdf', 'application/pdf')).toMatchObject({
      supported: true,
      format: 'pdf',
    });
    expect(
      detectSupportedDocumentType(
        'contract.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      )
    ).toMatchObject({
      supported: true,
      format: 'docx',
    });
    expect(detectSupportedDocumentType('ledger.csv', 'text/plain')).toMatchObject({
      supported: true,
      format: 'csv',
    });
    expect(detectSupportedDocumentType('blob', 'application/pdf')).toMatchObject({
      supported: true,
      format: 'pdf',
    });

    const exe = detectSupportedDocumentType('payload.exe', 'application/x-msdownload');
    expect(exe.supported).toBe(false);
    expect(exe.format).toBeNull();

    const spoofed = detectSupportedDocumentType('report.pdf', 'image/png');
    expect(spoofed.supported).toBe(false);
    expect(spoofed.reason).toContain('does not match');
  });

  it('validates document input with structured errors for empty, oversized >10MB, encrypted, and unsupported files', () => {
    const valid = validateDocumentInput({
      filename: 'invoice.txt',
      mimeType: 'text/plain',
      sizeBytes: 256,
      content: 'Invoice #INV-2026-01 Total ₹5,000',
      isEncrypted: false,
    });
    expect(valid.valid).toBe(true);
    expect(valid.errors).toHaveLength(0);

    const empty = validateDocumentInput({
      filename: 'notes.md',
      sizeBytes: 0,
      content: '   ',
    });
    expect(empty.valid).toBe(false);
    expect(empty.errors.map((e) => e.code)).toContain('EMPTY_DOCUMENT');

    const oversized = validateDocumentInput({
      filename: 'dump.csv',
      sizeBytes: MAX_DOCUMENT_SIZE_BYTES + 1,
      content: 'a,b\n1,2',
    });
    expect(oversized.valid).toBe(false);
    expect(oversized.errors.map((e) => e.code)).toContain('FILE_TOO_LARGE');

    const exactBoundary = validateDocumentInput({
      filename: 'boundary.txt',
      sizeBytes: MAX_DOCUMENT_SIZE_BYTES,
      content: 'ok',
    });
    expect(exactBoundary.valid).toBe(true);

    const encryptedFlag = validateDocumentInput({
      filename: 'secret.pdf',
      sizeBytes: 1024,
      isEncrypted: true,
    });
    expect(encryptedFlag.valid).toBe(false);
    expect(encryptedFlag.errors.map((e) => e.code)).toContain('ENCRYPTED_DOCUMENT');

    const encryptedPdfHeader = validateDocumentInput({
      filename: 'locked.pdf',
      sizeBytes: 120,
      content: '%PDF-1.7\n1 0 obj << /Filter /Standard /Encrypt 2 0 R >> endobj',
    });
    expect(encryptedPdfHeader.valid).toBe(false);
    expect(encryptedPdfHeader.errors.map((e) => e.code)).toContain('ENCRYPTED_DOCUMENT');

    const unsupported = validateDocumentInput({
      filename: 'archive.zip',
      mimeType: 'application/zip',
      sizeBytes: 512,
    });
    expect(unsupported.valid).toBe(false);
    expect(unsupported.errors.map((e) => e.code)).toContain('UNSUPPORTED_FORMAT');
  });

  it('extracts deterministic invoice, contact, date, and currency fields with zero fabricated values', () => {
    const sampleInvoice = [
      'INVOICE #INV-2026-0412',
      'Issued Date: 2026-12-28',
      'Due Date: 12 Jan 2027',
      'Contact Email: billing@astras-demo.in',
      'Phone: +91 98201 44550',
      'Subtotal: ₹12,000.00',
      'Grand Total: ₹14,160.00',
    ].join('\n');

    const extracted = extractDeterministicFields(sampleInvoice);
    expect(extracted.invoiceIds).toEqual(['INV-2026-0412']);
    expect(extracted.primaryInvoiceId).toBe('INV-2026-0412');
    expect(extracted.emails).toEqual(['billing@astras-demo.in']);
    expect(extracted.primaryEmail).toBe('billing@astras-demo.in');
    expect(extracted.phones).toEqual(['+91 98201 44550']);
    expect(extracted.dates).toEqual(['2026-12-28', '12 Jan 2027']);
    expect(extracted.currencyAmounts).toHaveLength(2);
    expect(extracted.primaryAmount).toEqual({
      raw: '₹14,160.00',
      currency: 'INR',
      amount: 14160,
    });
    expect(extracted.confidence).toBe(100);

    // Zero-fabrication check: text without invoice/date/currency/contact must return null/empty & 0 confidence
    const plain = extractDeterministicFields(
      'This paragraph describes general onboarding steps without numbers or contacts.'
    );
    expect(plain.invoiceIds).toEqual([]);
    expect(plain.emails).toEqual([]);
    expect(plain.phones).toEqual([]);
    expect(plain.dates).toEqual([]);
    expect(plain.currencyAmounts).toEqual([]);
    expect(plain.primaryInvoiceId).toBeNull();
    expect(plain.primaryEmail).toBeNull();
    expect(plain.primaryPhone).toBeNull();
    expect(plain.primaryDate).toBeNull();
    expect(plain.primaryAmount).toBeNull();
    expect(plain.confidence).toBe(0);
    expect(plain.extractedCount).toBe(0);
  });
});
