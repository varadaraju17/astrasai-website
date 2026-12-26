'use client';

import React from 'react';

interface RagAnswerContentProps {
  content: string;
  onCitationClick?: (sourceId: number) => void;
}

const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|\[Source #\d+\])/g;

function renderInline(
  text: string,
  keyPrefix: string,
  onCitationClick?: (sourceId: number) => void
): React.ReactNode[] {
  const parts = text.split(INLINE_TOKEN_RE);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-[#0F172A]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const citeMatch = /^\[Source #(\d+)\]$/.exec(part);
    if (citeMatch) {
      const sourceId = Number(citeMatch[1]);
      return (
        <button
          key={key}
          type="button"
          onClick={() => onCitationClick?.(sourceId)}
          className="inline-flex items-center mx-0.5 px-1.5 py-0.5 rounded-md border border-cyan-200 bg-cyan-50 text-[10px] font-mono font-semibold text-cyan-800 hover:bg-cyan-500/25 transition-colors align-baseline"
        >
          Source #{sourceId}
        </button>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function stripWrappingStars(line: string): string {
  const trimmed = line.trim();
  if (trimmed.startsWith('**') && trimmed.endsWith('**') && trimmed.length > 4) {
    return trimmed.slice(2, -2).trim();
  }
  return trimmed;
}

/**
 * Pure React structured renderer for grounded RAG replies.
 * Renders headings, key-value fact rows, bullets, and interactive [Source #N]
 * pills with zero raw markdown asterisks and zero dangerouslySetInnerHTML.
 */
export default function RagAnswerContent({ content, onCitationClick }: RagAnswerContentProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let kvRows: Array<{ label: string; value: string }> = [];
  let bullets: string[] = [];

  const flushKv = (seed: number) => {
    if (kvRows.length === 0) return;
    const rows = kvRows;
    kvRows = [];
    blocks.push(
      <div
        key={`kv-${seed}`}
        className="rounded-xl border border-slate-200 bg-slate-50 divide-y divide-slate-200 overflow-hidden"
      >
        {rows.map((row, idx) => (
          <div
            key={`${seed}-${idx}`}
            className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1 sm:gap-3 px-3.5 py-2 text-xs sm:text-[13px]"
          >
            <span className="font-medium text-slate-600">{row.label}</span>
            <span className="text-slate-900 leading-relaxed break-words">
              {renderInline(row.value, `kv-${seed}-${idx}`, onCitationClick)}
            </span>
          </div>
        ))}
      </div>
    );
  };

  const flushBullets = (seed: number) => {
    if (bullets.length === 0) return;
    const items = bullets;
    bullets = [];
    blocks.push(
      <ul key={`ul-${seed}`} className="space-y-1.5 pl-1">
        {items.map((item, idx) => (
          <li
            key={`${seed}-${idx}`}
            className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[#1E293B] leading-relaxed"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0 mt-2" />
            <span className="min-w-0 flex-1 break-words">
              {renderInline(item, `ul-${seed}-${idx}`, onCitationClick)}
            </span>
          </li>
        ))}
      </ul>
    );
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushKv(idx);
      flushBullets(idx);
      return;
    }

    // Markdown heading (#, ##, ###) or standalone bold title line
    if (
      /^#{1,3}\s+/.test(trimmed) ||
      (/^\*\*[^*]+\*\*:?$/.test(trimmed) && !trimmed.includes(' - '))
    ) {
      flushKv(idx);
      flushBullets(idx);
      const headingText = stripWrappingStars(trimmed.replace(/^#{1,3}\s+/, '').replace(/:$/, ''));
      blocks.push(
        <h4
          key={`h-${idx}`}
          className="text-sm font-semibold text-[#0F172A] tracking-[-0.01em] pt-0.5"
        >
          {renderInline(headingText, `h-${idx}`, onCitationClick)}
        </h4>
      );
      return;
    }

    // Bullet item: check for structured "**Label**: value" key-value pair
    const bulletMatch = /^(?:[-*•]|\d+\.)\s+(.*)$/.exec(trimmed);
    if (bulletMatch) {
      const body = bulletMatch[1].trim();
      const kvMatch = /^\*\*([^*]{1,42})\*\*\s*:\s*(.+)$/.exec(body);
      if (kvMatch) {
        flushBullets(idx);
        kvRows.push({ label: kvMatch[1].trim(), value: kvMatch[2].trim() });
      } else {
        flushKv(idx);
        bullets.push(body);
      }
      return;
    }

    flushKv(idx);
    flushBullets(idx);
    blocks.push(
      <p
        key={`p-${idx}`}
        className="text-xs sm:text-[13px] text-[#1E293B] leading-relaxed break-words"
      >
        {renderInline(trimmed, `p-${idx}`, onCitationClick)}
      </p>
    );
  });

  flushKv(lines.length);
  flushBullets(lines.length);

  return <div className="space-y-2.5">{blocks}</div>;
}
