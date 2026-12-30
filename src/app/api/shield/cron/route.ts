import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { rateLimitedResponse } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { readBoundedJson, shieldErrorResponse } from '@/lib/shield/governance/httpAuth';
import { runShieldMaintenance, verifyShieldCronSecret } from '@/lib/shield/governance/maintenance';

export const runtime = 'nodejs';

const cronBodySchema = z.object({
  dryRun: z.boolean().optional(),
  limitPerCollection: z.number().int().min(1).max(250).optional(),
});

function readCronToken(req: Request): string | null {
  const auth = req.headers.get('authorization') ?? '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  const headerToken = req.headers.get('x-shield-cron-secret');
  return headerToken ? headerToken.trim() : null;
}

export async function GET() {
  return NextResponse.json(
    { error: 'Method not allowed. Use POST with Authorization: Bearer <SHIELD_CRON_SECRET>.' },
    { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' } }
  );
}

/**
 * Secret-protected scheduled maintenance endpoint for ₹0 GitHub Actions or QStash crons.
 * - Fails closed (503) if `SHIELD_CRON_SECRET` is missing or shorter than 24 chars.
 * - Defaults to `dryRun: true` and requires `SHIELD_RETENTION_AUTO_DELETE=true` before any deletes.
 */
export async function POST(req: Request) {
  const authStatus = verifyShieldCronSecret(readCronToken(req), process.env.SHIELD_CRON_SECRET);
  if (authStatus === 'unconfigured') {
    return NextResponse.json(
      { error: 'Shield cron endpoint is not configured.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (authStatus !== 'ok') {
    return NextResponse.json(
      { error: 'Unauthorized.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const limit = await checkRateLimit('shield-cron', 'global', 6, 300);
  if (!limit.ok) {
    return rateLimitedResponse('Shield cron rate limit reached.', limit.retryAfter);
  }

  const rawContentType = req.headers.get('content-type') ?? '';
  let dryRun = true;
  let limitPerCollection = 100;
  if (rawContentType.includes('application/json')) {
    const bodyRes = await readBoundedJson(req, 4096);
    if ('response' in bodyRes) return bodyRes.response;
    const parsed = cronBodySchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid cron payload.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    dryRun = parsed.data.dryRun ?? true;
    limitPerCollection = parsed.data.limitPerCollection ?? 100;
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json(
      { error: 'Privacy store unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const autoDeleteEnabled = process.env.SHIELD_RETENTION_AUTO_DELETE === 'true';

  try {
    const report = await runShieldMaintenance(db, {
      dryRun,
      autoDeleteEnabled,
      limitPerCollection,
    });
    return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return shieldErrorResponse(error, 'Shield maintenance run failed.');
  }
}
