export interface SupportWidgetRecord {
  id: string;
  name: string;
  workspaceId?: string;
  primaryColor?: string;
  greeting?: string;
  allowedOrigins?: string[];
  active?: boolean;
}

export interface SupportLeadRecord {
  id: string;
  widgetId?: string;
  name?: string;
  email?: string;
  phone?: string;
  summary?: string;
  createdAt?: string | null;
}

export interface SupportUnansweredRecord {
  id: string;
  widgetId?: string;
  question: string;
  verificationStatus?: string;
  createdAt?: string | null;
}

export interface FaqGapSuggestion {
  id: string;
  topic: string;
  sampleQuestion: string;
  occurrences: number;
  draftAnswer: string;
}

export interface SupportMetricsSummary {
  totalWidgets: number;
  activeWidgets: number;
  totalLeadsAndFollowUps: number;
  totalUnansweredChats: number;
  faqGapCount: number;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'your',
  'have',
  'about',
  'want',
  'need',
  'help',
  'please',
  'requested',
  'human',
  'follow',
  'followup',
  'question',
  'asking',
  'asked',
]);

function normalizeTopicKey(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
    .slice(0, 3);
  return words.length > 0 ? words.join(' ') : 'general inquiry';
}

export function extractFaqSuggestionsFromLeads(
  leads: readonly SupportLeadRecord[],
  unanswered: readonly SupportUnansweredRecord[] = []
): FaqGapSuggestion[] {
  const buckets = new Map<string, { count: number; sample: string }>();

  const recordInquiry = (raw: string) => {
    const text = raw.trim();
    if (!text || text.toLowerCase() === 'requested human follow-up') return;
    const key = normalizeTopicKey(text);
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      buckets.set(key, { count: 1, sample: text });
    }
  };

  for (const lead of leads) {
    recordInquiry(lead.summary ?? '');
  }
  for (const item of unanswered) {
    recordInquiry(item.question);
  }

  return Array.from(buckets.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 12)
    .map(([topic, info], idx) => ({
      id: `faq-gap-${idx + 1}`,
      topic: topic.replace(/\b\w/g, (c) => c.toUpperCase()),
      sampleQuestion: info.sample,
      occurrences: info.count,
      draftAnswer: `Add an authoritative, verified answer covering "${topic}" in your Knowledge Hub so the widget resolves future inquiries automatically.`,
    }));
}

export function summarizeSupportMetrics(
  widgets: readonly SupportWidgetRecord[],
  leads: readonly SupportLeadRecord[],
  unanswered: readonly SupportUnansweredRecord[] = []
): SupportMetricsSummary {
  const activeWidgets = widgets.filter((w) => w.active !== false).length;
  const faqSuggestions = extractFaqSuggestionsFromLeads(leads, unanswered);
  return {
    totalWidgets: widgets.length,
    activeWidgets,
    totalLeadsAndFollowUps: leads.length,
    totalUnansweredChats: unanswered.length,
    faqGapCount: faqSuggestions.length,
  };
}

export function buildFaqMarkdownExport(suggestions: readonly FaqGapSuggestion[]): string {
  if (suggestions.length === 0) {
    return '# Astras Support FAQ Draft\n\n_No unanswered inquiry patterns detected yet._\n';
  }
  const lines = [
    '# Astras Support FAQ Draft',
    '',
    'Review and replace each placeholder answer with verified business facts before indexing in Knowledge Hub.',
    '',
  ];
  suggestions.forEach((item, index) => {
    lines.push(`## ${index + 1}. ${item.topic} (mentions: ${item.occurrences})`);
    lines.push(`**Customer inquiry:** ${item.sampleQuestion}`);
    lines.push(`**Draft answer:** ${item.draftAnswer}`);
    lines.push('');
  });
  return lines.join('\n');
}
