'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileText,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import { StudioMark, WindowChrome } from '@/components/ui/EnterpriseUI';
import RagAnswerContent from '@/components/features/tools/RagAnswerContent';
import RagCitationDrawer from '@/components/features/tools/rag/RagCitationDrawer';
import RagDeployPanel from '@/components/features/tools/rag/RagDeployPanel';
import RagEvalPanel from '@/components/features/tools/rag/RagEvalPanel';
import RagFeedbackExportBar from '@/components/features/tools/rag/RagFeedbackExportBar';
import RagSourceLibrary from '@/components/features/tools/rag/RagSourceLibrary';
import {
  verifyAnswerCitations,
  type CitationVerificationResult,
} from '@/lib/agent/rag/citationVerifier';
import {
  clearLocalLibrary,
  loadLocalLibrary,
  saveLocalLibrary,
  type RagLibraryDoc,
} from '@/lib/agent/rag/localStore';
import { buildParentChildChunks } from '@/lib/agent/rag/parentChild';
import { redactPiiText, scanForPromptInjection } from '@/lib/agent/rag/piiGuard';
import { rewriteFollowUpQuery } from '@/lib/agent/rag/queryRewriter';
import { fuseRankingsRrf } from '@/lib/agent/rag/rrf';
import { buildDocumentSuggestions } from '@/lib/agent/rag/suggestions';
import {
  computeTableAnalytics,
  formatTableStatsMarkdown,
  isAnalyticalQuestion,
} from '@/lib/agent/rag/tableStats';
import { ensureChunkVectors, rankByVectorSimilarity } from '@/lib/agent/rag/vectorClient';
import {
  chunkKnowledgeText,
  retrieveChunksForQuery,
  sampleRepresentativeChunks,
  type RagChunk,
  type RankedRagChunk,
} from '@/lib/agent/skills/ragEngine';

const SAMPLE_DOCS = `Pricing & Delivery
Standard AI websites launch in 2 to 4 weeks. Starter builds begin at ₹15,000, Business builds at ₹45,000, and custom enterprise web platforms are scoped individually. Payment terms are 50% advance and 50% upon final delivery.

Support & Maintenance
Every launch includes 30 days of post-launch bug-fix support. Optional monthly care plans cover security updates, uptime checks, analytics reporting, and content updates.

AI Agents & WhatsApp Automation
Custom AI agents integrate with website chat widgets and WhatsApp Business API. Agents can answer FAQs from approved company documents, capture qualified leads, and hand off complex conversations to human staff.`;

const GREETING_RE =
  /^(?:h+i+|hello+|hey+|heya+|yo+|namaste|good\s+(?:morning|afternoon|evening)|how\s+are\s+you(?:\s+doing)?|what'?s\s+up|thanks?|thank\s+you|thx|bye|goodbye|ok(?:ay)?)(?:\s+(?:there|team|bot|ai|assistant))?[!.,?]*$/i;

function getGreetingKind(input: string): 'greeting' | 'thanks' | 'bye' | null {
  const n = input.trim().replace(/\s+/g, ' ');
  if (!n || n.length > 40 || !GREETING_RE.test(n)) return null;
  if (/^(?:thanks?|thank\s+you|thx|ok(?:ay)?)[!.,?]*$/i.test(n)) return 'thanks';
  if (/^(?:bye|goodbye)[!.,?]*$/i.test(n)) return 'bye';
  return 'greeting';
}

interface RagMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  queryContext?: string;
  badge?: string;
  sources?: RankedRagChunk[];
  suggestions?: string[];
  feedback?: 'up' | 'down';
  lowConfidence?: boolean;
  verification?: CitationVerificationResult;
}

export default function RagSandboxView() {
  const { profile } = useAuth();
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const hydratedRef = useRef(false);

  const [docs, setDocs] = useState<RagLibraryDoc[]>([]);
  const [workspaces, setWorkspaces] = useState<string[]>(['Default']);
  const [activeWorkspace, setActiveWorkspace] = useState<string>('Default');
  const [activeTab, setActiveTab] = useState<'chat' | 'eval' | 'deploy'>('chat');
  const [mobilePanel, setMobilePanel] = useState<'sources' | 'chat' | 'eval' | 'deploy'>('chat');
  const [pasteText, setPasteText] = useState('');
  const [question, setQuestion] = useState('');
  const [useAi, setUseAi] = useState(false);
  const [useVectors, setUseVectors] = useState(false);
  const [indexedVectorCount, setIndexedVectorCount] = useState(0);
  const [indexingVectors, setIndexingVectors] = useState(false);
  const [importingUrl, setImportingUrl] = useState(false);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<RagMessage[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const vectorsMapRef = useRef<Map<number, number[]>>(new Map());

  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [pendingImageUrl, setPendingImageUrl] = useState('');
  const [imageConsent, setImageConsent] = useState(false);

  const [drawerState, setDrawerState] = useState<{
    open: boolean;
    query: string;
    sources: RankedRagChunk[];
    sourceId: number | null;
  }>({ open: false, query: '', sources: [], sourceId: null });

  // Hydrate saved local IndexedDB library once on mount
  useEffect(() => {
    let cancelled = false;
    void loadLocalLibrary().then((saved) => {
      if (cancelled) return;
      hydratedRef.current = true;
      if (saved.length > 0) {
        setDocs(saved);
        const wsSet = new Set(['Default']);
        for (const d of saved) wsSet.add(d.workspace || 'Default');
        setWorkspaces(Array.from(wsSet));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    void saveLocalLibrary(docs);
  }, [docs]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const workspaceDocs = useMemo(
    () => docs.filter((d) => (d.workspace || 'Default') === activeWorkspace),
    [docs, activeWorkspace]
  );
  const enabledDocs = useMemo(() => workspaceDocs.filter((d) => d.enabled), [workspaceDocs]);

  // Combine chunks across all enabled docs with globally unique Source #N IDs
  const { chunks, truncatedNote } = useMemo<{
    chunks: RagChunk[];
    truncatedNote: string;
  }>(() => {
    const out: RagChunk[] = [];
    const maxChunks = 160;
    for (const doc of enabledDocs) {
      const local = chunkKnowledgeText(doc.text);
      for (const ch of local) {
        if (out.length >= maxChunks) {
          return {
            chunks: out,
            truncatedNote: `Chunk limit (${maxChunks}) reached — some content from larger documents was omitted from indexing.`,
          };
        }
        const id = out.length + 1;
        out.push({
          id,
          label: `Source #${id}`,
          heading: ch.heading ? `${doc.name} · ${ch.heading}` : doc.name,
          text: ch.text,
        });
      }
    }
    return { chunks: out, truncatedNote: '' };
  }, [enabledDocs]);

  const hierarchicalChunks = useMemo(() => buildParentChildChunks(chunks), [chunks]);
  const askedQueries = useMemo(
    () => messages.filter((m) => m.role === 'user').map((m) => m.content),
    [messages]
  );
  const starterQuestions = useMemo(
    () => buildDocumentSuggestions(enabledDocs, askedQueries, 6),
    [enabledDocs, askedQueries]
  );

  const addDocument = (name: string, format: string, text: string) => {
    const cleanName = name.slice(0, 80);
    const normalizedText = text.trim();
    const isDuplicate = docs.some(
      (d) =>
        (d.workspace || 'Default') === activeWorkspace &&
        d.name.toLowerCase() === cleanName.toLowerCase() &&
        d.text.trim() === normalizedText
    );
    if (isDuplicate) {
      setError(`"${cleanName}" is already in this workspace.`);
      return;
    }
    setDocs((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: cleanName,
        format,
        text,
        enabled: true,
        addedAt: Date.now(),
        workspace: activeWorkspace,
      },
    ]);
  };

  const handleImportUrl = async (url: string): Promise<boolean> => {
    setError('');
    setImportingUrl(true);
    try {
      const res = await fetch('/api/tools/rag-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json().catch(() => null)) as {
        name?: string;
        text?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.text) {
        setError(data?.error || 'Could not import content from that URL.');
        return false;
      }
      addDocument(data.name || url, 'url', data.text);
      return true;
    } catch {
      setError('Network error while importing that website URL.');
      return false;
    } finally {
      setImportingUrl(false);
    }
  };

  const handleBuildVectorIndex = async (): Promise<Map<number, number[]>> => {
    if (!profile) {
      setError(
        'Sign in to enable semantic search. Instant keyword search + table analytics work without sign-in.'
      );
      return vectorsMapRef.current;
    }
    if (!consent) {
      setError('Please confirm AI processing consent before generating semantic vectors.');
      return vectorsMapRef.current;
    }
    setIndexingVectors(true);
    try {
      const { vectorsById, error: vecError } = await ensureChunkVectors(chunks);
      vectorsMapRef.current = vectorsById;
      setIndexedVectorCount(vectorsById.size);
      if (vecError) setError(vecError);
      return vectorsById;
    } finally {
      setIndexingVectors(false);
    }
  };

  const handleImportFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    const files = Array.from(fileList);

    for (const file of files) {
      const lower = file.name.toLowerCase();
      const isLocal = /\.(txt|md|csv)$/i.test(lower);
      const isOffice = /\.(xlsx|docx|pdf)$/i.test(lower);
      const isImage = /\.(png|jpe?g|webp)$/i.test(lower) || file.type.startsWith('image/');

      if (isLocal) {
        if (file.size > 500 * 1024) {
          setError(`${file.name} exceeds 500 KB for local text import.`);
          continue;
        }
        const text = await file.text();
        const ext = lower.split('.').pop() || 'txt';
        addDocument(file.name, ext, text);
        continue;
      }

      if (file.size > 3_500_000) {
        setError(`${file.name} exceeds the 3.5 MB limit.`);
        continue;
      }

      if (isImage) {
        const reader = new FileReader();
        reader.onload = () => {
          setPendingImage(file);
          setPendingImageUrl(typeof reader.result === 'string' ? reader.result : '');
          setImageConsent(false);
        };
        reader.readAsDataURL(file);
        continue;
      }

      if (!isOffice) {
        setError(`Unsupported file: ${file.name}. Use PDF, Excel, Word, CSV, TXT, MD, or Image.`);
        continue;
      }

      setImporting(true);
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('mode', 'text');
        const res = await fetch('/api/tools/parse-file', { method: 'POST', body: fd });
        const data = (await res.json().catch(() => null)) as {
          text?: string;
          format?: string;
          filename?: string;
          error?: string;
        } | null;
        if (!res.ok || !data?.text) {
          setError(data?.error || `Could not read ${file.name}.`);
          continue;
        }
        addDocument(data.filename || file.name, data.format || 'doc', data.text);
      } catch {
        setError(`Network error while reading ${file.name}.`);
      } finally {
        setImporting(false);
      }
    }
  };

  const handleExtractImage = async () => {
    if (!pendingImage) return;
    setError('');
    if (!profile) {
      setError(
        'Sign in to extract text from images. PDF, Excel, Word, CSV, TXT, and MD work right away.'
      );
      return;
    }
    if (!imageConsent) {
      setError('Please confirm AI processing consent before extracting image text.');
      return;
    }
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', pendingImage);
      fd.append('mode', 'text');
      fd.append('consent', 'true');
      const res = await fetch('/api/tools/parse-file', { method: 'POST', body: fd });
      const data = (await res.json().catch(() => null)) as {
        text?: string;
        filename?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.text) {
        setError(data?.error || 'Could not extract readable text from that image.');
        return;
      }
      addDocument(data.filename || pendingImage.name, 'image', data.text);
      setPendingImage(null);
      setPendingImageUrl('');
      setImageConsent(false);
    } catch {
      setError('Network error while reading that image.');
    } finally {
      setImporting(false);
    }
  };

  const openCitation = (query: string, sources: RankedRagChunk[], sourceId: number | null) => {
    setDrawerState({ open: true, query, sources, sourceId: sourceId ?? sources[0]?.id ?? null });
  };

  const submitQuestion = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q || loading) return;
    setError('');

    const greeting = getGreetingKind(q);
    if (greeting) {
      const reply =
        greeting === 'thanks'
          ? 'You are welcome! Ask anything else from your library whenever you are ready.'
          : greeting === 'bye'
            ? 'Happy to help anytime. Your library stays saved locally in this browser.'
            : enabledDocs.length > 0
              ? `Hi! I have ${enabledDocs.length} active document${enabledDocs.length === 1 ? '' : 's'} (${chunks.length} chunks) ready. Ask a question or pick one below:`
              : 'Hi! Load the sample docs or add PDF, Excel, Word, CSV, TXT, MD, or image files on the left to begin.';
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: 'user', content: q },
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: reply,
          badge: 'Assistant',
          suggestions: enabledDocs.length > 0 ? starterQuestions : undefined,
        },
      ]);
      setQuestion('');
      return;
    }

    if (chunks.length === 0) {
      setError('Enable or add at least one document in your Knowledge Library first.');
      return;
    }

    const userHistory = messages.filter((m) => m.role === 'user').map((m) => m.content);
    const { rewritten, didRewrite } = rewriteFollowUpQuery(q, userHistory);
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'user', content: q }]);
    setQuestion('');

    // Exact deterministic analytics for structured tables (0% hallucination on counts/sums)
    if (isAnalyticalQuestion(q)) {
      const tableDoc = enabledDocs.find((d) => computeTableAnalytics(d.text) !== null);
      const report = tableDoc ? computeTableAnalytics(tableDoc.text) : null;
      if (tableDoc && report) {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: formatTableStatsMarkdown(report, tableDoc.name, q),
            queryContext: q,
            badge: 'Exact Table Analytics',
            sources: sampleRepresentativeChunks(chunks, 3),
          },
        ]);
        return;
      }
    }

    const retrieval = retrieveChunksForQuery(chunks, rewritten, 8);
    let rrfUsed = false;
    let fusedCandidates: RankedRagChunk[] = retrieval.chunks.slice(0, 5);

    if (useVectors && profile && consent) {
      const vectorsById =
        vectorsMapRef.current.size >= chunks.length
          ? vectorsMapRef.current
          : await handleBuildVectorIndex();
      if (vectorsById.size > 0) {
        const vecRank = await rankByVectorSimilarity(rewritten, chunks, vectorsById, 8);
        if (vecRank.items.length > 0) {
          const fused = fuseRankingsRrf(
            [
              { name: 'bm25', items: retrieval.chunks.map((c) => ({ id: c.id, score: c.score })) },
              { name: 'vector', items: vecRank.items },
            ],
            60,
            5
          );
          const chunkById = new Map(chunks.map((c) => [c.id, c]));
          const bm25ById = new Map(retrieval.chunks.map((c) => [c.id, c]));
          fusedCandidates = fused
            .map((item) => {
              const base = chunkById.get(item.id);
              if (!base) return null;
              const prevTerms = bm25ById.get(item.id)?.matchedTerms ?? [];
              return {
                ...base,
                score: item.normalizedScore,
                matchedTerms: Array.from(new Set([...prevTerms, ...item.sources])),
              };
            })
            .filter((x): x is RankedRagChunk => x !== null);
          rrfUsed = true;
        }
      }
    }

    const candidates: RankedRagChunk[] =
      fusedCandidates.length > 0
        ? fusedCandidates
        : useAi
          ? sampleRepresentativeChunks(chunks, 5)
          : [];

    if (candidates.length === 0) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content:
            'No exact passage matched that phrase in instant retrieval mode. Enable **Synthesize grounded answers with AI** on the left for natural-language questions, or try one of these:',
          queryContext: q,
          badge: 'No Direct Match',
          lowConfidence: true,
          suggestions: starterQuestions,
        },
      ]);
      return;
    }

    if (!useAi) {
      const top = candidates[0];
      const badge = rrfUsed
        ? 'Smart Hybrid Search'
        : retrieval.mode === 'overview'
          ? 'Whole-Doc Overview'
          : retrieval.mode === 'hybrid'
            ? 'Hybrid Match'
            : retrieval.mode === 'fuzzy'
              ? 'Fuzzy Match'
              : retrieval.mode === 'entity'
                ? 'Smart Field Match'
                : 'Passage Match';
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: `**${top.heading || badge}** [${top.label}]\n\n${top.text}`,
          queryContext: q,
          badge: didRewrite ? `${badge} · Contextual` : badge,
          sources: candidates,
        },
      ]);
      return;
    }

    if (!profile) {
      setError(
        'Sign in to generate live AI answers. Instant retrieval & table analytics work without sign-in.'
      );
      return;
    }
    if (!consent) {
      setError('Please confirm AI processing consent before sending retrieved passages.');
      return;
    }

    setLoading(true);
    const assistantId = crypto.randomUUID();
    const aiBadge = rrfUsed
      ? 'Smart AI · Verified Context'
      : retrieval.mode === 'overview'
        ? 'AI Overview'
        : 'AI Grounded Answer';

    // Expand child hits to parent context, redact sensitive PII, and sanitize injection chars
    const parentById = new Map(hierarchicalChunks.map((h) => [h.id, h.parentText]));
    const llmChunks = candidates.map(({ id, label, text }) => {
      const expanded = (parentById.get(id) || text).slice(0, 1180);
      const scanned = scanForPromptInjection(expanded).sanitizedText;
      const safeText = redactPiiText(scanned).redactedText;
      return { id, label, text: safeText };
    });

    try {
      const res = await fetch('/api/tools/rag-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: redactPiiText(q).redactedText,
          chunks: llmChunks,
          consent: true,
          stream: true,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('text/event-stream') && res.body) {
        setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: 'assistant',
            content: '',
            queryContext: q,
            badge: aiBadge,
            sources: candidates,
          },
        ]);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        const streamedParts: string[] = [];
        let serverVerification: CitationVerificationResult | undefined;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            try {
              const evt = JSON.parse(trimmed.slice(5).trim()) as {
                delta?: string;
                truncated?: boolean;
                verification?: CitationVerificationResult;
              };
              if (evt.delta) {
                streamedParts.push(evt.delta);
                const nextContent = streamedParts.join('');
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, content: nextContent } : m))
                );
              }
              if (evt.verification) {
                serverVerification = evt.verification;
              }
              if (evt.truncated) {
                setError('Response was interrupted before finishing. Showing partial output.');
              }
            } catch {
              // Skip incomplete SSE chunk
            }
          }
        }
        buffer += decoder.decode();
        if (buffer.trim().startsWith('data:')) {
          try {
            const evt = JSON.parse(buffer.trim().slice(5).trim()) as {
              delta?: string;
              verification?: CitationVerificationResult;
            };
            if (evt.delta) streamedParts.push(evt.delta);
            if (evt.verification) serverVerification = evt.verification;
          } catch {
            // Ignore trailing incomplete chunk
          }
        }
        const finalText = streamedParts.join('');
        if (finalText.trim().length === 0) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: `[${candidates[0].label}]\n\n${candidates[0].text}`,
                    badge: 'Passage Fallback',
                    lowConfidence: true,
                  }
                : m
            )
          );
        } else {
          const verification =
            serverVerification ??
            verifyAnswerCitations(
              finalText,
              candidates.map((c) => ({ id: c.id, text: parentById.get(c.id) || c.text }))
            );
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, verification, lowConfidence: verification.status === 'warning' }
                : m
            )
          );
        }
        return;
      }

      const data = (await res.json().catch(() => null)) as {
        answer?: string;
        verification?: CitationVerificationResult;
        error?: string;
      } | null;
      if (!res.ok || !data?.answer) {
        setError(
          data?.error || 'Could not generate an AI answer. Showing top source passage instead.'
        );
        setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: 'assistant',
            content: `[${candidates[0].label}]\n\n${candidates[0].text}`,
            queryContext: q,
            badge: 'Passage Fallback',
            sources: candidates,
            lowConfidence: true,
          },
        ]);
        return;
      }

      const jsonVerification =
        data.verification ??
        verifyAnswerCitations(
          data.answer,
          candidates.map((c) => ({ id: c.id, text: parentById.get(c.id) || c.text }))
        );
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: 'assistant',
          content: data.answer || '',
          queryContext: q,
          badge: aiBadge,
          sources: candidates,
          verification: jsonVerification,
          lowConfidence: jsonVerification.status === 'warning',
        },
      ]);
    } catch {
      setError('Connection error while querying the RAG assistant.');
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId && !m.content.trim()
            ? {
                ...m,
                content: 'Could not reach the assistant right now. Please try again.',
                badge: 'Error',
                lowConfidence: true,
              }
            : m
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const sourceBadge =
    chunks.length === 0 ? 'Empty' : `${chunks.length} Source${chunks.length === 1 ? '' : 's'}`;

  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const showFooterSuggestions =
    messages.length > 0 &&
    starterQuestions.length > 0 &&
    !(lastAssistantMsg?.suggestions && lastAssistantMsg.suggestions.length > 0);

  return (
    <>
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {truncatedNote && (
          <div
            role="status"
            className="p-3 rounded-xl border border-[#0C7C92]/25 bg-[#EDF4F6] text-[#07212B] text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#0C7C92]" />
            <span>{truncatedNote}</span>
          </div>
        )}

        {/* Mobile Sources | Chat | Eval Tab Toggle */}
        <div
          role="tablist"
          aria-label="RAG workspace view"
          className="lg:hidden grid grid-cols-4 gap-1 p-1 rounded-xl border border-[#07212B]/10 bg-white"
        >
          {(
            [
              { id: 'sources', label: `Docs (${workspaceDocs.length})` },
              { id: 'chat', label: 'Chat' },
              { id: 'eval', label: 'Eval' },
              { id: 'deploy', label: 'Deploy' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={mobilePanel === t.id}
              onClick={() => {
                setMobilePanel(t.id);
                if (t.id === 'chat') setActiveTab('chat');
                if (t.id === 'eval') setActiveTab('eval');
                if (t.id === 'deploy') setActiveTab('deploy');
              }}
              className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                mobilePanel === t.id ? 'bg-[#07212B] text-white' : 'text-[#385763]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div
            className={`${mobilePanel === 'sources' ? 'block' : 'hidden'} lg:block lg:col-span-5`}
          >
            <RagSourceLibrary
              workspaces={workspaces}
              activeWorkspace={activeWorkspace}
              onSelectWorkspace={(ws) => {
                setActiveWorkspace(ws);
                setMessages([]);
                vectorsMapRef.current = new Map();
                setIndexedVectorCount(0);
              }}
              onCreateWorkspace={(name) => {
                setWorkspaces((prev) => (prev.includes(name) ? prev : [...prev, name]));
                setActiveWorkspace(name);
                setMessages([]);
                vectorsMapRef.current = new Map();
                setIndexedVectorCount(0);
              }}
              docs={workspaceDocs}
              totalChunks={chunks.length}
              importing={importing}
              importingUrl={importingUrl}
              onImportFiles={(files) => void handleImportFiles(files)}
              onImportUrl={handleImportUrl}
              onToggleDoc={(id) => {
                vectorsMapRef.current = new Map();
                setIndexedVectorCount(0);
                setDocs((prev) =>
                  prev.map((d) => (d.id === id ? { ...d, enabled: !d.enabled } : d))
                );
              }}
              onRemoveDoc={(id) => {
                vectorsMapRef.current = new Map();
                setIndexedVectorCount(0);
                setDocs((prev) => prev.filter((d) => d.id !== id));
              }}
              onClearAll={() => {
                const remaining = docs.filter(
                  (d) => (d.workspace || 'Default') !== activeWorkspace
                );
                setDocs(remaining);
                setMessages([]);
                vectorsMapRef.current = new Map();
                setIndexedVectorCount(0);
                if (remaining.length === 0) void clearLocalLibrary();
              }}
              onLoadSample={() => {
                addDocument('Sample Company FAQs', 'md', SAMPLE_DOCS);
                setError('');
              }}
              pendingImage={pendingImage}
              pendingImageUrl={pendingImageUrl}
              imageConsent={imageConsent}
              onImageConsentChange={setImageConsent}
              onExtractImage={() => void handleExtractImage()}
              onClearImage={() => {
                setPendingImage(null);
                setPendingImageUrl('');
                setImageConsent(false);
              }}
              pasteText={pasteText}
              onPasteTextChange={setPasteText}
              onAddPastedText={() => {
                if (!pasteText.trim()) return;
                addDocument(`Pasted Note ${workspaceDocs.length + 1}`, 'txt', pasteText.trim());
                setPasteText('');
              }}
              useAi={useAi}
              onUseAiChange={setUseAi}
              useVectors={useVectors}
              onUseVectorsChange={setUseVectors}
              indexedVectorCount={indexedVectorCount}
              indexingVectors={indexingVectors}
              onBuildVectorIndex={() => void handleBuildVectorIndex()}
              consent={consent}
              onConsentChange={setConsent}
            />
          </div>

          <div
            className={`${mobilePanel === 'sources' ? 'hidden' : 'block'} lg:block lg:col-span-7`}
          >
            <WindowChrome
              title="Enterprise RAG Console"
              subtitle={
                useAi ? 'Smart AI + Verified Citations' : 'Instant Search + Table Analytics'
              }
              badge={sourceBadge}
            >
              {/* Enterprise Console Tabs (desktop; mobile uses top 4-tab bar) */}
              <div className="hidden lg:flex items-center gap-1 px-4 pt-3 pb-2 border-b border-slate-200 bg-slate-50">
                {(
                  [
                    { id: 'chat', label: 'Chat' },
                    { id: 'eval', label: 'Eval & Trust' },
                    { id: 'deploy', label: 'Deploy & Leads' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      if (tab.id === 'chat') setMobilePanel('chat');
                      if (tab.id === 'eval') setMobilePanel('eval');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      activeTab === tab.id
                        ? 'bg-[#07212B] text-white border border-[#07212B]'
                        : 'text-[#385763] hover:text-[#07212B] border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'eval' ? (
                <RagEvalPanel chunks={chunks} />
              ) : activeTab === 'deploy' ? (
                <RagDeployPanel
                  workspaceName={activeWorkspace}
                  docCount={enabledDocs.length}
                  chunks={chunks}
                  consent={consent}
                />
              ) : (
                <div className="flex flex-col min-h-[560px] bg-white">
                  <RagFeedbackExportBar
                    messages={messages}
                    sourceNames={enabledDocs.map((d) => d.name)}
                    onError={setError}
                  />

                  <div className="flex-1 p-5 space-y-5 max-h-[500px] overflow-y-auto">
                    {messages.length === 0 ? (
                      <div className="h-full py-10 flex flex-col items-center justify-center text-center space-y-3">
                        <div className="w-14 h-14 rounded-2xl border border-[#07212B]/10 bg-[#EFF5F7]/70 flex items-center justify-center">
                          <StudioMark kind="rag" className="w-8 h-8" />
                        </div>
                        <h3 className="text-base font-bold text-[#0F172A]">
                          Test your knowledge agent
                        </h3>
                        <p className="text-xs text-[#475569] max-w-sm leading-relaxed">
                          Add one or more PDF, Excel, Word, CSV, text, or image files on the left.
                          Ask questions, run exact table counts, or click any citation pill to
                          inspect highlighted quotes.
                        </p>
                        {enabledDocs.length > 0 && (
                          <div className="flex flex-wrap justify-center gap-2 pt-2 max-w-md">
                            {starterQuestions.map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => void submitQuestion(s)}
                                className="text-[11px] font-medium px-3 py-1.5 rounded-full border border-cyan-200 bg-cyan-50 text-cyan-800 hover:bg-cyan-50 hover:border-cyan-400/50 transition-colors"
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      messages.map((m) =>
                        m.role === 'user' ? (
                          <div key={m.id} className="flex justify-end">
                            <div className="max-w-[82%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-xs sm:text-sm font-medium bg-[#07212B] text-white">
                              {m.content}
                            </div>
                          </div>
                        ) : (
                          <div key={m.id} className="flex items-start gap-3">
                            <div className="w-8 h-8 rounded-xl border border-[#07212B]/10 bg-[#EFF5F7]/70 flex items-center justify-center shrink-0 mt-0.5">
                              <StudioMark kind="rag" className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-2">
                              <div className="rounded-xl rounded-tl-sm border border-[#07212B]/10 bg-[#EFF5F7]/70 p-4 space-y-3">
                                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-cyan-700">
                                    <Sparkles className="w-3 h-3" />
                                    {m.badge || 'Grounded Answer'}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      aria-label="Helpful answer"
                                      onClick={() =>
                                        setMessages((prev) =>
                                          prev.map((x) =>
                                            x.id === m.id ? { ...x, feedback: 'up' } : x
                                          )
                                        )
                                      }
                                      className={`p-1 rounded-md transition-colors ${
                                        m.feedback === 'up'
                                          ? 'text-emerald-700 bg-emerald-50'
                                          : 'text-[#475569] hover:text-[#0F172A]'
                                      }`}
                                    >
                                      <ThumbsUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label="Needs improvement"
                                      onClick={() =>
                                        setMessages((prev) =>
                                          prev.map((x) =>
                                            x.id === m.id ? { ...x, feedback: 'down' } : x
                                          )
                                        )
                                      }
                                      className={`p-1 rounded-md transition-colors ${
                                        m.feedback === 'down'
                                          ? 'text-amber-700 bg-amber-50'
                                          : 'text-[#475569] hover:text-[#0F172A]'
                                      }`}
                                    >
                                      <ThumbsDown className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void navigator.clipboard
                                          .writeText(m.content)
                                          .then(() => {
                                            setCopiedId(m.id);
                                            window.setTimeout(
                                              () =>
                                                setCopiedId((prev) =>
                                                  prev === m.id ? null : prev
                                                ),
                                              1500
                                            );
                                          })
                                          .catch(() => {
                                            setError(
                                              'Could not copy answer to clipboard. Please copy manually.'
                                            );
                                          });
                                      }}
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A] pl-1"
                                    >
                                      {copiedId === m.id ? (
                                        <Check className="w-3 h-3 text-emerald-700" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {m.content ? (
                                  <RagAnswerContent
                                    content={m.content}
                                    onCitationClick={(srcId) =>
                                      openCitation(m.queryContext || '', m.sources || [], srcId)
                                    }
                                  />
                                ) : (
                                  <p className="text-xs text-[#475569] inline-flex items-center gap-2">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-700" />
                                    Streaming grounded response…
                                  </p>
                                )}

                                {m.suggestions && m.suggestions.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pt-1">
                                    {m.suggestions.map((s) => (
                                      <button
                                        key={s}
                                        type="button"
                                        onClick={() => void submitQuestion(s)}
                                        className="text-[11px] font-medium px-3 py-1.5 rounded-full border border-cyan-200 bg-cyan-50 text-cyan-800 hover:bg-cyan-50 transition-colors"
                                      >
                                        {s}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {m.verification && (
                                <div
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-medium ${
                                    m.verification.status === 'verified'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                      : m.verification.status === 'partial'
                                        ? 'border-cyan-200 bg-cyan-50 text-cyan-800'
                                        : 'border-amber-200 bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  <ShieldCheck className="w-3 h-3" />
                                  {m.verification.status === 'verified'
                                    ? `Verified (${m.verification.faithfulnessScore}%)`
                                    : m.verification.status === 'partial'
                                      ? `Partial Check (${m.verification.faithfulnessScore}%)`
                                      : `Review Needed (${m.verification.faithfulnessScore}%)`}
                                </div>
                              )}

                              {m.sources && m.sources.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCitation(m.queryContext || '', m.sources || [], null)
                                  }
                                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#475569] hover:text-cyan-800 transition-colors"
                                >
                                  <FileText className="w-3 h-3 text-cyan-700" />
                                  Inspect {m.sources.length} highlighted source
                                  {m.sources.length === 1 ? '' : 's'}
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      )
                    )}
                    <div ref={threadEndRef} />
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitQuestion(question);
                    }}
                    className="p-4 border-t border-slate-200 space-y-2.5 bg-slate-50"
                  >
                    {showFooterSuggestions && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#475569] shrink-0 mr-1">
                          Suggested:
                        </span>
                        {starterQuestions.slice(0, 4).map((s) => (
                          <button
                            key={s}
                            type="button"
                            disabled={loading}
                            onClick={() => void submitQuestion(s)}
                            className="text-[11px] font-medium px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 hover:border-cyan-400/45 text-[#334155] hover:text-cyan-800 whitespace-nowrap transition-colors shrink-0 disabled:opacity-45"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2.5">
                      <input
                        type="text"
                        placeholder="Ask your active docs..."
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        className="ent-input flex-1 px-4 py-3 rounded-xl text-sm text-[#0F172A] placeholder-slate-500/60"
                      />
                      <button
                        type="submit"
                        disabled={loading || !question.trim()}
                        className="px-5 py-2.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0 transition-colors"
                      >
                        {loading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        Ask
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </WindowChrome>
          </div>
        </div>
      </div>

      <RagCitationDrawer
        open={drawerState.open}
        query={drawerState.query}
        sources={drawerState.sources}
        selectedSourceId={drawerState.sourceId}
        onSelectSource={(id) => setDrawerState((prev) => ({ ...prev, sourceId: id }))}
        onClose={() => setDrawerState((prev) => ({ ...prev, open: false }))}
      />
    </>
  );
}
