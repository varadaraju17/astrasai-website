import type { DocDocument, DocSection } from '@/lib/agent/types';
import { parseCsvRows } from '@/lib/agent/skills/invoiceAudit';

function parseDelimitedText(text: string, delim: '\t' | ','): string[][] {
  if (delim === ',') return parseCsvRows(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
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
    } else if (ch === '\t') {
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

/**
 * Local client-safe parser turning CSV, TSV, or structured plain text/Markdown
 * into a canonical DocDocument ready for instant CSV/MD or PDF/XLSX/DOCX export.
 */
export function parseTextToDocument(
  raw: string,
  fallbackTitle = 'Astras AI Document'
): DocDocument {
  const text = raw.trim().slice(0, 25_000);
  const title = fallbackTitle.trim().slice(0, 120) || 'Astras AI Document';

  if (!text) {
    return {
      title,
      sections: [{ heading: 'Summary', paragraphs: ['No content provided.'], bullets: [] }],
    };
  }

  // Detect CSV / TSV table first (quote-aware!)
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length >= 2) {
    const commaHits = lines[0].split(',').length;
    const tabHits = lines[0].split('\t').length;
    if (tabHits >= 2 || commaHits >= 2) {
      const delim: '\t' | ',' = tabHits > commaHits ? '\t' : ',';
      const rows = parseDelimitedText(text, delim).slice(0, 250);
      if (rows.length >= 2 && rows[0].length >= 2) {
        return {
          title,
          subtitle: `${rows.length - 1} data rows parsed locally`,
          sections: [
            {
              heading: 'Data Table',
              paragraphs: [],
              bullets: [],
              table: {
                headers: rows[0].slice(0, 15).map((h, i) => h || `Column ${i + 1}`),
                rows: rows.slice(1).map((r) => r.slice(0, 15)),
              },
            },
          ],
        };
      }
    }
  }

  // Markdown / structured text headings & bullets parser
  const sections: DocSection[] = [];
  let current: DocSection = { heading: 'Overview', paragraphs: [], bullets: [] };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^#{1,3}\s+/.test(line)) {
      if (current.paragraphs.length > 0 || current.bullets.length > 0 || current.table) {
        sections.push(current);
      }
      current = {
        heading: line.replace(/^#{1,3}\s+/, '').slice(0, 120),
        paragraphs: [],
        bullets: [],
      };
      continue;
    }
    if (/^[-*•]\s+/.test(line)) {
      current.bullets.push(line.replace(/^[-*•]\s+/, '').slice(0, 400));
      continue;
    }
    current.paragraphs.push(line.slice(0, 1500));
  }
  if (current.paragraphs.length > 0 || current.bullets.length > 0 || current.table) {
    sections.push(current);
  }

  return {
    title,
    sections:
      sections.length > 0
        ? sections.slice(0, 30)
        : [{ heading: 'Overview', paragraphs: [text.slice(0, 1500)], bullets: [] }],
  };
}

function escapeCsvCell(value: string): string {
  const leading = value.replace(/^[ \t\r\n]+/, '');
  const safe =
    /^[=+\-@\t\r]/.test(value) || (leading.length > 0 && /^[=+\-@]/.test(leading))
      ? `'${value}`
      : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function escapeMarkdownCell(value: unknown): string {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '<br>')
    .trim();
}

export function documentToCsv(doc: DocDocument): string {
  const firstTable = doc.sections.find((s) => s.table)?.table;
  if (firstTable) {
    return [firstTable.headers, ...firstTable.rows]
      .map((row) => row.map((c) => escapeCsvCell(String(c ?? ''))).join(','))
      .join('\n');
  }
  const rows: string[][] = [['Section', 'Type', 'Content']];
  for (const sec of doc.sections) {
    for (const p of sec.paragraphs) rows.push([sec.heading, 'Paragraph', p]);
    for (const b of sec.bullets) rows.push([sec.heading, 'Bullet', b]);
  }
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function documentToMarkdown(doc: DocDocument): string {
  const out: string[] = [`# ${doc.title}`];
  if (doc.subtitle) out.push('', `> ${doc.subtitle}`);
  for (const sec of doc.sections) {
    out.push('', `## ${sec.heading}`);
    for (const p of sec.paragraphs) out.push('', p);
    if (sec.bullets.length > 0) {
      out.push('');
      for (const b of sec.bullets) out.push(`- ${b}`);
    }
    if (sec.table) {
      out.push('');
      out.push(`| ${sec.table.headers.map(escapeMarkdownCell).join(' | ')} |`);
      out.push(`| ${sec.table.headers.map(() => '---').join(' | ')} |`);
      for (const row of sec.table.rows) {
        out.push(`| ${row.map(escapeMarkdownCell).join(' | ')} |`);
      }
    }
  }
  return out.join('\n');
}
