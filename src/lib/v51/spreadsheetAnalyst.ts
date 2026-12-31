export interface ColumnSummary {
  name: string;
  type: 'number' | 'text' | 'empty';
  nonEmptyCount: number;
  numeric?: {
    sum: number;
    avg: number;
    min: number;
    max: number;
  };
  topValues: Array<{ value: string; count: number }>;
}

export interface SpreadsheetAnalysis {
  rowCount: number;
  columnCount: number;
  headers: string[];
  columns: ColumnSummary[];
  duplicateRowIndices: number[];
  overdueRowIndices: number[];
  markdownSummary: string;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvText(csv: string): { headers: string[]; rows: string[][] } {
  const lines = csv
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = splitCsvLine(lines[0]);
  const rows = lines.slice(1).map((line) => splitCsvLine(line));
  return { headers, rows };
}

function toNumber(raw: string): number | null {
  const cleaned = raw.replace(/[,₹$€£\s]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function analyzeSpreadsheet(
  csv: string,
  referenceDate: Date = new Date()
): SpreadsheetAnalysis {
  const { headers, rows } = parseCsvText(csv);
  if (headers.length === 0) {
    return {
      rowCount: 0,
      columnCount: 0,
      headers: [],
      columns: [],
      duplicateRowIndices: [],
      overdueRowIndices: [],
      markdownSummary: '_No CSV rows provided._',
    };
  }

  const seenRows = new Set<string>();
  const duplicateRowIndices: number[] = [];
  const overdueRowIndices: number[] = [];

  const statusIdx = headers.findIndex((h) => /status|state/i.test(h));
  const dueIdx = headers.findIndex((h) => /due|deadline|date/i.test(h));
  const refTime = referenceDate.getTime();

  rows.forEach((row, idx) => {
    const fingerprint = row.map((cell) => cell.toLowerCase().trim()).join('|');
    if (seenRows.has(fingerprint)) duplicateRowIndices.push(idx + 1);
    else seenRows.add(fingerprint);

    if (dueIdx >= 0 && row[dueIdx]) {
      const parsedDate = Date.parse(row[dueIdx]);
      const statusText = statusIdx >= 0 ? (row[statusIdx] ?? '').toLowerCase() : '';
      const isClosed = /paid|done|closed|complete|resolved/.test(statusText);
      if (Number.isFinite(parsedDate) && parsedDate < refTime && !isClosed) {
        overdueRowIndices.push(idx + 1);
      }
    }
  });

  const columns: ColumnSummary[] = headers.map((name, colIdx) => {
    const values = rows.map((r) => (r[colIdx] ?? '').trim()).filter((v) => v.length > 0);
    if (values.length === 0) {
      return { name, type: 'empty', nonEmptyCount: 0, topValues: [] };
    }

    const nums = values.map(toNumber).filter((n): n is number => n !== null);
    const freq = new Map<string, number>();
    for (const v of values) freq.set(v, (freq.get(v) ?? 0) + 1);
    const topValues = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([value, count]) => ({ value, count }));

    if (nums.length >= Math.ceil(values.length * 0.7)) {
      const sum = nums.reduce((a, b) => a + b, 0);
      return {
        name,
        type: 'number',
        nonEmptyCount: values.length,
        numeric: {
          sum: Math.round(sum * 100) / 100,
          avg: Math.round((sum / nums.length) * 100) / 100,
          min: Math.min(...nums),
          max: Math.max(...nums),
        },
        topValues,
      };
    }

    return { name, type: 'text', nonEmptyCount: values.length, topValues };
  });

  const lines = [
    '# Spreadsheet Analysis Summary',
    '',
    `- **Rows:** ${rows.length}`,
    `- **Columns:** ${headers.length}`,
    `- **Duplicate rows:** ${duplicateRowIndices.length}`,
    `- **Potentially overdue rows:** ${overdueRowIndices.length}`,
    '',
    '## Column Statistics',
  ];

  for (const col of columns) {
    if (col.numeric) {
      lines.push(
        `- **${col.name}** (numeric): sum=${col.numeric.sum}, avg=${col.numeric.avg}, min=${col.numeric.min}, max=${col.numeric.max}`
      );
    } else {
      lines.push(`- **${col.name}** (${col.type}): ${col.nonEmptyCount} values`);
    }
  }

  return {
    rowCount: rows.length,
    columnCount: headers.length,
    headers,
    columns,
    duplicateRowIndices,
    overdueRowIndices,
    markdownSummary: lines.join('\n'),
  };
}
