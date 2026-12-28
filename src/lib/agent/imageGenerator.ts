import sharp from 'sharp';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import { extractGeminiText } from '@/lib/ai/geminiText';
import {
  GEMINI_USAGE_FIELDS,
  logAiTelemetry,
  parseRetryAfterSeconds,
  readProviderUsage,
} from '@/lib/ai/telemetry';
import {
  IMAGE_ASPECT_PRESETS,
  IMAGE_STYLE_PRESETS,
  resolveEffectiveStyle,
  type ImageAspectId,
  type ImageStyleId,
} from '@/lib/marketing/imagePresets';
import {
  checkAutoMaintenance,
  formatMaintenanceResponse,
  isApprovedFreeModel,
  isModelOnCooldown,
  recordProviderTokens,
  reserveProviderCall,
  tripModelCooldown,
} from '@/lib/security/providerBudget';

export interface GeneratedImageResult {
  ok: true;
  dataUrl: string;
  usedPrompt: string;
  internalProvider: string;
  width: number;
  height: number;
}

export interface GeneratedImageError {
  ok: false;
  error: string;
  status: number;
  cfErrorCode?: number;
  retryAfter?: number;
  retryAfterIso?: string;
  underMaintenance?: boolean;
}

const MAX_IMAGE_PIPELINE_MS = 28_000;
const ENHANCE_TIMEOUT_MS = 6_500;
const CF_MIN_ATTEMPT_MS = 4_000;

async function enhanceVisualPrompt(
  rawPrompt: string,
  effectiveStyle: ImageStyleId,
  deadline: AbortSignal,
  requestId: string
): Promise<string> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!geminiKey || geminiKey === 'your_gemini_api_key_here' || deadline.aborted) return rawPrompt;
  const budget = await reserveProviderCall('gemini', deadline, 1, {
    model: 'gemini-3.5-flash-lite',
  });
  if (!budget.ok) return rawPrompt;

  const safePrompt = redactPiiText(rawPrompt).redactedText;
  const isLogo = effectiveStyle === 'logo';
  const isPoster = effectiveStyle === 'poster';
  const hasQuotedText = /"[^"]+"|'[^']+'/.test(safePrompt);
  const expectsText = isLogo || isPoster || hasQuotedText;

  const instruction = isLogo
    ? `You are a world-class brand identity designer (Pentagram / Apple level). Rewrite this logo request into ONE crisp vector logo generation prompt (45-65 words). Preserve any exact brand name or text verbatim inside double quotes. Specify flat/minimal geometric symbol, harmonious 2-color palette, sharp modern sans-serif typography, clean centered composition on a solid uncluttered background. Do NOT mention pedestals, 3D rooms, walls, spotlights, watermarks, or photo mockups. Return ONLY the prompt.`
    : expectsText
      ? `You are a senior creative director. Rewrite this request into ONE crisp commercial poster/ad visual prompt (50-70 words). Preserve any exact requested headline/text verbatim inside double quotes. Specify focal layout, bold typographic hierarchy, refined lighting, color palette, and balanced negative space. Do NOT include watermarks, signatures, or stray unrelated logos. Return ONLY the prompt.`
      : `You are an elite commercial art director. Expand this short idea into ONE ultra-detailed, studio-grade image generation prompt (55-80 words). Specify lighting, camera lens/depth of field, realistic textures, harmonious color palette, and balanced composition with clean subject clarity. Do NOT include watermarks, text overlays, captions, signatures, or logos. Return ONLY the prompt.`;

  const started = Date.now();
  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: `${instruction}\n\nUser request: ${safePrompt}` }],
            },
          ],
          generationConfig: { maxOutputTokens: 200, temperature: 0.45 },
        }),
        signal: AbortSignal.any([deadline, AbortSignal.timeout(ENHANCE_TIMEOUT_MS)]),
      }
    );
    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      logAiTelemetry({
        requestId,
        route: 'image-enhancer',
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        latencyMs: Date.now() - started,
        ok: false,
        fallbackReason: `http_${res.status}`,
      });
      if (res.status === 429 || res.status === 503) {
        const secs = parseRetryAfterSeconds(res.headers.get('retry-after'), 45);
        void tripModelCooldown('gemini', 'gemini-3.5-flash-lite', secs, `http_${res.status}`).catch(
          () => {}
        );
      }
      return rawPrompt;
    }

    const data = (await res.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
      usageMetadata?: unknown;
    } | null;
    const usage = readProviderUsage(data?.usageMetadata, GEMINI_USAGE_FIELDS);
    if (usage?.totalTokens && usage.totalTokens > 0) {
      await recordProviderTokens('gemini', usage.totalTokens, 'gemini-3.5-flash-lite').catch(
        () => {}
      );
    }
    const enhanced = extractGeminiText(data)
      .replace(/^["']|["']$/g, '')
      .trim();
    logAiTelemetry({
      requestId,
      route: 'image-enhancer',
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      latencyMs: Date.now() - started,
      ok: enhanced.length >= 12,
      usage,
    });
    return enhanced.length >= 12 ? enhanced.slice(0, 700) : rawPrompt;
  } catch (err) {
    logAiTelemetry({
      requestId,
      route: 'image-enhancer',
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      latencyMs: Date.now() - started,
      ok: false,
      fallbackReason: err instanceof Error ? err.name : 'enhance_error',
    });
    return rawPrompt;
  }
}

async function callCloudflareModel(
  accountId: string,
  apiToken: string,
  modelId: string,
  body: Record<string, unknown>,
  signal: AbortSignal,
  mode: 'json' | 'multipart' = 'json'
): Promise<
  | { ok: true; buffer: Buffer; contentType: string }
  | { ok: false; status: number; code: number; retryAfter?: string | null }
> {
  if (!isApprovedFreeModel('cloudflare', modelId).allowed) {
    return { ok: false, status: 403, code: 0 };
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${apiToken}` };
  let payload: BodyInit;
  if (mode === 'multipart') {
    const form = new FormData();
    for (const [key, value] of Object.entries(body)) {
      if (value !== undefined && value !== null) form.append(key, String(value));
    }
    payload = form;
  } else {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${modelId}`,
    { method: 'POST', headers, body: payload, signal }
  );

  const ctype = (res.headers.get('content-type') || '').toLowerCase();
  if (res.ok && ctype.startsWith('image/')) {
    const raw = Buffer.from(await res.arrayBuffer());
    if (raw.length > 500) return { ok: true, buffer: raw, contentType: ctype };
  }

  const json = (await res.json().catch(() => null)) as {
    result?: { image?: string };
    errors?: Array<{ code?: number }>;
  } | null;
  const b64 = json?.result?.image;
  if (res.ok && b64) {
    return { ok: true, buffer: Buffer.from(b64, 'base64'), contentType: 'image/jpeg' };
  }

  return {
    ok: false,
    status: res.status,
    code: json?.errors?.[0]?.code ?? 0,
    retryAfter: res.headers.get('retry-after'),
  };
}

async function sampleEdgeBackground(
  buffer: Buffer
): Promise<{ r: number; g: number; b: number; alpha: number }> {
  try {
    const { data, info } = await sharp(buffer)
      .resize(1, 1, { fit: 'cover', position: 'left top' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (info.channels >= 3) {
      return { r: data[0] ?? 11, g: data[1] ?? 16, b: data[2] ?? 28, alpha: 1 };
    }
  } catch {
    // Fall through to dark studio canvas fallback
  }
  return { r: 11, g: 16, b: 28, alpha: 1 };
}

/**
 * Shared HD AI image generator used by BOTH `/tools/image-studio` and `/agent`.
 * Tries commercial HD model -> secondary HD model -> fast fallback, strictly within 28s.
 */
export async function generateStudioImage(params: {
  prompt: string;
  aspect?: ImageAspectId;
  style?: ImageStyleId;
  quality?: 'hd' | 'fast';
  enhancePrompt?: boolean;
  signal?: AbortSignal;
  requestId?: string;
}): Promise<GeneratedImageResult | GeneratedImageError> {
  const requestId = params.requestId || 'img';
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || '';
  const apiToken =
    process.env.CLOUDFLARE_AI_API_TOKEN?.trim() || process.env.CLOUDFLARE_API_TOKEN?.trim() || '';
  if (!accountId || !apiToken) {
    return {
      ok: false,
      status: 503,
      error: 'AI image generation is temporarily unavailable. Please check back shortly.',
    };
  }

  const deadlineAt = Date.now() + MAX_IMAGE_PIPELINE_MS;
  const deadline = params.signal
    ? AbortSignal.any([params.signal, AbortSignal.timeout(MAX_IMAGE_PIPELINE_MS)])
    : AbortSignal.timeout(MAX_IMAGE_PIPELINE_MS);

  const maintenance = await checkAutoMaintenance(['cloudflare']);
  if (maintenance.underMaintenance) {
    const payload = formatMaintenanceResponse(
      maintenance.retryAfter,
      maintenance.retryAfterIso,
      maintenance.message
    );
    return {
      ok: false,
      status: 503,
      error: payload.error,
      retryAfter: payload.retryAfter,
      retryAfterIso: payload.retryAfterIso,
      underMaintenance: true,
    };
  }

  const aspectPreset =
    IMAGE_ASPECT_PRESETS.find((a) => a.id === (params.aspect ?? '1:1')) ?? IMAGE_ASPECT_PRESETS[0];
  const effectiveStyle = resolveEffectiveStyle(params.prompt, params.style ?? 'auto');
  const stylePreset =
    IMAGE_STYLE_PRESETS.find((s) => s.id === effectiveStyle) ?? IMAGE_STYLE_PRESETS[0];

  const prefersTypography =
    effectiveStyle === 'logo' ||
    effectiveStyle === 'poster' ||
    /"[^"]+"|'[^']+'/.test(params.prompt);

  const primaryModelId =
    params.quality === 'fast'
      ? '@cf/black-forest-labs/flux-2-klein-4b'
      : prefersTypography
        ? '@cf/leonardo/lucid-origin'
        : '@cf/black-forest-labs/flux-2-klein-9b';

  const budget = await reserveProviderCall('cloudflare', deadline, 1, { model: primaryModelId });
  if (!budget.ok) {
    const payload = formatMaintenanceResponse(budget.retryAfter, budget.retryAfterIso);
    return {
      ok: false,
      status: 503,
      error: payload.error,
      retryAfter: payload.retryAfter,
      retryAfterIso: payload.retryAfterIso,
      underMaintenance: true,
    };
  }

  const basePrompt = params.enhancePrompt
    ? await enhanceVisualPrompt(params.prompt, effectiveStyle, deadline, requestId)
    : params.prompt;
  const finalPrompt = `${basePrompt}, ${stylePreset.suffix}`.slice(0, 1800);

  const attempts: Array<{
    modelId: string;
    body: Record<string, unknown>;
    label: string;
    mode: 'json' | 'multipart';
  }> =
    params.quality === 'fast'
      ? [
          {
            modelId: '@cf/black-forest-labs/flux-2-klein-4b',
            body: {
              prompt: finalPrompt,
              width: aspectPreset.width,
              height: aspectPreset.height,
            },
            label: 'cf/flux-2-klein-4b-fast',
            mode: 'multipart',
          },
          {
            modelId: '@cf/black-forest-labs/flux-1-schnell',
            body: { prompt: finalPrompt, steps: 6 },
            label: 'cf/flux-1-schnell-fast',
            mode: 'json',
          },
        ]
      : prefersTypography
        ? [
            {
              modelId: '@cf/leonardo/lucid-origin',
              body: {
                prompt: finalPrompt,
                width: aspectPreset.width,
                height: aspectPreset.height,
              },
              label: 'cf/lucid-origin',
              mode: 'json',
            },
            {
              modelId: '@cf/black-forest-labs/flux-2-klein-9b',
              body: {
                prompt: finalPrompt,
                width: aspectPreset.width,
                height: aspectPreset.height,
              },
              label: 'cf/flux-2-klein-9b',
              mode: 'multipart',
            },
            {
              modelId: '@cf/leonardo/phoenix-1.0',
              body: {
                prompt: finalPrompt,
                width: aspectPreset.width,
                height: aspectPreset.height,
              },
              label: 'cf/phoenix-1.0',
              mode: 'json',
            },
            {
              modelId: '@cf/black-forest-labs/flux-2-klein-4b',
              body: {
                prompt: finalPrompt,
                width: aspectPreset.width,
                height: aspectPreset.height,
              },
              label: 'cf/flux-2-klein-4b',
              mode: 'multipart',
            },
          ]
        : [
            {
              modelId: '@cf/black-forest-labs/flux-2-klein-9b',
              body: {
                prompt: finalPrompt,
                width: aspectPreset.width,
                height: aspectPreset.height,
              },
              label: 'cf/flux-2-klein-9b',
              mode: 'multipart',
            },
            {
              modelId: '@cf/leonardo/lucid-origin',
              body: {
                prompt: finalPrompt,
                width: aspectPreset.width,
                height: aspectPreset.height,
              },
              label: 'cf/lucid-origin',
              mode: 'json',
            },
            {
              modelId: '@cf/black-forest-labs/flux-2-klein-4b',
              body: {
                prompt: finalPrompt,
                width: aspectPreset.width,
                height: aspectPreset.height,
              },
              label: 'cf/flux-2-klein-4b',
              mode: 'multipart',
            },
            {
              modelId: '@cf/black-forest-labs/flux-1-schnell',
              body: { prompt: finalPrompt, steps: 8 },
              label: 'cf/flux-1-schnell-hd',
              mode: 'json',
            },
          ];

  let lastCode = 0;
  for (let i = 0; i < attempts.length; i++) {
    if (deadline.aborted) break;
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs < CF_MIN_ATTEMPT_MS) break;
    const remainingAttempts = attempts.length - i;
    const perAttemptMs = Math.max(
      CF_MIN_ATTEMPT_MS,
      Math.min(18_000, Math.floor(remainingMs / Math.min(remainingAttempts, 2)))
    );

    const attempt = attempts[i];
    if (!isApprovedFreeModel('cloudflare', attempt.modelId).allowed) {
      logAiTelemetry({
        requestId,
        route: 'image-generator',
        provider: 'cloudflare',
        model: attempt.label,
        latencyMs: 0,
        ok: false,
        fallbackReason: 'paid_blocked',
      });
      continue;
    }

    const cooling = await isModelOnCooldown('cloudflare', attempt.modelId).catch(() => false);
    if (cooling) {
      logAiTelemetry({
        requestId,
        route: 'image-generator',
        provider: 'cloudflare',
        model: attempt.label,
        latencyMs: 0,
        ok: false,
        fallbackReason: 'model_cooldown',
      });
      continue;
    }

    if (i > 0) {
      const fallbackBudget = await reserveProviderCall('cloudflare', deadline, 1, {
        model: attempt.modelId,
      });
      if (!fallbackBudget.ok) {
        logAiTelemetry({
          requestId,
          route: 'image-generator',
          provider: 'cloudflare',
          model: attempt.label,
          latencyMs: 0,
          ok: false,
          fallbackReason: fallbackBudget.reason ?? 'provider_budget_exhausted',
        });
        continue;
      }
    }

    const started = Date.now();
    try {
      const outcome = await callCloudflareModel(
        accountId,
        apiToken,
        attempt.modelId,
        attempt.body,
        AbortSignal.any([deadline, AbortSignal.timeout(perAttemptMs)]),
        attempt.mode
      );
      if (!outcome.ok) {
        lastCode = outcome.code;
        logAiTelemetry({
          requestId,
          route: 'image-generator',
          provider: 'cloudflare',
          model: attempt.label,
          latencyMs: Date.now() - started,
          ok: false,
          fallbackReason: `http_${outcome.status}`,
        });
        if (outcome.status === 429 || outcome.status === 503) {
          const secs = parseRetryAfterSeconds(outcome.retryAfter, 60);
          void tripModelCooldown(
            'cloudflare',
            attempt.modelId,
            secs,
            `http_${outcome.status}`
          ).catch(() => {});
        }
        continue;
      }

      // Preserve logos/posters from harsh cropping when fallback aspect ratio differs sharply
      const meta = await sharp(outcome.buffer).metadata();
      const srcRatio = meta.width && meta.height ? meta.width / meta.height : 1;
      const targetRatio = aspectPreset.width / aspectPreset.height;
      const sharpRatioMismatch = Math.abs(srcRatio - targetRatio) > 0.15;
      const useContain =
        sharpRatioMismatch &&
        (attempt.modelId.includes('flux-1-schnell') ||
          effectiveStyle === 'logo' ||
          effectiveStyle === 'poster');

      const background = useContain ? await sampleEdgeBackground(outcome.buffer) : undefined;
      const normalized = await sharp(outcome.buffer)
        .resize(aspectPreset.width, aspectPreset.height, {
          fit: useContain ? 'contain' : 'cover',
          position: 'center',
          ...(background ? { background } : {}),
        })
        .jpeg({ quality: 92 })
        .toBuffer();

      logAiTelemetry({
        requestId,
        route: 'image-generator',
        provider: 'cloudflare',
        model: attempt.label,
        latencyMs: Date.now() - started,
        ok: true,
      });

      return {
        ok: true,
        dataUrl: `data:image/jpeg;base64,${normalized.toString('base64')}`,
        usedPrompt: basePrompt,
        internalProvider: attempt.label,
        width: aspectPreset.width,
        height: aspectPreset.height,
      };
    } catch (err) {
      logAiTelemetry({
        requestId,
        route: 'image-generator',
        provider: 'cloudflare',
        model: attempt.label,
        latencyMs: Date.now() - started,
        ok: false,
        fallbackReason: err instanceof Error ? err.name : 'cf_error',
      });
      if (params.signal?.aborted) break;
      continue;
    }
  }

  return {
    ok: false,
    status: params.signal?.aborted ? 504 : 502,
    cfErrorCode: lastCode,
    error: 'Could not generate that image right now. Try adjusting your prompt.',
  };
}
