export interface CurrencyColumnSum {
  currency: string;
  count: number;
  sum: number;
}

export interface NumericColumnSummary {
  column: string;
  count: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
  mixedCurrencies?: boolean;
  byCurrency?: CurrencyColumnSum[];
}

export interface CategoricalColumnSummary {
  column: string;
  distinctCount: number;
  topValues: Array<{ value: string; count: number }>;
}

export interface TableAnalyticsReport {
  delimiter: ',' | ';' | '\t';
  rowCount: number;
  truncated?: boolean;
  headers: string[];
  numeric: NumericColumnSummary[];
  categorical: CategoricalColumnSummary[];
}

const MAX_TABLE_ROWS = 2000;

const ANALYTICAL_QUERY_RE =
  /\b(?:how\s+many|row\s+count|number\s+of\s+(?:rows|records|entries|items|orders|errors|failures)|count|breakdown|distribution|total\s+(?:sum|count|rows|records)|average|avg|min(?:imum)?|max(?:imum)?|status\s+counts?|unique|distinct)\b/i;

function splitDelimitedRows(rawText: string, delim: ',' | ';' | '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < rawText.length; i++) {
    const ch = rawText[i];
    const next = rawText[i + 1];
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
    } else if (ch === delim) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function detectDelimiter(rawText: string): ',' | ';' | '\t' | null {
  const candidates: Array<',' | ';' | '\t'> = [';', ',', '\t'];
  let best: ',' | ';' | '\t' | null = null;
  let bestCols = 0;

  for (const delim of candidates) {
    const sampleRows = splitDelimitedRows(rawText.slice(0, 12_000), delim);
    if (sampleRows.length < 2) continue;
    const headerCols = sampleRows[0].length;
    if (headerCols < 2) continue;
    const dataSample = sampleRows.slice(1, Math.min(6, sampleRows.length));
    const ok = dataSample.filter((r) => r.length >= Math.max(2, headerCols - 1)).length;
    if (ok >= Math.min(dataSample.length, 2) || (sampleRows.length === 2 && ok === 1)) {
      if (headerCols > bestCols) {
        bestCols = headerCols;
        best = delim;
      }
    }
  }
  return best;
}

function detectCellCurrency(raw: string): string {
  if (raw.includes('₹') || /\binr\b|\brs\.?\b/i.test(raw)) return 'INR';
  if (raw.includes('€') || /\beur\b/i.test(raw)) return 'EUR';
  if (raw.includes('£') || /\bgbp\b/i.test(raw)) return 'GBP';
  if (raw.includes('$') || /\busd\b/i.test(raw)) return 'USD';
  return '';
}

function parseNumericCell(raw: string): { value: number; currency: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Ignore dates/timestamps/IDs with hyphens or colons
  if (/^\d{4}[-/]\d{2}|:/.test(trimmed)) return null;
  const currency = detectCellCurrency(trimmed);
  const cleaned = trimmed
    .replace(/\b(?:INR|Rs\.?|USD|EUR|GBP)\b/gi, '')
    .replace(/[₹$,€£%\s]/g, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? { value: n, currency } : null;
}

/**
 * Deterministic, mathematically exact CSV/TSV/semicolon-CSV analytics running
 * 100% client-side (handles quoted multiline cells and groups mixed currencies).
 */
export function computeTableAnalytics(rawText: string): TableAnalyticsReport | null {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return null;

  const delimiter = detectDelimiter(normalized);
  if (!delimiter) return null;

  const allRows = splitDelimitedRows(normalized, delimiter);
  if (allRows.length < 2) return null;

  const headers = allRows[0].map((h, idx) => h.replace(/^"|"$/g, '').trim() || `Column ${idx + 1}`);
  const dataRows = allRows.slice(1);
  const truncated = dataRows.length > MAX_TABLE_ROWS;
  const rows = dataRows.slice(0, MAX_TABLE_ROWS);
  const numeric: NumericColumnSummary[] = [];
  const categorical: CategoricalColumnSummary[] = [];

  for (let colIdx = 0; colIdx < Math.min(headers.length, 16); colIdx++) {
    const colName = headers[colIdx];
    const nums: Array<{ value: number; currency: string }> = [];
    const counts = new Map<string, number>();
    let nonEmpty = 0;

    for (const row of rows) {
      const val = (row[colIdx] ?? '').trim();
      if (!val) continue;
      nonEmpty += 1;
      const parsed = parseNumericCell(val);
      if (parsed !== null) nums.push(parsed);
      const norm = val.length > 48 ? `${val.slice(0, 48)}…` : val;
      counts.set(norm, (counts.get(norm) ?? 0) + 1);
    }

    if (nonEmpty === 0) continue;

    if (nums.length >= Math.max(1, Math.floor(nonEmpty * 0.75))) {
      const byCurMap = new Map<string, { sum: number; count: number }>();
      for (const n of nums) {
        const key = n.currency || 'PLAIN';
        const cur = byCurMap.get(key) ?? { sum: 0, count: 0 };
        cur.sum += n.value;
        cur.count += 1;
        byCurMap.set(key, cur);
      }
      const explicitCurrencies = Array.from(byCurMap.keys()).filter((k) => k !== 'PLAIN');
      const mixedCurrencies = explicitCurrencies.length > 1;
      const byCurrency: CurrencyColumnSum[] | undefined =
        explicitCurrencies.length > 0
          ? Array.from(byCurMap.entries()).map(([currency, agg]) => ({
              currency,
              count: agg.count,
              sum: Math.round(agg.sum * 100) / 100,
            }))
          : undefined;

      const values = nums.map((n) => n.value);
      const sum = values.reduce((a, b) => a + b, 0);
      numeric.push({
        column: colName,
        count: values.length,
        sum: mixedCurrencies ? 0 : Math.round(sum * 100) / 100,
        avg: mixedCurrencies ? 0 : Math.round((sum / values.length) * 100) / 100,
        min: Math.min(...values),
        max: Math.max(...values),
        mixedCurrencies: mixedCurrencies || undefined,
        byCurrency,
      });
    } else if (counts.size >= 1 && counts.size <= 25) {
      const topValues = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([value, count]) => ({ value, count }));
      categorical.push({ column: colName, distinctCount: counts.size, topValues });
    }
  }

  return {
    delimiter,
    rowCount: rows.length,
    truncated: truncated || undefined,
    headers,
    numeric: numeric.slice(0, 6),
    categorical: categorical.slice(0, 6),
  };
}

export function isAnalyticalQuestion(query: string): boolean {
  return ANALYTICAL_QUERY_RE.test(query);
}

/**
 * Formats exact deterministic table stats into clean structured markdown
 * compatible with RagAnswerContent.
 */
export function formatTableStatsMarkdown(
  report: TableAnalyticsReport,
  docName: string,
  query: string
): string {
  const lines: string[] = [
    `**Exact Table Analytics (${docName})**`,
    `- **Rows**: ${report.rowCount.toLocaleString('en-IN')}${report.truncated ? ` (truncated at ${MAX_TABLE_ROWS.toLocaleString('en-IN')} rows)` : ''}`,
    `- **Columns (${report.headers.length})**: ${report.headers.slice(0, 10).join(', ')}`,
  ];

  const qLower = query.toLowerCase();
  const focusStatuses = report.categorical.filter(
    (c) =>
      qLower.includes(c.column.toLowerCase()) ||
      /status|code|result|error|sync|state|type|category/i.test(c.column)
  );
  const catsToShow = focusStatuses.length > 0 ? focusStatuses : report.categorical.slice(0, 3);

  for (const num of report.numeric.slice(0, 4)) {
    if (num.mixedCurrencies && num.byCurrency) {
      const grouped = num.byCurrency
        .map((c) => `${c.currency} ${c.sum.toLocaleString('en-IN')} (${c.count})`)
        .join(' · ');
      lines.push(`- **${num.column}** (mixed currencies, grouped): ${grouped}`);
    } else {
      lines.push(
        `- **${num.column}**: sum ${num.sum.toLocaleString('en-IN')} · avg ${num.avg.toLocaleString('en-IN')} · min ${num.min.toLocaleString('en-IN')} · max ${num.max.toLocaleString('en-IN')}`
      );
    }
  }

  if (catsToShow.length > 0) {
    lines.push('');
    lines.push('**Value Breakdown**');
    for (const cat of catsToShow.slice(0, 4)) {
      const summary = cat.topValues.map((tv) => `${tv.value} (${tv.count})`).join(', ');
      lines.push(`- **${cat.column}**: ${summary}`);
    }
  }

  return lines.join('\n');
}
