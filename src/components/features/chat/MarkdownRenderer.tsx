'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

function renderInlineSegment(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex =
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[([^\]]+)\]\((https?:\/\/[^)]+)\)|https?:\/\/[^\s)]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;

    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key} className="font-semibold text-[#07212B] dark:text-[#ECF6F9]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key} className="italic text-slate-800 dark:text-[#CBE0E7]">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key}
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-[#EDF4F6] border border-[#07212B]/10 text-[#0C7C92] dark:bg-[#102F3D] dark:border-white/10 dark:text-[#67E8F9] font-mono text-[12px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (match[2] && match[3]) {
      let safeHref = '';
      let displayHost = '';
      try {
        const parsed = new URL(match[3]);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          safeHref = parsed.toString();
          displayHost = parsed.hostname.replace(/^www\./, '');
        }
      } catch {
        safeHref = '';
      }
      if (!safeHref) {
        parts.push(match[2]);
      } else {
        const isFirstParty = displayHost === 'astrasai.in' || displayHost.endsWith('.astrasai.in');
        const labelIncludesHost = match[2].toLowerCase().includes(displayHost.toLowerCase());
        parts.push(
          <a
            key={key}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0C7C92] underline decoration-[#18C4D8]/50 underline-offset-2 hover:text-[#07212B] transition-colors"
          >
            {match[2]}
            {!isFirstParty && !labelIncludesHost ? (
              <span className="text-[11px] text-[#475569] no-underline ml-1">({displayHost})</span>
            ) : null}
          </a>
        );
      }
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      parts.push(
        <a
          key={key}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#0C7C92] underline decoration-[#18C4D8]/50 underline-offset-2 hover:text-[#07212B] break-all transition-colors"
        >
          {token}
        </a>
      );
    } else if (token.includes('@')) {
      parts.push(
        <a
          key={key}
          href={`mailto:${token}`}
          className="text-[#0C7C92] underline decoration-[#18C4D8]/50 underline-offset-2 hover:text-[#07212B] transition-colors"
        >
          {token}
        </a>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

function renderInline(text: string): React.ReactNode[] {
  const lines = text.split(/<br\s*\/?>/gi);
  const result: React.ReactNode[] = [];
  lines.forEach((line, idx) => {
    if (idx > 0) result.push(<br key={`br-${idx}`} />);
    result.push(...renderInlineSegment(line, `seg-${idx}`));
  });
  return result;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="rounded-xl overflow-hidden border border-slate-200 bg-white dark:border-white/10 dark:bg-[#081E27] my-2.5 shadow-inner">
      <div className="px-3.5 py-2 flex items-center justify-between bg-slate-50 border-b border-slate-200 dark:bg-[#0F2D3A] dark:border-white/10">
        <span className="text-[10px] font-mono uppercase tracking-widest text-slate-600 dark:text-[#9CBCC7]">
          {lang || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void copyCode()}
          className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-[#0F172A] dark:text-[#9CBCC7] dark:hover:text-[#ECF6F9] transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
              <span className="text-emerald-700 dark:text-emerald-300 font-medium">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[12.5px] font-mono text-slate-800 dark:text-[#ECF6F9] leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function splitMarkdownCodeFences(
  content: string
): Array<{ type: 'text' | 'code'; content: string; lang?: string }> {
  const result: Array<{ type: 'text' | 'code'; content: string; lang?: string }> = [];
  const fenceRe = /```/g;
  let lastIndex = 0;
  let inCode = false;
  let match: RegExpExecArray | null;

  while ((match = fenceRe.exec(content)) !== null) {
    const chunk = content.slice(lastIndex, match.index);
    if (inCode) {
      const firstNewline = chunk.indexOf('\n');
      const lang = firstNewline !== -1 ? chunk.slice(0, firstNewline).trim() : '';
      const code = firstNewline !== -1 ? chunk.slice(firstNewline + 1) : chunk;
      result.push({ type: 'code', lang, content: code });
    } else if (chunk) {
      result.push({ type: 'text', content: chunk });
    }
    inCode = !inCode;
    lastIndex = match.index + 3;
  }

  const tail = content.slice(lastIndex);
  if (inCode) {
    const firstNewline = tail.indexOf('\n');
    const lang = firstNewline !== -1 ? tail.slice(0, firstNewline).trim() : '';
    const code = firstNewline !== -1 ? tail.slice(firstNewline + 1) : '';
    result.push({ type: 'code', lang, content: code });
  } else if (tail) {
    result.push({ type: 'text', content: tail });
  }

  return result;
}

export default function MarkdownRenderer({ content }: { content: string }) {
  const segments = splitMarkdownCodeFences(content);

  return (
    <div className="space-y-2.5 break-words text-[13.5px] sm:text-[14px] leading-[1.65] text-slate-800 dark:text-[#DCEBEF]">
      {segments.map((segment, idx) => {
        if (segment.type === 'code') {
          return <CodeBlock key={idx} lang={segment.lang || ''} code={segment.content} />;
        }

        const lines = segment.content.split('\n');
        const blocks: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const trimmed = lines[i].trim();
          if (!trimmed) {
            i++;
            continue;
          }
          if (/^---+$/.test(trimmed)) {
            blocks.push(<hr key={`hr-${i}`} className="border-slate-200 my-2" />);
            i++;
            continue;
          }
          if (
            trimmed.startsWith('|') &&
            i + 1 < lines.length &&
            /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())
          ) {
            const parseRow = (row: string) =>
              row
                .split('|')
                .filter((_, ci, arr) => ci > 0 && ci < arr.length - 1)
                .map((c) => c.trim());
            const headerCells = parseRow(trimmed);
            i += 2;
            const rows: string[][] = [];
            while (i < lines.length && lines[i].trim().startsWith('|')) {
              rows.push(parseRow(lines[i].trim()));
              i++;
            }
            blocks.push(
              <div
                key={`tbl-${i}`}
                className="overflow-x-auto my-2.5 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A]"
              >
                <table className="w-full text-[12.5px] text-left border-collapse">
                  <thead className="bg-[#EDF4F6] text-[#0C7C92] dark:bg-[#143947] dark:text-[#67E8F9] font-semibold">
                    <tr>
                      {headerCells.map((cell, hi) => (
                        <th
                          key={hi}
                          className="px-3 py-2 border-b border-slate-200 dark:border-white/10 whitespace-nowrap"
                        >
                          {renderInline(cell)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, ri) => (
                      <tr
                        key={ri}
                        className="border-b border-slate-200 last:border-0 odd:bg-white even:bg-[#EDF4F6]/60 dark:border-white/10 dark:odd:bg-[#0B232E] dark:even:bg-[#102F3D]"
                      >
                        {row.map((cell, ci) => (
                          <td
                            key={ci}
                            className="px-3 py-2 text-slate-800 dark:text-[#ECF6F9] align-top leading-relaxed"
                          >
                            {renderInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
            continue;
          }
          if (trimmed.startsWith('> ')) {
            const quoteLines: string[] = [];
            while (i < lines.length && lines[i].trim().startsWith('> ')) {
              quoteLines.push(lines[i].trim().slice(2));
              i++;
            }
            blocks.push(
              <blockquote
                key={`bq-${i}`}
                className="pl-3.5 border-l-2 border-[#0C7C92]/70 text-slate-700 italic my-1.5"
              >
                {quoteLines.map((ql, qi) => (
                  <p key={qi}>{renderInline(ql)}</p>
                ))}
              </blockquote>
            );
            continue;
          }
          const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
          if (headingMatch) {
            const level = headingMatch[1].length;
            const headingContent = renderInline(headingMatch[2]);
            if (level === 1) {
              blocks.push(
                <h1
                  key={`h-${i}`}
                  className="font-display font-bold text-[#07212B] text-[18px] tracking-tight pt-1.5"
                >
                  {headingContent}
                </h1>
              );
            } else if (level === 2) {
              blocks.push(
                <h2
                  key={`h-${i}`}
                  className="font-display font-bold text-[#07212B] text-[16px] tracking-tight pt-1.5"
                >
                  {headingContent}
                </h2>
              );
            } else if (level === 3) {
              blocks.push(
                <h3
                  key={`h-${i}`}
                  className="font-semibold text-[#07212B] text-[14.5px] tracking-tight pt-1"
                >
                  {headingContent}
                </h3>
              );
            } else {
              blocks.push(
                <h4
                  key={`h-${i}`}
                  className="font-semibold text-[#0C7C92] text-[13px] uppercase tracking-wide pt-1"
                >
                  {headingContent}
                </h4>
              );
            }
            i++;
            continue;
          }
          if (/^([-*•]|\d+\.)\s+/.test(trimmed)) {
            const listItems: string[] = [];
            const isOrdered = /^\d+\.\s+/.test(trimmed);
            while (i < lines.length && /^([-*•]|\d+\.)\s+/.test(lines[i].trim())) {
              listItems.push(lines[i].trim().replace(/^([-*•]|\d+\.)\s+/, ''));
              i++;
            }
            const ListTag = isOrdered ? 'ol' : 'ul';
            blocks.push(
              <ListTag
                key={`list-${i}`}
                className={`${isOrdered ? 'list-decimal' : 'list-disc'} pl-5 space-y-1.5 text-slate-800 marker:text-[#0C7C92]`}
              >
                {listItems.map((item, li) => (
                  <li key={li} className="pl-0.5 leading-relaxed">
                    {renderInline(item)}
                  </li>
                ))}
              </ListTag>
            );
            continue;
          }
          blocks.push(
            <p key={`p-${i}`} className="leading-[1.65]">
              {renderInline(trimmed)}
            </p>
          );
          i++;
        }

        return <React.Fragment key={idx}>{blocks}</React.Fragment>;
      })}
    </div>
  );
}
