export interface ResearchSource {
  id: string;
  title: string;
  url?: string;
  publishedDate?: string;
  excerpt: string;
}

export interface SourceConflict {
  topic: string;
  sourceA: { id: string; title: string; snippet: string };
  sourceB: { id: string; title: string; snippet: string };
  reason: string;
}

export function buildResearchPlan(question: string): string[] {
  const trimmed = question.trim();
  if (!trimmed) return [];
  return [
    `Clarify scope and decision criteria for: "${trimmed}"`,
    'Gather permitted internal docs or user-provided URLs (zero paid search APIs)',
    'Extract verifiable factual claims with explicit publication dates',
    'Cross-check sources for numeric or policy contradictions',
    'Compile cited Markdown report ready for PDF/DOCX export',
  ];
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
}

const NEGATION_RE = /\b(no|not|never|cannot|without|unavailable|disabled|none|free)\b/i;

export function detectSourceConflicts(sources: readonly ResearchSource[]): SourceConflict[] {
  const conflicts: SourceConflict[] = [];
  const extracted = sources.map((src) => ({
    src,
    sentences: splitSentences(src.excerpt),
  }));

  for (let i = 0; i < extracted.length; i += 1) {
    for (let j = i + 1; j < extracted.length; j += 1) {
      for (const sA of extracted[i].sentences) {
        const wordsA = new Set(
          sA
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 5)
        );
        if (wordsA.size === 0) continue;

        for (const sB of extracted[j].sentences) {
          const wordsB = sB
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 5);
          const shared = wordsB.filter((w) => wordsA.has(w));
          if (shared.length < 2) continue;

          const negA = NEGATION_RE.test(sA);
          const negB = NEGATION_RE.test(sB);
          if (negA !== negB) {
            conflicts.push({
              topic: shared.slice(0, 3).join(', '),
              sourceA: { id: extracted[i].src.id, title: extracted[i].src.title, snippet: sA },
              sourceB: { id: extracted[j].src.id, title: extracted[j].src.title, snippet: sB },
              reason: 'One source contains a negation/restriction while the other does not.',
            });
          }
        }
      }
    }
  }
  return conflicts.slice(0, 10);
}

export function buildCitedResearchReport(params: {
  question: string;
  plan: readonly string[];
  sources: readonly ResearchSource[];
  conflicts: readonly SourceConflict[];
}): string {
  const lines = [`# Research Report: ${params.question || 'Untitled'}`, '', '## Research Plan'];
  params.plan.forEach((step, i) => lines.push(`${i + 1}. ${step}`));

  lines.push('', '## Sources & Key Evidence');
  if (params.sources.length === 0) {
    lines.push('_No sources attached yet._');
  } else {
    params.sources.forEach((src, i) => {
      const dateNote = src.publishedDate ? ` (${src.publishedDate})` : '';
      lines.push(`### [Source #${i + 1}] ${src.title}${dateNote}`);
      if (src.url) lines.push(`URL: ${src.url}`);
      lines.push(`> ${src.excerpt.trim().slice(0, 600)}`, '');
    });
  }

  lines.push('## Contradictions & Conflicts');
  if (params.conflicts.length === 0) {
    lines.push('No obvious polarity contradictions detected across the attached excerpts.');
  } else {
    params.conflicts.forEach((c, i) => {
      lines.push(
        `${i + 1}. **${c.topic}** — *${c.sourceA.title}* vs *${c.sourceB.title}*: ${c.reason}`
      );
    });
  }

  return lines.join('\n');
}
