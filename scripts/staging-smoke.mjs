#!/usr/bin/env node
/**
 * Astras AI — Zero-Token Authenticated Staging Smoke Script
 *
 * Opens a visible Chromium window at /login so YOU sign in directly
 * (no credentials ever enter code, logs, or chat). Then automatically checks
 * every page, workspace screen, studio, and safe read-only API call, reporting
 * only real 4xx/5xx responses, console/page errors, overflow, and broken media.
 *
 * Usage:
 *   node scripts/staging-smoke.mjs
 *   STAGING_URL="http://localhost:3000" node scripts/staging-smoke.mjs
 *   node scripts/staging-smoke.mjs --skip-login   (unauthenticated smoke)
 */

import fs from 'node:fs';
import readline from 'node:readline';
import { chromium } from '@playwright/test';

const BASE = (
  process.env.STAGING_URL ||
  'https://astrasai-website-git-staging-varadaraju-n-ys-projects.vercel.app'
).replace(/\/+$/, '');
const SKIP_LOGIN = process.argv.includes('--skip-login');
const REPORT_PATH = '/tmp/astras_staging_smoke.json';

const ROUTES = [
  // Public & marketing
  '/',
  '/about',
  '/features',
  '/pricing',
  '/services',
  '/services/ai-agents',
  '/services/ai-website-development',
  '/case-studies',
  '/blog',
  '/faq',
  '/contact',
  '/privacy-policy',
  '/terms-of-service',
  // Auth / dashboards
  '/dashboard',
  '/dashboard?tab=profile',
  '/dashboard?tab=activity',
  '/admin',
  // Core AI apps
  '/agent',
  '/demo-preview',
  // All 9 AI tools & studios
  '/tools',
  '/tools/claim-evidence',
  '/tools/doc-studio',
  '/tools/image-studio',
  '/tools/invoice-auditor',
  '/tools/marketing-studio',
  '/tools/rag-sandbox',
  '/tools/seo-snapshot',
  '/tools/url-inspector',
  '/tools/voice-studio',
  // All 9 Enterprise Workspace screens
  '/workspace',
  '/workspace/playground',
  '/workspace/agents#mcp',
  '/workspace/workflows',
  '/workspace/evals',
  '/workspace/model-lab',
  '/workspace/security',
  '/workspace/observability',
  '/workspace/team',
];

const IGNORE_HOST_RE =
  /(?:google\.co|google-analytics\.com|googletagmanager\.com|doubleclick\.net|googlesyndication\.com|fonts\.gstatic\.com|va\.vercel-scripts\.com)/i;

function waitForEnter(promptText) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(promptText, () => {
      rl.close();
      resolve();
    });
  });
}

(async () => {
  console.log(`\nAstras AI Staging Smoke Target: ${BASE}`);
  const browser = await chromium.launch({ headless: SKIP_LOGIN });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  if (!SKIP_LOGIN) {
    console.log('\n1. Opening /login in Chrome. Sign in directly in the browser window.');
    console.log('   (If Vercel Authentication appears, sign into Vercel too.)');
    await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await waitForEnter('\nPress ENTER here once you are signed in... ');
  }

  const results = [];
  for (const route of ROUTES) {
    const apiFailures = [];
    const consoleErrors = [];
    const pageErrors = [];

    const onResponse = (res) => {
      const status = res.status();
      if (status < 400) return;
      const url = res.url();
      if (IGNORE_HOST_RE.test(url)) return;
      apiFailures.push({ method: res.request().method(), status, url });
    };
    const onConsole = (msg) => {
      if (msg.type() !== 'error') return;
      const txt = msg.text();
      if (IGNORE_HOST_RE.test(txt)) return;
      if (txt.includes('ga-audiences')) return;
      consoleErrors.push(txt.slice(0, 180));
    };
    const onPageError = (err) => pageErrors.push(String(err).slice(0, 180));

    page.on('response', onResponse);
    page.on('console', onConsole);
    page.on('pageerror', onPageError);

    let status = 0;
    let dom = null;
    try {
      const resp = await page.goto(`${BASE}${route}`, {
        waitUntil: 'domcontentloaded',
        timeout: 25000,
      });
      status = resp ? resp.status() : 0;
      await page.waitForTimeout(route.includes('/workflows') ? 1000 : 700);
      dom = await page.evaluate(() => {
        const nodes = Array.from(document.querySelectorAll('.react-flow__node'));
        const hiddenRfNodes = nodes.filter(
          (n) => getComputedStyle(n).visibility === 'hidden'
        ).length;
        const askFabVisible = Array.from(document.querySelectorAll('button')).some(
          (b) =>
            /ask ai/i.test(b.getAttribute('aria-label') || b.textContent || '') &&
            b.offsetParent !== null
        );
        return {
          title: document.title,
          mainCount: document.querySelectorAll('main').length,
          overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
          brokenImgs: Array.from(document.querySelectorAll('img')).filter(
            (img) => img.loading !== 'lazy' && (!img.complete || img.naturalWidth === 0)
          ).length,
          rfNodes: nodes.length,
          hiddenRfNodes,
          askFabVisible,
          hasDisabledBanner: /currently disabled behind a feature flag/i.test(
            document.body?.innerText || ''
          ),
        };
      });
    } catch (err) {
      pageErrors.push(`goto-error: ${String(err).slice(0, 160)}`);
    }

    page.off('response', onResponse);
    page.off('console', onConsole);
    page.off('pageerror', onPageError);

    results.push({ route, status, dom, apiFailures, consoleErrors, pageErrors });
  }

  // Safe read-only API spot checks using the authenticated browser session
  const apiSpotChecks = await page.evaluate(async () => {
    const checks = [];
    const safeFetch = async (label, url, init) => {
      try {
        const r = await fetch(url, init);
        const body = await r.text();
        checks.push({ label, status: r.status, preview: body.slice(0, 140) });
      } catch (e) {
        checks.push({ label, status: 0, preview: String(e).slice(0, 100) });
      }
    };
    await safeFetch('GET /api/gateway/models', '/api/gateway/models');
    await safeFetch('GET /api/workspaces', '/api/workspaces');
    await safeFetch('GET /api/observability/snapshot', '/api/observability/snapshot');
    await safeFetch('GET /api/mcp (expect 405)', '/api/mcp');
    await safeFetch('POST /api/mcp tools/list', '/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    return checks;
  });

  await browser.close();

  const issues = results.filter(
    (r) =>
      r.status !== 200 ||
      !r.dom ||
      r.dom.mainCount !== 1 ||
      r.dom.overflowX ||
      r.dom.brokenImgs > 0 ||
      r.dom.hiddenRfNodes > 0 ||
      r.dom.hasDisabledBanner ||
      (r.route.startsWith('/workspace') && r.dom.askFabVisible) ||
      r.apiFailures.length > 0 ||
      r.consoleErrors.length > 0 ||
      r.pageErrors.length > 0
  );

  const report = {
    target: BASE,
    authenticated: !SKIP_LOGIN,
    ranAt: new Date().toISOString(),
    totalRoutes: results.length,
    issueCount: issues.length,
    apiSpotChecks,
    issues,
  };

  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  console.log(`\nDone! Checked ${results.length} routes -> ${issues.length} route(s) with issues.`);
  console.log(`Full JSON saved to: ${REPORT_PATH}`);
  console.log('\nAPI Spot Checks:');
  for (const c of apiSpotChecks) console.log(`  [${c.status}] ${c.label}`);
  if (issues.length > 0) {
    console.log('\nFlagged Routes (paste this compact summary back for fixes):');
    console.log(JSON.stringify(issues, null, 2));
  } else {
    console.log('\nALL ROUTES CLEAN!');
  }
})();
