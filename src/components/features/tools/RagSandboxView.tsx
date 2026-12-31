'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Cpu,
  FileText,
  Loader2,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import { StudioMark } from '@/components/ui/EnterpriseUI';
import { AuthStatusNotice } from '@/components/ui/WorkspaceSurface';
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
  DEFAULT_EVAL_CASES,
  loadLocalLibrary,
  loadRagEvalCases,
  loadRagThreads,
  saveLocalLibrary,
  saveRagEvalCases,
  saveRagThreads,
  type RagChatThread,
  type RagLibraryDoc,
} from '@/lib/agent/rag/localStore';
import type { GoldenEvalCase } from '@/lib/agent/rag/evalRunner';
import { runAgenticRetrieval } from '@/lib/agent/rag/agenticRag';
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
  sampleRepresentativeChunks,
  type RagChunk,
  type RankedRagChunk,
} from '@/lib/agent/skills/ragEngine';

const MAX_TOTAL_CHUNKS = 160;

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
  const { profile, loading: authLoading } = useAuth();
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const hydratedRef = useRef(false);
  const threadsHydratedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const vectorsMapRef = useRef<Map<number, number[]>>(new Map());
  const activeThreadIdRef = useRef<string | null>(null);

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
  const [vectorsPartial, setVectorsPartial] = useState(false);
  const [indexingVectors, setIndexingVectors] = useState(false);
  const [importingUrl, setImportingUrl] = useState(false);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [threads, setThreads] = useState<RagChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<RagMessage[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedEvalId, setSavedEvalId] = useState<string | null>(null);
  const [evalCases, setEvalCases] = useState<GoldenEvalCase[]>(() =>
    typeof window !== 'undefined' ? loadRagEvalCases() : [...DEFAULT_EVAL_CASES]
  );

  const handleEvalCasesChange = (next: GoldenEvalCase[]) => {
    setEvalCases(next);
    saveRagEvalCases(next);
  };

  const handleSaveMessageToEval = (m: RagMessage) => {
    const question = (m.queryContext || '').trim();
    if (!question) return;
    const extractedTerms = Array.from(
      new Set(
        (m.sources ?? [])
          .flatMap((s) => s.matchedTerms ?? [])
          .map((t) => t.trim().toLowerCase())
          .filter((t) => t.length >= 2)
      )
    ).slice(0, 6);
    handleEvalCasesChange([
      {
        id: crypto.randomUUID(),
        question,
        expectedTerms: extractedTerms,
      },
      ...evalCases.filter((c) => c.question.toLowerCase() !== question.toLowerCase()),
    ]);
    setSavedEvalId(m.id);
    window.setTimeout(() => setSavedEvalId((prev) => (prev === m.id ? null : prev)), 2000);
  };

  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [pendingImageUrl, setPendingImageUrl] = useState('');
  const [imageConsent, setImageConsent] = useState(false);

  const [drawerState, setDrawerState] = useState<{
    open: boolean;
    query: string;
    answer?: string;
    sources: RankedRagChunk[];
    sourceId: number | null;
  }>({ open: false, query: '', answer: undefined, sources: [], sourceId: null });

  // Hydrate saved local IndexedDB library & chat history once on mount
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
      const savedThreads = loadRagThreads();
      threadsHydratedRef.current = true;
      if (savedThreads.length > 0) {
        setThreads(savedThreads);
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
    if (!threadsHydratedRef.current) return;
    saveRagThreads(threads);
  }, [threads]);

  const setThreadMessages = (updater: RagMessage[] | ((prev: RagMessage[]) => RagMessage[])) => {
    setMessages((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (threadsHydratedRef.current && next.length > 0) {
        const firstUser = next.find((m) => m.role === 'user')?.content || 'New conversation';
        const title = firstUser.slice(0, 48).trim() || 'New conversation';
        const now = Date.now();
        const targetId = activeThreadIdRef.current ?? crypto.randomUUID();
        if (!activeThreadIdRef.current) {
          activeThreadIdRef.current = targetId;
          queueMicrotask(() => setActiveThreadId(targetId));
        }
        const compactMsgs = next.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          queryContext: m.queryContext,
          badge: m.badge,
          sources: m.sources?.slice(0, 5).map((s) => ({
            id: s.id,
            label: s.label,
            heading: s.heading,
            text: s.text.slice(0, 900),
            score: s.score,
            matchedTerms: s.matchedTerms.slice(0, 10),
          })),
          suggestions: m.suggestions,
          feedback: m.feedback,
          lowConfidence: m.lowConfidence,
        }));
        queueMicrotask(() => {
          setThreads((prevThreads) => {
            const idx = prevThreads.findIndex((t) => t.id === targetId);
            if (idx >= 0) {
              const updated = [...prevThreads];
              updated[idx] = { ...updated[idx], title, updatedAt: now, messages: compactMsgs };
              return updated.sort((a, b) => b.updatedAt - a.updatedAt);
            }
            return [
              {
                id: targetId,
                workspace: activeWorkspace,
                title,
                updatedAt: now,
                messages: compactMsgs,
              },
              ...prevThreads,
            ].slice(0, 25);
          });
        });
      }
      return next;
    });
  };

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const workspaceDocs = useMemo(
    () => docs.filter((d) => (d.workspace || 'Default') === activeWorkspace),
    [docs, activeWorkspace]
  );
  const workspaceThreads = useMemo(
    () => threads.filter((t) => t.workspace === activeWorkspace),
    [threads, activeWorkspace]
  );
  const enabledDocs = useMemo(() => workspaceDocs.filter((d) => d.enabled), [workspaceDocs]);

  const { chunks, truncatedNote } = useMemo<{ chunks: RagChunk[]; truncatedNote: string }>(() => {
    const out: RagChunk[] = [];
    for (const doc of enabledDocs) {
      const local = chunkKnowledgeText(doc.text, 620, MAX_TOTAL_CHUNKS);
      for (const ch of local) {
        if (out.length >= MAX_TOTAL_CHUNKS) {
          return {
            chunks: out,
            truncatedNote: `Indexed first ${MAX_TOTAL_CHUNKS} chunks — content beyond ~${Math.round(
              out.reduce((s, c) => s + c.text.length, 0) / 1000
            )}k chars was omitted. Split large files for full coverage.`,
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

  const resetVectors = () => {
    vectorsMapRef.current = new Map();
    setIndexedVectorCount(0);
    setVectorsPartial(false);
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    setLoading(false);
    activeThreadIdRef.current = null;
    setActiveThreadId(null);
    setMessages([]);
    setError('');
    setActiveTab('chat');
    setMobilePanel('chat');
  };

  const handleSelectThread = (threadId: string) => {
    const found = threads.find((t) => t.id === threadId);
    if (!found) return;
    abortRef.current?.abort();
    setLoading(false);
    activeThreadIdRef.current = found.id;
    setActiveThreadId(found.id);
    setMessages(found.messages);
    setError('');
    setActiveTab('chat');
    setMobilePanel('chat');
  };

  const handleDeleteThread = (threadId: string) => {
    setThreads((prev) => prev.filter((t) => t.id !== threadId));
    if (activeThreadId === threadId) {
      activeThreadIdRef.current = null;
      setActiveThreadId(null);
      setMessages([]);
    }
  };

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
      setError('Please confirm AI processing consent below before indexing vectors.');
      return vectorsMapRef.current;
    }
    setError('');
    setIndexingVectors(true);
    try {
      const { vectorsById, isPartial, error: vecError } = await ensureChunkVectors(chunks);
      vectorsMapRef.current = vectorsById;
      setIndexedVectorCount(vectorsById.size);
      setVectorsPartial(isPartial);
      if (vecError) setError(vecError);
      return vectorsById;
    } finally {
      setIndexingVectors(false);
    }
  };

  const handleImportFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    for (const file of Array.from(fileList)) {
      const lower = file.name.toLowerCase();
      const isLocal = /\.(txt|md|csv)$/i.test(lower);
      const isOffice = /\.(xlsx|docx|pdf)$/i.test(lower);
      const isImage = /\.(png|jpe?g|webp)$/i.test(lower) || file.type.startsWith('image/');

      if (isLocal) {
        if (file.size > 500 * 1024) {
          setError(`${file.name} exceeds 500 KB for local text import.`);
          continue;
        }
        addDocument(file.name, lower.split('.').pop() || 'txt', await file.text());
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
      setError('Sign in to extract text from images.');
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

  const openCitation = (
    query: string,
    sources: RankedRagChunk[],
    sourceId: number | null,
    answer?: string
  ) => {
    setDrawerState({
      open: true,
      query,
      answer,
      sources,
      sourceId: sourceId ?? sources[0]?.id ?? null,
    });
  };

  const stopGenerating = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  };

  const submitQuestion = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q || loading) return;
    setError('');
    if (!activeThreadIdRef.current) {
      const tid = crypto.randomUUID();
      activeThreadIdRef.current = tid;
      setActiveThreadId(tid);
    }

    const greeting = getGreetingKind(q);
    if (greeting) {
      const reply =
        greeting === 'thanks'
          ? 'You are welcome! Ask anything else from your library whenever you are ready.'
          : greeting === 'bye'
            ? 'Happy to help anytime. Your sources and chat history stay saved in this browser.'
            : enabledDocs.length > 0
              ? `Hi! ${enabledDocs.length} doc${enabledDocs.length === 1 ? '' : 's'} (${chunks.length} chunks) active. Ask a question or pick one below:`
              : 'Hi! Load the sample docs or upload a file on the left to begin.';
      setThreadMessages((prev) => [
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
      setError('Enable or add at least one source in your Knowledge Base first.');
      return;
    }

    // Pre-flight checks BEFORE appending a stranded user message bubble
    if (useAi && !profile) {
      setError(
        'Sign in to use Smart AI synthesis, or switch to Local Only for instant passage search.'
      );
      return;
    }
    if (useAi && !consent) {
      setError('Please check the AI processing consent box above the composer to run Smart AI.');
      return;
    }

    const userHistory = messages.filter((m) => m.role === 'user').map((m) => m.content);
    const { rewritten, didRewrite } = rewriteFollowUpQuery(q, userHistory);
    setThreadMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'user', content: q }]);
    setQuestion('');

    if (isAnalyticalQuestion(q)) {
      const tableDoc = enabledDocs.find((d) => computeTableAnalytics(d.text) !== null);
      const report = tableDoc ? computeTableAnalytics(tableDoc.text) : null;
      if (tableDoc && report) {
        setThreadMessages((prev) => [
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

    const retrieval = runAgenticRetrieval(chunks, rewritten, {
      topK: 8,
      maxHops: 3,
      useContextual: true,
    });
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
      setThreadMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content:
            'No exact passage matched that phrase in Local Only mode. Switch to **Smart AI** in the header for natural-language synthesis, or try a suggested question:',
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
        ? 'Hybrid Search'
        : retrieval.mode === 'overview'
          ? 'Whole-Doc Overview'
          : retrieval.mode === 'hybrid'
            ? 'Hybrid Match'
            : retrieval.mode === 'fuzzy'
              ? 'Fuzzy Match'
              : retrieval.mode === 'entity'
                ? 'Smart Field Match'
                : 'Passage Match';
      setThreadMessages((prev) => [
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

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    const assistantId = crypto.randomUUID();
    const aiBadge = rrfUsed
      ? 'Smart AI · Hybrid'
      : retrieval.mode === 'overview'
        ? 'AI Overview'
        : 'AI Grounded Answer';

    const parentById = new Map(hierarchicalChunks.map((h) => [h.id, h.parentText]));
    const llmChunks = candidates.map(({ id, label, text }) => {
      const expanded = (parentById.get(id) || text).slice(0, 1180);
      const scanned = scanForPromptInjection(expanded).sanitizedText;
      return { id, label, text: redactPiiText(scanned).redactedText };
    });

    const historyTurns = messages
      .filter(
        (m) =>
          m.content.trim() &&
          m.badge !== 'Error' &&
          m.badge !== 'Stopped' &&
          m.badge !== 'No Direct Match'
      )
      .slice(-4)
      .map((m) => ({
        role: m.role,
        content: redactPiiText(m.content).redactedText.slice(0, 420),
      }));

    try {
      const res = await fetch('/api/tools/rag-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          question: redactPiiText(q).redactedText,
          chunks: llmChunks,
          history: historyTurns.length > 0 ? historyTurns : undefined,
          consent: true,
          stream: true,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('text/event-stream') && res.body) {
        setThreadMessages((prev) => [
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
                setThreadMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, content: nextContent } : m))
                );
              }
              if (evt.verification) serverVerification = evt.verification;
              if (evt.truncated) {
                setError('Response was interrupted before finishing. Showing partial output.');
              }
            } catch {
              // Skip incomplete SSE frame
            }
          }
        }
        const finalText = streamedParts.join('');
        if (!finalText.trim()) {
          setThreadMessages((prev) =>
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
          setThreadMessages((prev) =>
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
        setError(data?.error || 'AI answer unavailable. Showing top source passage instead.');
        setThreadMessages((prev) => [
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

      const verification =
        data.verification ??
        verifyAnswerCitations(
          data.answer,
          candidates.map((c) => ({ id: c.id, text: parentById.get(c.id) || c.text }))
        );
      setThreadMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: 'assistant',
          content: data.answer || '',
          queryContext: q,
          badge: aiBadge,
          sources: candidates,
          verification,
          lowConfidence: verification.status === 'warning',
        },
      ]);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setThreadMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  badge: 'Stopped',
                  lowConfidence: true,
                  content: m.content || 'Generation stopped.',
                }
              : m
          )
        );
        return;
      }
      setError('Connection error while querying the RAG assistant.');
      setThreadMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: 'assistant',
          content: 'Could not reach the assistant right now. Use Retry to try again.',
          queryContext: q,
          badge: 'Error',
          lowConfidence: true,
        },
      ]);
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  const statusPill =
    enabledDocs.length === 0
      ? 'No active docs'
      : `${enabledDocs.length} doc${enabledDocs.length === 1 ? '' : 's'} · ${chunks.length} chunks`;

  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const showFooterSuggestions =
    messages.length > 0 &&
    starterQuestions.length > 0 &&
    !(lastAssistantMsg?.suggestions && lastAssistantMsg.suggestions.length > 0);

  return (
    <>
      <div className="space-y-3">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-amber-300/60 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-200 text-xs flex items-center justify-between gap-2"
          >
            <span className="inline-flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </span>
            <button
              type="button"
              onClick={() => setError('')}
              className="text-[11px] font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {truncatedNote && (
          <div
            role="status"
            className="p-3 rounded-xl border border-cyan-300/50 bg-cyan-50/80 text-[#07212B] dark:border-[#22D3EE]/30 dark:bg-[#22D3EE]/10 dark:text-[#CBEBF2] text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-cyan-700 dark:text-[#67E8F9]" />
            <span>{truncatedNote}</span>
          </div>
        )}

        {/* Mobile View Switcher */}
        <div
          role="tablist"
          aria-label="RAG workspace view"
          className="lg:hidden grid grid-cols-4 gap-1 p-1 rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E]"
        >
          {(
            [
              { id: 'sources', label: `Library (${workspaceDocs.length})` },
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
                if (t.id !== 'sources') setActiveTab(t.id);
              }}
              className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                mobilePanel === t.id
                  ? 'bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D]'
                  : 'text-[#385763] dark:text-[#9CBCC7]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Clean 2-Pane Split: Compact Rail (4) + Unified Studio Stage (8) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div
            data-rag-sources
            className={`${mobilePanel === 'sources' ? 'block' : 'hidden'} lg:block lg:col-span-4`}
          >
            <RagSourceLibrary
              workspaces={workspaces}
              activeWorkspace={activeWorkspace}
              onSelectWorkspace={(ws) => {
                abortRef.current?.abort();
                setLoading(false);
                setActiveWorkspace(ws);
                activeThreadIdRef.current = null;
                setActiveThreadId(null);
                setMessages([]);
                resetVectors();
              }}
              onCreateWorkspace={(name) => {
                abortRef.current?.abort();
                setLoading(false);
                setWorkspaces((prev) => (prev.includes(name) ? prev : [...prev, name]));
                setActiveWorkspace(name);
                activeThreadIdRef.current = null;
                setActiveThreadId(null);
                setMessages([]);
                resetVectors();
              }}
              docs={workspaceDocs}
              totalChunks={chunks.length}
              importing={importing}
              importingUrl={importingUrl}
              onImportFiles={(files) => void handleImportFiles(files)}
              onImportUrl={handleImportUrl}
              onToggleDoc={(id) => {
                resetVectors();
                setDocs((prev) =>
                  prev.map((d) => (d.id === id ? { ...d, enabled: !d.enabled } : d))
                );
              }}
              onRemoveDoc={(id) => {
                resetVectors();
                setDocs((prev) => prev.filter((d) => d.id !== id));
              }}
              onClearAll={() => {
                const remaining = docs.filter(
                  (d) => (d.workspace || 'Default') !== activeWorkspace
                );
                setDocs(remaining);
                handleNewChat();
                resetVectors();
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
              threads={workspaceThreads}
              activeThreadId={activeThreadId}
              onSelectThread={handleSelectThread}
              onNewChat={handleNewChat}
              onDeleteThread={handleDeleteThread}
            />
          </div>

          <section
            className={`${
              mobilePanel === 'sources' ? 'hidden' : 'flex'
            } lg:flex lg:col-span-8 flex-col rounded-2xl border border-[#07212B]/10 bg-white dark:border-white/10 dark:bg-[#0B232E] overflow-hidden lg:h-[calc(100vh-12rem)] lg:min-h-[600px] lg:max-h-[780px]`}
          >
            {/* Single Unified Console Header */}
            <header className="px-3.5 py-2.5 border-b border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-[#081E27] flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
              <div className="flex items-center gap-2 min-w-0 shrink-0">
                <div className="hidden sm:flex items-center gap-1.5">
                  <StudioMark kind="rag" className="w-4 h-4" />
                  <span className="text-xs font-bold text-[#0F172A] dark:text-[#ECF6F9] whitespace-nowrap">
                    RAG Console
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200 whitespace-nowrap shrink-0">
                  {statusPill}
                </span>
              </div>

              <div className="hidden lg:flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-200/70 dark:bg-[#0F2D3A] shrink-0">
                {(
                  [
                    { id: 'chat', label: 'Chat' },
                    { id: 'eval', label: 'Eval' },
                    { id: 'deploy', label: 'Deploy' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setMobilePanel(tab.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-white text-[#07212B] shadow-sm dark:bg-[#143947] dark:text-[#ECF6F9]'
                        : 'text-slate-600 hover:text-slate-900 dark:text-[#9CBCC7] dark:hover:text-[#ECF6F9]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div
                  role="group"
                  aria-label="Answer mode"
                  className="inline-flex rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0F2D3A] p-0.5 text-[11px] font-semibold"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setUseAi(false);
                      setUseVectors(false);
                      setError('');
                    }}
                    className={`px-2 py-1 rounded-lg inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                      !useAi
                        ? 'bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D]'
                        : 'text-slate-600 dark:text-[#9CBCC7]'
                    }`}
                  >
                    <Cpu className="w-3 h-3" />
                    Local
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUseAi(true);
                      setUseVectors(true);
                    }}
                    className={`px-2 py-1 rounded-lg inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                      useAi
                        ? 'bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D]'
                        : 'text-slate-600 dark:text-[#9CBCC7]'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    Smart AI
                  </button>
                </div>

                {useAi && chunks.length > 0 && (
                  <button
                    type="button"
                    disabled={indexingVectors}
                    onClick={() => void handleBuildVectorIndex()}
                    title={
                      vectorsPartial
                        ? 'Vector indexing stopped partway (rate limit/error). Click to retry remaining chunks.'
                        : 'Build or refresh semantic search vectors'
                    }
                    className={`hidden sm:inline-flex text-[10px] font-mono px-2 py-1.5 rounded-lg border disabled:opacity-50 whitespace-nowrap shrink-0 ${
                      vectorsPartial
                        ? 'border-amber-300/70 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200'
                        : 'border-cyan-300/60 bg-cyan-50 text-cyan-800 dark:border-[#22D3EE]/35 dark:bg-[#22D3EE]/12 dark:text-[#67E8F9]'
                    }`}
                  >
                    {indexingVectors
                      ? 'Indexing…'
                      : vectorsPartial
                        ? `Partial ${indexedVectorCount}/${chunks.length}`
                        : indexedVectorCount >= chunks.length
                          ? `Idx ${indexedVectorCount}/${chunks.length}`
                          : `Index ${indexedVectorCount}/${chunks.length}`}
                  </button>
                )}
              </div>
            </header>

            {activeTab === 'eval' ? (
              <div className="flex-1 overflow-y-auto">
                <RagEvalPanel
                  chunks={chunks}
                  cases={evalCases}
                  onCasesChange={handleEvalCasesChange}
                />
              </div>
            ) : activeTab === 'deploy' ? (
              <div className="flex-1 overflow-y-auto">
                <RagDeployPanel
                  workspaceName={activeWorkspace}
                  docCount={enabledDocs.length}
                  chunks={chunks}
                  consent={consent}
                />
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col">
                <RagFeedbackExportBar
                  messages={messages}
                  sourceNames={enabledDocs.map((d) => d.name)}
                  onError={setError}
                />

                {/* Full-height scrollable thread */}
                <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
                  {messages.length === 0 ? (
                    <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center space-y-3 py-8">
                      <div className="w-12 h-12 rounded-2xl border border-cyan-200 bg-cyan-50 dark:border-[#22D3EE]/30 dark:bg-[#102F3D] flex items-center justify-center">
                        <StudioMark kind="rag" className="w-6 h-6" />
                      </div>
                      <h3 className="text-base font-bold text-[#0F172A] dark:text-[#ECF6F9]">
                        Ask your knowledge base
                      </h3>
                      <p className="text-xs text-[#475569] dark:text-[#9CBCC7] max-w-sm leading-relaxed">
                        {enabledDocs.length === 0
                          ? 'Upload PDF, Excel, Word, CSV, Markdown, or URL sources on the left to start grounded Q&A.'
                          : 'Ask a question below or pick a starter prompt extracted from your active sources.'}
                      </p>

                      {enabledDocs.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => setMobilePanel('sources')}
                          className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[#07212B] px-4 py-2 text-xs font-semibold text-white dark:bg-[#22D3EE] dark:text-[#06161D]"
                        >
                          Add sources
                        </button>
                      ) : (
                        <div className="flex flex-wrap justify-center gap-2 pt-2 max-w-lg">
                          {starterQuestions.slice(0, 4).map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => void submitQuestion(s)}
                              className="text-[11px] font-medium px-3 py-1.5 rounded-full border border-cyan-200 bg-cyan-50 text-cyan-800 hover:border-cyan-400 dark:border-[#22D3EE]/30 dark:bg-[#102F3D] dark:text-[#67E8F9] dark:hover:border-[#22D3EE]/60 transition-colors"
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="w-full max-w-sm pt-2">
                        <AuthStatusNotice
                          loading={authLoading}
                          signedIn={Boolean(profile)}
                          nextHref="/tools/rag-sandbox"
                          description="Sign in to enable Smart AI answers and vector indexing."
                        />
                      </div>
                    </div>
                  ) : (
                    messages.map((m) =>
                      m.role === 'user' ? (
                        <div key={m.id} className="flex justify-end">
                          <div className="max-w-[82%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-xs sm:text-sm font-medium bg-[#07212B] text-white dark:bg-[#154252] dark:text-[#ECF6F9] dark:border dark:border-[#22D3EE]/25">
                            {m.content}
                          </div>
                        </div>
                      ) : (
                        <div key={m.id} className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#102F3D] flex items-center justify-center shrink-0 mt-0.5">
                            <StudioMark kind="rag" className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-[#0F2D3A] p-4 space-y-3">
                              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-white/10">
                                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-cyan-700 dark:text-[#67E8F9]">
                                  <Sparkles className="w-3 h-3" />
                                  {m.badge || 'Grounded Answer'}
                                </span>
                                <div className="flex items-center gap-1">
                                  {(m.badge === 'Error' || m.badge === 'Stopped') &&
                                    m.queryContext && (
                                      <button
                                        type="button"
                                        onClick={() => void submitQuestion(m.queryContext!)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-cyan-700 hover:bg-cyan-50 dark:text-[#67E8F9] dark:hover:bg-[#22D3EE]/15"
                                      >
                                        <RotateCcw className="w-3 h-3" />
                                        Retry
                                      </button>
                                    )}
                                  <button
                                    type="button"
                                    aria-label="Helpful answer"
                                    onClick={() =>
                                      setThreadMessages((prev) =>
                                        prev.map((x) =>
                                          x.id === m.id ? { ...x, feedback: 'up' } : x
                                        )
                                      )
                                    }
                                    className={`p-1 rounded-md transition-colors ${
                                      m.feedback === 'up'
                                        ? 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-500/15'
                                        : 'text-[#475569] dark:text-[#9CBCC7] hover:text-[#0F172A] dark:hover:text-[#ECF6F9]'
                                    }`}
                                  >
                                    <ThumbsUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Needs improvement"
                                    onClick={() =>
                                      setThreadMessages((prev) =>
                                        prev.map((x) =>
                                          x.id === m.id ? { ...x, feedback: 'down' } : x
                                        )
                                      )
                                    }
                                    className={`p-1 rounded-md transition-colors ${
                                      m.feedback === 'down'
                                        ? 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-500/15'
                                        : 'text-[#475569] dark:text-[#9CBCC7] hover:text-[#0F172A] dark:hover:text-[#ECF6F9]'
                                    }`}
                                  >
                                    <ThumbsDown className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Copy answer"
                                    onClick={() => {
                                      void navigator.clipboard
                                        .writeText(m.content)
                                        .then(() => {
                                          setCopiedId(m.id);
                                          window.setTimeout(
                                            () =>
                                              setCopiedId((prev) => (prev === m.id ? null : prev)),
                                            1500
                                          );
                                        })
                                        .catch(() =>
                                          setError('Could not copy answer to clipboard.')
                                        );
                                    }}
                                    className="p-1 rounded-md text-[#475569] dark:text-[#9CBCC7] hover:text-[#0F172A] dark:hover:text-[#ECF6F9]"
                                  >
                                    {copiedId === m.id ? (
                                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-300" />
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
                                    openCitation(
                                      m.queryContext || '',
                                      m.sources || [],
                                      srcId,
                                      m.content
                                    )
                                  }
                                />
                              ) : (
                                <p className="text-xs text-[#475569] dark:text-[#9CBCC7] inline-flex items-center gap-2">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-700 dark:text-[#22D3EE]" />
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
                                      className="text-[11px] font-medium px-3 py-1 rounded-full border border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-[#22D3EE]/30 dark:bg-[#102F3D] dark:text-[#67E8F9] transition-colors"
                                    >
                                      {s}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {m.verification && (
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-medium ${
                                    m.verification.status === 'verified'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200'
                                      : m.verification.status === 'partial'
                                        ? 'border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-[#22D3EE]/30 dark:bg-[#22D3EE]/15 dark:text-[#67E8F9]'
                                        : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200'
                                  }`}
                                >
                                  <ShieldCheck className="w-3 h-3" />
                                  {m.verification.status === 'verified'
                                    ? `Verified (${m.verification.faithfulnessScore}%)`
                                    : m.verification.status === 'partial'
                                      ? `Partial (${m.verification.faithfulnessScore}%)`
                                      : `Review (${m.verification.faithfulnessScore}%)`}
                                </span>
                              )}
                              {m.sources && m.sources.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCitation(
                                      m.queryContext || '',
                                      m.sources || [],
                                      null,
                                      m.content
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#475569] hover:text-cyan-800 dark:text-[#9CBCC7] dark:hover:text-[#67E8F9] transition-colors"
                                >
                                  <FileText className="w-3 h-3 text-cyan-700 dark:text-[#22D3EE]" />
                                  Inspect {m.sources.length} source
                                  {m.sources.length === 1 ? '' : 's'}
                                </button>
                              )}
                              {m.queryContext && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveMessageToEval(m)}
                                  className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-[#475569] hover:border-cyan-300 hover:text-cyan-800 dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#9CBCC7] dark:hover:border-[#22D3EE]/40 dark:hover:text-[#67E8F9] transition-colors"
                                >
                                  {savedEvalId === m.id ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-500" />
                                      Saved to Eval
                                    </>
                                  ) : (
                                    'Save to Eval'
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    )
                  )}
                  <div ref={threadEndRef} />
                </div>

                {/* Sticky Bottom Composer with Clean Consent & Suggestions */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitQuestion(question);
                  }}
                  className="p-3.5 border-t border-slate-200 bg-slate-50/90 dark:border-white/10 dark:bg-[#081E27] space-y-2.5 shrink-0"
                >
                  {useAi && !consent && (
                    <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-300/60 bg-amber-50 text-amber-900 dark:border-amber-400/35 dark:bg-amber-500/12 dark:text-amber-200 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consent}
                        onChange={(e) => {
                          setConsent(e.target.checked);
                          if (e.target.checked) setError('');
                        }}
                        className="rounded border-amber-400 text-cyan-600 shrink-0"
                      />
                      <span>
                        Confirm cloud AI processing for relevant excerpts &amp; questions (required
                        for Smart AI). Avoid confidential secrets.
                      </span>
                    </label>
                  )}

                  {showFooterSuggestions && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#64748B] dark:text-[#8FB0BC] shrink-0 mr-0.5">
                        Try:
                      </span>
                      {starterQuestions.slice(0, 3).map((s) => (
                        <button
                          key={s}
                          type="button"
                          disabled={loading}
                          onClick={() => void submitQuestion(s)}
                          className="text-[11px] font-medium px-2.5 py-1 rounded-full border border-slate-200 bg-white hover:border-cyan-400 text-[#334155] dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#CBE0E7] dark:hover:border-[#22D3EE]/50 whitespace-nowrap shrink-0 disabled:opacity-45 transition-colors"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      id="rag-question-input"
                      name="rag-question-input"
                      type="text"
                      placeholder={
                        useAi
                          ? 'Ask a natural-language question about your docs…'
                          : 'Search your active docs (Local Only)…'
                      }
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      className="ent-input flex-1 px-4 py-2.5 rounded-xl text-sm text-[#0F172A] dark:text-[#ECF6F9]"
                    />
                    {loading ? (
                      <button
                        type="button"
                        onClick={stopGenerating}
                        className="px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-400/35 dark:bg-rose-500/20 dark:text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        Stop
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={!question.trim()}
                        className="px-5 py-2.5 rounded-xl bg-[#07212B] hover:bg-[#0A3140] text-white dark:bg-[#22D3EE] dark:text-[#06161D] dark:hover:bg-[#67E8F9] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Ask
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}
          </section>
        </div>
      </div>

      <RagCitationDrawer
        open={drawerState.open}
        query={drawerState.query}
        answer={drawerState.answer}
        sources={drawerState.sources}
        selectedSourceId={drawerState.sourceId}
        onSelectSource={(id) => setDrawerState((prev) => ({ ...prev, sourceId: id }))}
        onClose={() => setDrawerState((prev) => ({ ...prev, open: false }))}
      />
    </>
  );
}
