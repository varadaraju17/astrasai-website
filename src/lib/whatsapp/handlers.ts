import { FieldValue } from 'firebase-admin/firestore';
import { verifyAnswerCitations } from '@/lib/agent/rag/citationVerifier';
import { searchFirestoreVectors } from '@/lib/agent/rag/firestoreVectorStore';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import { l2Normalize } from '@/lib/agent/rag/rrf';
import { EMBEDDING_DIM, EMBEDDING_MODEL_ID } from '@/lib/agent/rag/vectorStore';
import { auditInvoiceLineItems, extractLineItemsFromCsv } from '@/lib/agent/skills/invoiceAudit';
import { fetchReferenceSummary } from '@/lib/demo/referenceExtractor';
import { normalizeReferenceUrl } from '@/lib/demo/urlSafety';
import { getAdminDb } from '@/lib/firebase/admin';
import { reserveProviderCall } from '@/lib/security/providerBudget';
import { downloadWhatsAppMedia, type ParsedWhatsAppMessage } from '@/lib/whatsapp/client';

const SITE_ORIGIN = 'https://astrasai.in';

const GREETING_RE =
  /^(?:h+i+|hello+|hey+|heya+|namaste|menu|start|help|services?|options?)[!.,?]*$/i;

const LEAD_INTENT_RE =
  /\b(?:quote|pricing|price|cost|hire|project|book|call|demo\s+call|interested|contact\s+me|budget)\b/i;

export function parseDemoCommand(text: string): { businessName: string; url?: string } | null {
  const match = /^(?:demo|preview|website)\s+(.+)$/i.exec(text.trim());
  if (!match) return null;
  const rest = match[1].trim();
  const urlMatch = rest.match(/https?:\/\/\S+/i);
  const url = urlMatch ? urlMatch[0] : undefined;
  const businessName = rest.replace(/https?:\/\/\S+/i, '').trim().slice(0, 80);
  if (!businessName && !url) return null;
  return { businessName: businessName || 'Your Business', url };
}

export function buildWelcomeMenu(name: string): string {
  const first = name.split(' ')[0] || 'there';
  return [
    `Hi ${first}! Welcome to *Astras AI* 👋`,
    '',
    'Try any of these right here:',
    '• Ask any question about our services, timelines, or pricing',
    '• Text *demo YourBusiness https://yoursite.com* for a custom website preview brief',
    '• Send a *voice note* for an instant transcript & action summary',
    '• Send a *receipt or invoice photo* for an instant spend audit',
  ].join('\n');
}

async function saveWhatsAppLead(params: {
  from: string;
  name: string;
  summary: string;
}): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  const workspaceId = process.env.WHATSAPP_DEFAULT_WORKSPACE_ID?.trim() || 'whatsapp-inbound';
  await db
    .collection('rag_leads')
    .add({
      userId: 'system-whatsapp',
      workspaceId,
      widgetId: 'whatsapp-cloud',
      name: params.name.slice(0, 80),
      email: '',
      phone: params.from,
      summary: params.summary.slice(0, 500),
      createdAt: FieldValue.serverTimestamp(),
    })
    .catch(() => {});
}

async function handleDemoCommand(msg: ParsedWhatsAppMessage, cmd: { businessName: string; url?: string }): Promise<string> {
  let brandDetails = '';
  if (cmd.url) {
    const parsed = normalizeReferenceUrl(cmd.url);
    if (!parsed.invalid && parsed.url) {
      const ref = await fetchReferenceSummary(parsed.url).catch(() => ({ summary: null, note: '' }));
      if (ref.summary) {
        const colors = ref.summary.colorHints.slice(0, 3).join(', ');
        brandDetails = [
          ref.summary.title ? `Site Title: ${ref.summary.title}` : '',
          colors ? `Detected Brand Colors: ${colors}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      }
    }
  }

  await saveWhatsAppLead({
    from: msg.from,
    name: msg.profileName,
    summary: `Demo request: ${cmd.businessName}${cmd.url ? ` (${cmd.url})` : ''}`,
  });

  return [
    `*Custom Website Preview Ready to Generate!*`,
    `Business: *${cmd.businessName}*`,
    brandDetails,
    '',
    `Open your live interactive preview builder:`,
    `${SITE_ORIGIN}/demo-preview`,
    '',
    'Our team also logged your request and can share a tailored mockup if you reply with your industry & preferred style.',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

async function handleRagQuestion(msg: ParsedWhatsAppMessage, text: string): Promise<string> {
  const workspaceId = process.env.WHATSAPP_DEFAULT_WORKSPACE_ID?.trim() || '';
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const safeQuestion = redactPiiText(text).redactedText;

  if (LEAD_INTENT_RE.test(text)) {
    await saveWhatsAppLead({
      from: msg.from,
      name: msg.profileName,
      summary: `Inquiry: ${safeQuestion.slice(0, 240)}`,
    });
  }

  if (!workspaceId || !geminiKey || geminiKey === 'your_gemini_api_key_here') {
    return [
      'Thanks for reaching out to *Astras AI*!',
      'Standard AI websites launch in 2–4 weeks. Share your business type, goal, or website URL and our team will reply with a tailored plan.',
      '',
      `Explore our live tools: ${SITE_ORIGIN}/tools`,
    ].join('\n');
  }

  const budget = await reserveProviderCall('gemini');
  if (!budget.ok) {
    return 'We are handling high volume right now. Please share your email or try again in a minute — our team also saved your note!';
  }

  try {
    const embRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL_ID}:embedContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          model: `models/${EMBEDDING_MODEL_ID}`,
          taskType: 'RETRIEVAL_QUERY',
          outputDimensionality: EMBEDDING_DIM,
          content: { parts: [{ text: safeQuestion }] },
        }),
        signal: AbortSignal.timeout(10_000),
      }
    );
    const embData = (await embRes.json().catch(() => null)) as {
      embedding?: { values?: number[] };
    } | null;
    const rawVec = embData?.embedding?.values;
    if (!embRes.ok || !rawVec || rawVec.length !== EMBEDDING_DIM) {
      return 'Thanks for your message! Our team received your inquiry and will follow up shortly.';
    }

    const search = await searchFirestoreVectors({
      workspaceId,
      queryVector: l2Normalize(rawVec),
      aclTag: 'public',
      topK: 4,
    });

    if (search.needsIndex || search.hits.length === 0 || (search.hits[0]?.score ?? 0) < 35) {
      await saveWhatsAppLead({
        from: msg.from,
        name: msg.profileName,
        summary: `Unanswered FAQ: ${safeQuestion.slice(0, 240)}`,
      });
      return 'I logged your question for our team so a specialist can reply with the exact details. Meanwhile, try *menu* to explore our instant tools!';
    }

    const contextBlock = search.hits.map((h) => `[Source #${h.id}]\n${h.text}`).join('\n\n');
    const ansRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: 'You are the Astras AI WhatsApp assistant. Answer concisely in plain WhatsApp-friendly text strictly using the provided Sources. Do not invent prices or guarantees. End with a brief helpful next step when appropriate.',
              },
            ],
          },
          contents: [
            { role: 'user', parts: [{ text: `Sources:\n${contextBlock}\n\nQuestion: ${safeQuestion}` }] },
          ],
          generationConfig: { maxOutputTokens: 320, temperature: 0.15 },
        }),
        signal: AbortSignal.timeout(12_000),
      }
    );
    const ansData = (await ansRes.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    } | null;
    const answer =
      ansData?.candidates?.[0]?.content?.parts
        ?.map((p) => (typeof p.text === 'string' ? p.text : ''))
        .join('')
        .trim() || '';
    if (!answer) {
      return 'Thanks for asking! Our team will follow up with you shortly.';
    }
    const check = verifyAnswerCitations(
      answer,
      search.hits.map((h) => ({ id: h.id, text: h.text }))
    );
    if (check.status === 'warning') {
      await saveWhatsAppLead({
        from: msg.from,
        name: msg.profileName,
        summary: `Needs review: ${safeQuestion.slice(0, 200)}`,
      });
    }
    return answer;
  } catch {
    return 'Thanks for messaging Astras AI! Please try again in a moment.';
  }
}

async function handleVoiceNote(msg: ParsedWhatsAppMessage): Promise<string> {
  if (!msg.mediaId) return 'Could not read that voice note. Please try sending a shorter clip.';
  const groqKey = process.env.GROQ_API_KEY?.trim() || '';
  if (!groqKey || groqKey === 'your_groq_api_key_here') {
    return 'Voice note transcription is currently unavailable. Please send a text message instead.';
  }

  const downloaded = await downloadWhatsAppMedia(msg.mediaId);
  if (!downloaded.ok) {
    return downloaded.reason === 'file_too_large'
      ? 'That voice note is too large (max 3.5 MB). Please send a shorter clip.'
      : 'Could not download that voice note right now. Please try again.';
  }

  const budget = await reserveProviderCall('groq');
  if (!budget.ok) {
    return 'Voice processing is temporarily busy. Please try again in a minute.';
  }

  try {
    const ext = downloaded.mimeType.includes('mpeg') ? 'mp3' : 'ogg';
    const formData = new FormData();
    formData.append(
      'file',
      new Blob([new Uint8Array(downloaded.bytes)], { type: downloaded.mimeType }),
      `voice-note.${ext}`
    );
    formData.append('model', 'whisper-large-v3-turbo');

    const sttRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqKey}` },
      body: formData,
      signal: AbortSignal.timeout(15_000),
    });
    const sttData = (await sttRes.json().catch(() => null)) as { text?: string } | null;
    const transcript = sttData?.text?.trim() || '';
    if (!sttRes.ok || !transcript) {
      return 'Could not transcribe that voice note clearly. Try speaking closer to the mic.';
    }

    // Concise summary when Gemini is available
    const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
    let summary = '';
    if (geminiKey && geminiKey !== 'your_gemini_api_key_here') {
      const sumBudget = await reserveProviderCall('gemini');
      if (sumBudget.ok) {
        const sumRes = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Summarize this transcript in 2–3 short WhatsApp bullet points (key point + action items):\n\n${transcript.slice(0, 3000)}`,
                    },
                  ],
                },
              ],
              generationConfig: { maxOutputTokens: 200, temperature: 0.2 },
            }),
            signal: AbortSignal.timeout(10_000),
          }
        );
        const sumData = (await sumRes.json().catch(() => null)) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        } | null;
        summary =
          sumData?.candidates?.[0]?.content?.parts
            ?.map((p) => (typeof p.text === 'string' ? p.text : ''))
            .join('')
            .trim() || '';
      }
    }

    return [
      '*Voice Note Transcript*',
      transcript.slice(0, 1200),
      summary ? `\n*Summary*\n${summary}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  } catch {
    return 'Voice note processing timed out. Please send a shorter clip.';
  }
}

async function handleReceiptImage(msg: ParsedWhatsAppMessage): Promise<string> {
  if (!msg.mediaId) return 'Could not read that image. Please send a clear photo of the receipt or invoice.';
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!geminiKey || geminiKey === 'your_gemini_api_key_here') {
    return 'Receipt scanning is currently unavailable. Please send your expense details as text.';
  }

  const downloaded = await downloadWhatsAppMedia(msg.mediaId);
  if (!downloaded.ok) {
    return downloaded.reason === 'file_too_large'
      ? 'That image exceeds the 3.5 MB limit. Please send a compressed photo.'
      : 'Could not download that image right now. Please try again.';
  }

  const budget = await reserveProviderCall('gemini');
  if (!budget.ok) {
    return 'Receipt scanning is temporarily busy. Please try again in a minute.';
  }

  try {
    const base64 = Buffer.from(downloaded.bytes).toString('base64');
    const mimeType = downloaded.mimeType.startsWith('image/') ? downloaded.mimeType : 'image/jpeg';
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Extract every billed line item from this receipt or invoice as STRICT CSV with NO fences or commentary using exact headers: Date,Vendor,InvoiceNo,Description,Amount,Currency`,
                },
                { inlineData: { mimeType, data: base64 } },
              ],
            },
          ],
          generationConfig: { maxOutputTokens: 1000, temperature: 0.1 },
        }),
        signal: AbortSignal.timeout(15_000),
      }
    );
    const data = (await res.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    } | null;
    const csvText = (
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => (typeof p.text === 'string' ? p.text : ''))
        .join('') ?? ''
    )
      .replace(/^```(?:csv)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const extracted = extractLineItemsFromCsv(csvText, 'INR');
    if (extracted.error || extracted.items.length === 0) {
      return 'I scanned that image, but could not detect clear line items or amounts. Try a brighter, flat photo of the bill.';
    }

    const audit = auditInvoiceLineItems(extracted.items);
    const topFindings = audit.findings
      .slice(0, 3)
      .map((f) => `• ${f.kind.replace('_', ' ')}: ${f.vendor} (${f.currency} ${f.amount.toFixed(2)})`)
      .join('\n');

    return [
      '*Receipt & Invoice Audit*',
      `Items scanned: ${audit.rowCount}`,
      `Total spend: *${audit.currency} ${audit.totalAmount.toLocaleString(audit.currency === 'INR' ? 'en-IN' : 'en-US')}*`,
      `Duplicates / Spikes: ${audit.duplicateCount} / ${audit.spikeCount}`,
      topFindings ? `\n*Flags*\n${topFindings}` : '\n✅ No duplicates or unusual spikes detected.',
      `\nAudit full spreadsheets privately: ${SITE_ORIGIN}/tools/invoice-auditor`,
    ].join('\n');
  } catch {
    return 'Receipt scan timed out. Please try again with a clearer image.';
  }
}

export async function generateWhatsAppReply(msg: ParsedWhatsAppMessage): Promise<string> {
  if (msg.type === 'audio') return handleVoiceNote(msg);
  if (msg.type === 'image') return handleReceiptImage(msg);
  if (msg.type === 'text' && msg.text) {
    if (GREETING_RE.test(msg.text)) return buildWelcomeMenu(msg.profileName);
    const demoCmd = parseDemoCommand(msg.text);
    if (demoCmd) return handleDemoCommand(msg, demoCmd);
    return handleRagQuestion(msg, msg.text);
  }
  return buildWelcomeMenu(msg.profileName);
}
