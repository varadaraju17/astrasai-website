import type { InvoiceAuditFinding, InvoiceAuditResult, InvoiceLineItem } from '@/lib/agent/types';

/**
 * Pure RFC-4180 CSV parser running 100% client-side (zero server uploads, zero tokens).
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      current.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      current.push(field.trim());
      if (current.some((c) => c.length > 0)) rows.push(current);
      current = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      current.push(field.trim());
      if (current.some((c) => c.length > 0)) rows.push(current);
      current = [];
      field = '';
    } else {
      field += ch;
    }
  }

  current.push(field.trim());
  if (current.some((c) => c.length > 0)) rows.push(current);
  return rows;
}

function parseAmount(raw: string): number {
  const cleaned = raw.replace(/[₹$,€£\s,]/g, '').replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function detectCurrency(raw: string, fallbackCurrency: string): string {
  if (raw.includes('₹') || /\binr\b/i.test(raw)) return 'INR';
  if (raw.includes('€') || /\beur\b/i.test(raw)) return 'EUR';
  if (raw.includes('£') || /\bgbp\b/i.test(raw)) return 'GBP';
  if (raw.includes('$') || /\busd\b/i.test(raw)) return 'USD';
  return fallbackCurrency;
}

function findColumn(headers: string[], patterns: RegExp[]): number {
  return headers.findIndex((h) => patterns.some((re) => re.test(h)));
}

export function extractLineItemsFromCsv(
  csvText: string,
  defaultCurrency: 'INR' | 'USD' = 'INR'
): {
  items: InvoiceLineItem[];
  error?: string;
} {
  const rows = parseCsvRows(csvText).slice(0, 501);
  if (rows.length < 2) {
    return { items: [], error: 'CSV must include a header row and at least one expense row.' };
  }

  const headers = rows[0].map((h) => h.toLowerCase());
  const dateIdx = findColumn(headers, [/date/, /day/, /time/]);
  const vendorIdx = findColumn(headers, [/vendor/, /merchant/, /supplier/, /name/, /payee/]);
  const descIdx = findColumn(headers, [/desc/, /item/, /memo/, /note/, /category/]);
  const amountIdx = findColumn(headers, [/amount/, /total/, /cost/, /price/, /value/, /inr|usd/]);
  const currIdx = findColumn(headers, [/curr/, /ccy/]);
  const invIdx = findColumn(headers, [/invoice/, /inv/, /ref/, /receipt/]);

  if (amountIdx === -1) {
    return {
      items: [],
      error: 'Could not find an amount column (expected header like Amount, Total, Cost, or Price).',
    };
  }

  const items: InvoiceLineItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rawAmt = r[amountIdx] ?? '';
    const amount = parseAmount(rawAmt);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    items.push({
      date: dateIdx >= 0 ? r[dateIdx] ?? '' : '',
      vendor: vendorIdx >= 0 ? (r[vendorIdx] ?? '').trim() : (r[descIdx] ?? 'Unknown').trim(),
      description: descIdx >= 0 ? (r[descIdx] ?? '').trim() : '',
      amount,
      currency:
        currIdx >= 0 && r[currIdx]?.trim()
          ? r[currIdx].trim().toUpperCase().slice(0, 3)
          : detectCurrency(rawAmt, defaultCurrency),
      invoiceNo: invIdx >= 0 ? (r[invIdx] ?? '').trim() : undefined,
    });
  }

  if (items.length === 0) {
    return { items: [], error: 'No valid positive numeric expense rows were found.' };
  }
  return { items };
}

function daysBetween(a: string, b: string): number {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return 0;
  return Math.abs(ta - tb) / 86_400_000;
}

/**
 * 100% deterministic local invoice & spend auditor (0 LLM tokens, 0 bytes leave browser).
 */
export function auditInvoiceLineItems(items: InvoiceLineItem[]): InvoiceAuditResult {
  const currency = items[0]?.currency || 'USD';
  const totalAmount = items.reduce((sum, item) => sum + item.amount, 0);
  const findings: InvoiceAuditFinding[] = [];
  const vendorMap = new Map<string, InvoiceLineItem[]>();

  items.forEach((item, idx) => {
    const normVendor = item.vendor.toLowerCase().replace(/\s+/g, ' ').trim() || 'unknown';
    const list = vendorMap.get(normVendor) ?? [];
    list.push(item);
    vendorMap.set(normVendor, list);

    // 1. Missing invoice/reference metadata
    if (!item.vendor.trim()) {
      findings.push({
        kind: 'missing_field',
        severity: 'low',
        vendor: 'Unknown',
        amount: item.amount,
        currency: item.currency,
        reason: `Row ${idx + 1} is missing a vendor name.`,
        rowIndex: idx + 1,
      });
    }
  });

  // 2. Duplicate detection (same vendor + exact amount within 7 days OR duplicate invoiceNo)
  let duplicateCount = 0;
  const seenInv = new Set<string>();
  const flaggedDuplicateRows = new Set<number>();
  for (let i = 0; i < items.length; i++) {
    if (flaggedDuplicateRows.has(i)) continue;
    const a = items[i];
    if (a.invoiceNo) {
      const invKey = `${a.vendor.toLowerCase()}:${a.invoiceNo.toLowerCase()}`;
      if (seenInv.has(invKey)) {
        duplicateCount += 1;
        flaggedDuplicateRows.add(i);
        findings.push({
          kind: 'duplicate',
          severity: 'high',
          vendor: a.vendor || 'Unknown',
          amount: a.amount,
          currency: a.currency,
          reason: `Duplicate invoice number "${a.invoiceNo}" for ${a.vendor}.`,
          rowIndex: i + 1,
        });
        continue;
      }
      seenInv.add(invKey);
    }

    for (let j = i + 1; j < items.length; j++) {
      if (flaggedDuplicateRows.has(j)) continue;
      const b = items[j];
      const sameVendor = a.vendor.toLowerCase() === b.vendor.toLowerCase();
      const sameAmount = Math.abs(a.amount - b.amount) < 0.01;
      const differentInv = Boolean(a.invoiceNo && b.invoiceNo && a.invoiceNo !== b.invoiceNo);
      if (sameVendor && sameAmount && !differentInv && daysBetween(a.date, b.date) <= 7) {
        duplicateCount += 1;
        flaggedDuplicateRows.add(j);
        findings.push({
          kind: 'duplicate',
          severity: 'high',
          vendor: b.vendor || 'Unknown',
          amount: b.amount,
          currency: b.currency,
          reason: `Possible duplicate charge matching row ${i + 1} (${a.date || 'same period'}).`,
          rowIndex: j + 1,
        });
      }
    }
  }

  // 3. Price spikes (>= 15% above vendor average when vendor appears >= 2 times)
  let spikeCount = 0;
  const recurringVendors: Array<{ vendor: string; count: number; estimatedAnnual: number }> = [];
  vendorMap.forEach((list) => {
    const avg = list.reduce((s, x) => s + x.amount, 0) / list.length;
    if (list.length >= 2) {
      recurringVendors.push({
        vendor: list[0].vendor || 'Unknown',
        count: list.length,
        estimatedAnnual: Math.round(avg * 12 * 100) / 100,
      });
      list.forEach((item) => {
        if (item.amount >= avg * 1.15) {
          spikeCount += 1;
          findings.push({
            kind: 'price_spike',
            severity: item.amount >= avg * 1.35 ? 'high' : 'medium',
            vendor: item.vendor || 'Unknown',
            amount: item.amount,
            currency: item.currency,
            reason: `Charge is ${Math.round(((item.amount - avg) / avg) * 100)}% above vendor average (${avg.toFixed(2)}).`,
            rowIndex: items.indexOf(item) + 1,
          });
        }
      });
    }
  });

  recurringVendors.sort((a, b) => b.estimatedAnnual - a.estimatedAnnual);

  const flaggedAmount = findings
    .filter((f) => f.kind === 'duplicate' || f.kind === 'price_spike')
    .reduce((sum, f) => sum + f.amount, 0);

  const summaryBullets = findings
    .slice(0, 6)
    .map((f) => `- Row ${f.rowIndex} (${f.vendor}, ${f.currency} ${f.amount.toFixed(2)}): ${f.reason}`)
    .join('\n');

  const claimEmailDraft =
    findings.length === 0
      ? 'No duplicate charges or price spikes were flagged in the uploaded rows.'
      : `Subject: Billing Review Request — Flagged Charges\n\nHello Billing Team,\n\nDuring our routine expense review, we noticed the following items that need clarification or a credit/refund check:\n\n${summaryBullets}\n\nPlease verify these charges and share updated invoices or refund confirmation at your earliest convenience.\n\nThank you.`;

  return {
    rowCount: items.length,
    currency,
    totalAmount: Math.round(totalAmount * 100) / 100,
    flaggedAmount: Math.round(flaggedAmount * 100) / 100,
    duplicateCount,
    spikeCount,
    recurringVendors: recurringVendors.slice(0, 8),
    findings,
    claimEmailDraft,
  };
}
