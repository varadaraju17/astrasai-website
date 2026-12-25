export interface NumericColumnSummary {
  column: string;
  count: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
}

export interface CategoricalColumnSummary {
  column: string;
  distinctCount: number;
  topValues: Array<{ value: string; count: number }>;
}

export interface TableAnalyticsReport {
  delimiter: ',' | ';' | '\t';
  rowCount: number;
  headers: string[];
  numeric: NumericColumnSummary[];
  categorical: CategoricalColumnSummary[];
}

const ANALYTICAL_QUERY_RE =
  /\b(?:how\s+many|row\s+count|number\s+of\s+(?:rows|records|entries|items|orders|errors|failures)|count|breakdown|distribution|total\s+(?:sum|count|rows|records)|average|avg|min(?:imum)?|max(?:imum)?|status\s+counts?|unique|distinct)\b/i;

function splitDelimitedLine(line: string, delim: ',' | ';' | '\t'): string[] {
  const cells: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const next = line[i + 1];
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
    if (ch === '"') inQuotes = true;
    else if (ch === delim) {
      cells.push(field.trim());
      field = '';
    } else {
      field += ch;
    }
  }
  cells.push(field.trim());
  return cells;
}

function detectDelimiter(lines: string[]): ',' | ';' | '\t' | null {
  const candidates: Array<',' | ';' | '\t'> = [';', ',', '\t'];
  let best: ',' | ';' | '\t' | null = null;
  let bestCols = 0;

  for (const delim of candidates) {
    const headerCols = splitDelimitedLine(lines[0], delim).length;
    if (headerCols < 2) continue;
    const sample = lines.slice(1, Math.min(6, lines.length));
    const ok = sample.filter(
      (l) => splitDelimitedLine(l, delim).length >= Math.max(2, headerCols - 1)
    ).length;
    if (ok >= Math.min(sample.length, 2) || (lines.length === 2 && ok === 1)) {
      if (headerCols > bestCols) {
        bestCols = headerCols;
        best = delim;
      }
    }
  }
  return best;
}

function parseNumericCell(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Ignore dates/timestamps/IDs with hyphens or colons
  if (/^\d{4}[-/]\d{2}|:/.test(trimmed)) return null;
  const cleaned = trimmed.replace(/[₹$,€£%\s]/g, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Deterministic, mathematically exact CSV/TSV/semicolon-CSV analytics running
 * 100% client-side (zero LLM guessing on counts, sums, averages, or statuses).
 */
export function computeTableAnalytics(rawText: string): TableAnalyticsReport | null {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;

  const delimiter = detectDelimiter(lines);
  if (!delimiter) return null;

  const headers = splitDelimitedLine(lines[0], delimiter).map(
    (h, idx) => h.replace(/^"|"$/g, '').trim() || `Column ${idx + 1}`
  );
  const rows = lines.slice(1, 2001).map((line) => splitDelimitedLine(line, delimiter));
  const numeric: NumericColumnSummary[] = [];
  const categorical: CategoricalColumnSummary[] = [];

  for (let colIdx = 0; colIdx < Math.min(headers.length, 16); colIdx++) {
    const colName = headers[colIdx];
    const nums: number[] = [];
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
      const sum = nums.reduce((a, b) => a + b, 0);
      numeric.push({
        column: colName,
        count: nums.length,
        sum: Math.round(sum * 100) / 100,
        avg: Math.round((sum / nums.length) * 100) / 100,
        min: Math.min(...nums),
        max: Math.max(...nums),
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
 * compatible with RagAnswerContent (zero LLM hallucinations).
 */
export function formatTableStatsMarkdown(
  report: TableAnalyticsReport,
  docName: string,
  query: string
): string {
  const lines: string[] = [
    `**Exact Table Analytics (${docName})**`,
    `- **Rows**: ${report.rowCount.toLocaleString('en-IN')}`,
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
    lines.push(
      `- **${num.column}**: sum ${num.sum.toLocaleString('en-IN')} · avg ${num.avg.toLocaleString('en-IN')} · min ${num.min.toLocaleString('en-IN')} · max ${num.max.toLocaleString('en-IN')}`
    );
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
