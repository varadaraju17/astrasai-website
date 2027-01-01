import { createShield, HIGH_RISK_BLOCK_TYPES, type ShieldEntityType } from './index';
import type { DpdpRuleCategory } from './dpdpReadiness';

export type WebsiteCheckStatus = 'signal_found' | 'warning' | 'manual';

export interface WebsiteScanCheck {
  id: string;
  rule: DpdpRuleCategory;
  title: string;
  status: WebsiteCheckStatus;
  summary: string;
  evidence: string[];
  linkedQuestionId?: string;
}

export interface WebsiteScanPrivacyPage {
  url: string;
  fetched: boolean;
  statusCode?: number;
  html?: string;
  note?: string;
}

export interface DpdpWebsiteScanResult {
  scannedUrl: string;
  finalUrl: string;
  statusCode: number;
  scannedAt: string;
  durationMs?: number;
  isJsRendered: boolean;
  privacyPageUrl: string | null;
  privacyPageFetched: boolean;
  thirdPartyTrackers: string[];
  counts: {
    signalFound: number;
    warning: number;
    manual: number;
  };
  checks: WebsiteScanCheck[];
  suggestedAnswers: Record<string, boolean>;
  notExternallyVerifiable: string[];
  disclaimer: string;
}

const SCAN_DISCLAIMER =
  'Automated public technical signal check only — not legal advice, statutory certification, DPBI Consent Manager registration, or proof of backend DPDP compliance.';

const KNOWN_TRACKER_HOSTS: ReadonlyArray<{ match: RegExp; label: string }> = [
  { match: /(?:^|\.)googletagmanager\.com$/i, label: 'Google Tag Manager' },
  { match: /(?:^|\.)google-analytics\.com$/i, label: 'Google Analytics' },
  { match: /(?:^|\.)analytics\.google\.com$/i, label: 'Google Analytics' },
  { match: /(?:^|\.)connect\.facebook\.net$/i, label: 'Meta Pixel' },
  { match: /(?:^|\.)snap\.licdn\.com$/i, label: 'LinkedIn Insight Tag' },
  { match: /(?:^|\.)analytics\.tiktok\.com$/i, label: 'TikTok Pixel' },
  { match: /(?:^|\.)static\.hotjar\.com$/i, label: 'Hotjar' },
  { match: /(?:^|\.)cdn\.segment\.com$/i, label: 'Segment' },
  { match: /(?:^|\.)cdn\.mxpnl\.com$/i, label: 'Mixpanel' },
  { match: /(?:^|\.)clarity\.ms$/i, label: 'Microsoft Clarity' },
  { match: /(?:^|\.)js\.intercomcdn\.com$/i, label: 'Intercom' },
  { match: /(?:^|\.)cdn\.amplitude\.com$/i, label: 'Amplitude' },
];

const KNOWN_CMP_PATTERNS: ReadonlyArray<{ match: RegExp; label: string }> = [
  { match: /cdn\.cookielaw\.org|onetrust/i, label: 'OneTrust' },
  { match: /consent\.cookiebot\.com|cookiebot/i, label: 'Cookiebot' },
  { match: /cdn-cookieyes\.com|cookieyes/i, label: 'CookieYes' },
  { match: /sdk\.privacy-center\.org|didomi/i, label: 'Didomi' },
  { match: /cmp\.osano\.com|osano/i, label: 'Osano' },
  { match: /klaro/i, label: 'Klaro' },
  { match: /app\.usercentrics\.eu|usercentrics/i, label: 'Usercentrics' },
  { match: /app\.termly\.io|termly/i, label: 'Termly' },
  { match: /cdn\.iubenda\.com|iubenda/i, label: 'Iubenda' },
  { match: /quantcast\.mgr\.consensu\.org|__tcfapi/i, label: 'TCF / Quantcast CMP' },
  { match: /complianz/i, label: 'Complianz' },
  { match: /borlabs-cookie/i, label: 'Borlabs Cookie' },
];

const INDIAN_LANGUAGE_CODE_RE =
  /^(hi|bn|te|mr|ta|ur|gu|kn|ml|pa|or|as|sa|ne|kok|mai|ks|sd)(?:-|$)/i;
const INDIAN_LANGUAGE_LABEL_RE =
  /\b(hindi|bengali|telugu|marathi|tamil|gujarati|kannada|malayalam|punjabi|odia|assamese|urdu)\b|(हिन्दी|বাংলা|తెలుగు|मराठी|தமிழ்|ગુજરાતી|ಕನ್ನಡ|മലയാളം|ਪੰਜਾਬੀ|ଓଡ଼ିଆ)/i;

const PRIVACY_HREF_RE =
  /\/(?:privacy|privacy-policy|privacy-notice|data-protection|dpdp|legal\/privacy)(?:\/|$|\?|#)/i;
const PRIVACY_TEXT_RE = /\b(privacy\s*policy|privacy\s*notice|data\s*protection|dpdp\s*notice)\b/i;

const GRIEVANCE_DPO_RE =
  /\b(grievance\s+(?:officer|redressal|portal|contact|email)|data\s+protection\s+officer|\bdpo\b)\b|(?:^|[\s:;,<(])(?:privacy|dpo|grievance)@[a-z0-9.-]+\.[a-z]{2,}/i;

const NOT_EXTERNALLY_VERIFIABLE: string[] = [
  'Rule 7 (72h Breach Workflow): internal incident runbooks, tabletop drills, and DPBI escalation chains cannot be inspected from outside.',
  'Rule 6 (AI Egress & Paste Guard): server-side LLM redaction and employee browser policies are not visible in public HTML.',
  'Rule 8 & Rule 14 (Actual Deletion): confirming data is truly erased across databases, backups, and vendors requires internal audit evidence.',
  'Consent Validity & Contracts: lawful opt-in UX, vendor DPAs, and legal sufficiency require human/counsel review.',
];

const SAFE_PII_TYPES_FOR_HTML_REPORT = new Set<ShieldEntityType>([
  'aadhaar',
  'pan',
  'gstin',
  'upi',
  'card_number',
  'passport',
  'voter_id',
  'bank_account',
  'ssn',
  ...Array.from(HIGH_RISK_BLOCK_TYPES),
]);

function stripCommentsAndNoise(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
}

function stripCommentsOnly(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, ' ');
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&mdash;|&ndash;/gi, '—')
    .replace(/&#(\d+);/g, (_, code: string) => {
      const n = Number.parseInt(code, 10);
      return Number.isFinite(n) && n >= 0x20 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
    });
}

function stripHtmlToText(html: string): string {
  return decodeBasicEntities(stripCommentsAndNoise(html).replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveSafeHttpUrl(rawHref: string, baseUrl: string): URL | null {
  try {
    const cleaned = rawHref.trim().replace(/&amp;/gi, '&');
    if (!cleaned || cleaned.startsWith('#') || /^(?:javascript|mailto|tel|data):/i.test(cleaned)) {
      return null;
    }
    const u = new URL(cleaned, baseUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u;
  } catch {
    return null;
  }
}

function stripLeadingWww(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, '');
}

/**
 * Checks whether two HTTP(S) URLs belong to the same site host (allowing
 * apex <-> www. variants on the same protocol/port, e.g. acme.in <-> www.acme.in).
 */
export function isSameSiteHost(baseUrl: string, candidateUrl: string): boolean {
  try {
    const a = new URL(baseUrl);
    const b = new URL(candidateUrl);
    if (a.protocol !== b.protocol) return false;
    if (a.port !== b.port) return false;
    return stripLeadingWww(a.hostname) === stripLeadingWww(b.hostname);
  } catch {
    return false;
  }
}

export function discoverPrivacyPolicyUrl(html: string, baseUrl: string): string | null {
  const cleanHtml = stripCommentsAndNoise(html);
  const matches = Array.from(
    cleanHtml.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)
  );
  let fallback: string | null = null;

  for (const m of matches) {
    const href = m[1] ?? '';
    const innerText = decodeBasicEntities((m[2] ?? '').replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    const resolved = resolveSafeHttpUrl(href, baseUrl);
    if (!resolved) continue;

    const looksLikePrivacy =
      PRIVACY_HREF_RE.test(`${resolved.pathname}${resolved.search}`) ||
      PRIVACY_TEXT_RE.test(innerText);
    if (!looksLikePrivacy) continue;

    if (isSameSiteHost(baseUrl, resolved.toString())) {
      return resolved.toString();
    }
    if (!fallback) fallback = resolved.toString();
  }
  return fallback;
}

function detectJsRenderedShell(html: string, visibleText: string): boolean {
  const scriptCount = (stripCommentsOnly(html).match(/<script\b/gi) || []).length;
  const hasRootMount = /<div[^>]+id=["'](?:root|app|__next|__nuxt)["'][^>]*>\s*<\/div>/i.test(
    stripCommentsOnly(html)
  );
  return (
    (visibleText.length < 220 && scriptCount >= 2) || (hasRootMount && visibleText.length < 350)
  );
}

function detectThirdPartyTrackers(html: string, pageOrigin: string): string[] {
  const found = new Set<string>();
  const uncommented = stripCommentsOnly(html);
  const scriptSrcMatches = Array.from(uncommented.matchAll(/<script\b[^>]*src=["']([^"']+)["']/gi));
  for (const m of scriptSrcMatches) {
    const srcUrl = resolveSafeHttpUrl(m[1] ?? '', pageOrigin);
    if (!srcUrl || srcUrl.origin === pageOrigin) continue;
    const host = srcUrl.hostname.toLowerCase();
    const known = KNOWN_TRACKER_HOSTS.find((t) => t.match.test(host));
    found.add(known ? `${known.label} (${host})` : host);
    if (found.size >= 12) break;
  }
  return Array.from(found);
}

function detectConsentSignals(html: string, visibleText: string): string[] {
  const found = new Set<string>();
  const uncommented = stripCommentsOnly(html);
  for (const cmp of KNOWN_CMP_PATTERNS) {
    if (cmp.match.test(uncommented)) {
      found.add(`CMP detected: ${cmp.label}`);
    }
  }
  if (
    /\b(cookie\s+(?:consent|preferences|settings)|manage\s+cookies|accept\s+(?:all\s+)?cookies|reject\s+(?:all\s+)?cookies)\b/i.test(
      visibleText
    )
  ) {
    found.add('Static cookie/consent preference text found in HTML');
  }
  return Array.from(found);
}

function findLanguageSignals(html: string): { signals: string[]; hasIndianLang: boolean } {
  const cleanHtml = stripCommentsAndNoise(html);
  const signals: string[] = [];
  let hasIndianLang = false;

  const htmlLangMatch = cleanHtml.match(/<html\b[^>]*lang=["']([^"']+)["']/i);
  if (htmlLangMatch?.[1]) {
    const langVal = htmlLangMatch[1].trim().slice(0, 20);
    signals.push(`HTML lang="${langVal}"`);
    if (INDIAN_LANGUAGE_CODE_RE.test(langVal)) {
      hasIndianLang = true;
    }
  }

  const hreflangMatches = Array.from(cleanHtml.matchAll(/hreflang=["']([^"']+)["']/gi));
  const langs = new Set<string>();
  for (const m of hreflangMatches) {
    const code = (m[1] ?? '').trim().toLowerCase();
    if (code && code !== 'x-default') langs.add(code);
  }
  if (langs.size > 0) {
    const indian = Array.from(langs).filter((c) => INDIAN_LANGUAGE_CODE_RE.test(c));
    if (indian.length > 0) {
      hasIndianLang = true;
      signals.push(`hreflang includes Indian language(s): ${indian.slice(0, 6).join(', ')}`);
    } else {
      signals.push(`hreflang codes found: ${Array.from(langs).slice(0, 6).join(', ')}`);
    }
  }

  // Only inspect interactive/navigation controls (<nav>, <a>, <option>, <button>)
  // so plain body prose mentioning "Hindi" or "Tamil" does not cause a false positive.
  const switcherMatches = Array.from(
    cleanHtml.matchAll(/<(?:nav|a|option|button)\b[^>]*>([\s\S]*?)<\/(?:nav|a|option|button)>/gi)
  );
  for (const m of switcherMatches) {
    const label = decodeBasicEntities((m[1] ?? '').replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
    if (label && INDIAN_LANGUAGE_LABEL_RE.test(label)) {
      hasIndianLang = true;
      signals.push('Indian language switcher control detected in navigation/interactive UI');
      break;
    }
  }

  return { signals, hasIndianLang };
}

function checkHttpsAndHeaders(finalUrl: string, headers: Record<string, string>): WebsiteScanCheck {
  const isHttps = finalUrl.startsWith('https://');
  const hstsRaw = headers['strict-transport-security'] ?? '';
  const hstsMaxAgeMatch = hstsRaw.match(/max-age\s*=\s*(\d+)/i);
  const hstsValid = Boolean(hstsMaxAgeMatch && Number.parseInt(hstsMaxAgeMatch[1], 10) > 0);
  const hstsWeak = Boolean(hstsRaw) && !hstsValid;

  const cspValid = Boolean(headers['content-security-policy']);
  const xctoRaw = (headers['x-content-type-options'] ?? '').toLowerCase();
  const xctoValid = xctoRaw.includes('nosniff');
  const refPolicyValid = Boolean(headers['referrer-policy']);
  const xfoValid = Boolean(headers['x-frame-options']);
  const permPolicyValid = Boolean(headers['permissions-policy']);

  const present: string[] = [];
  const missing: string[] = [];

  if (isHttps) present.push('HTTPS enforced on final URL');
  else missing.push('HTTPS (final URL is plain HTTP)');

  if (hstsValid) present.push(`Strict-Transport-Security (max-age=${hstsMaxAgeMatch![1]})`);
  else if (hstsWeak) missing.push('Strict-Transport-Security present but max-age is 0/invalid');
  else missing.push('Strict-Transport-Security header missing');

  if (cspValid) present.push('Content-Security-Policy header present');
  else missing.push('Content-Security-Policy header missing');

  if (xctoValid) present.push('X-Content-Type-Options: nosniff');
  else missing.push('X-Content-Type-Options: nosniff missing');

  if (refPolicyValid) present.push('Referrer-Policy header present');
  else missing.push('Referrer-Policy header missing');

  if (xfoValid) present.push('X-Frame-Options header present');
  if (permPolicyValid) present.push('Permissions-Policy header present');

  const coreCount = [hstsValid, cspValid, xctoValid, refPolicyValid].filter(Boolean).length;
  const strong = isHttps && (hstsValid || cspValid) && xctoValid;

  return {
    id: 'https_and_headers',
    rule: 'Rule 6 · Safeguards',
    title: 'HTTPS & transport security headers',
    status: strong ? 'signal_found' : 'warning',
    summary: strong
      ? `HTTPS active with ${coreCount}/4 core security headers valid${xfoValid || permPolicyValid ? ' (+ hardening headers)' : ''}.`
      : 'HTTPS or key browser security headers are missing or weak on the response.',
    evidence: [...present, ...missing].slice(0, 7),
  };
}

function checkExposedPiiOrSecrets(homeHtml: string, privacyHtml?: string): WebsiteScanCheck {
  const extractScanSample = (rawHtml: string): string => {
    const visible = stripHtmlToText(rawHtml);
    // Inspect JSON-LD / non-minified inline config scripts carefully (avoid large minified JS bundles)
    const inlineScripts = (
      stripCommentsOnly(rawHtml).match(/<script\b[^>]*>([\s\S]*?)<\/script>/gi) || []
    )
      .filter((block) => block.length < 4000)
      .slice(0, 8)
      .join('\n');
    return `${visible}\n${inlineScripts}`;
  };

  const combined =
    `${extractScanSample(homeHtml)}\n${privacyHtml ? extractScanSample(privacyHtml) : ''}`.slice(
      0,
      120_000
    );

  const shield = createShield({
    profile: 'india-strict',
    redactEmails: false,
    redactIfsc: false,
    redactIpv4: false,
  });
  const detections = shield
    .detect(combined)
    .filter((d) => SAFE_PII_TYPES_FOR_HTML_REPORT.has(d.type));

  if (detections.length === 0) {
    return {
      id: 'public_pii_secret_exposure',
      rule: 'Rule 6 · Safeguards',
      title: 'Public HTML PII & secret leak scan',
      status: 'signal_found',
      summary: privacyHtml
        ? 'No high-risk credentials, Aadhaar, PAN, GSTIN, UPI, or card patterns detected on homepage or privacy page.'
        : 'No high-risk credentials, Aadhaar, PAN, GSTIN, UPI, or card patterns detected in fetched HTML.',
      evidence: [
        privacyHtml
          ? 'Scanned homepage + privacy page text and small inline scripts (values never echoed).'
          : 'Scanned homepage text and small inline scripts (values never echoed).',
      ],
    };
  }

  const counts = new Map<string, number>();
  for (const d of detections) {
    counts.set(d.type, (counts.get(d.type) ?? 0) + 1);
  }
  const summaryParts = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(
      ([type, count]) =>
        `${type.replace(/_/g, ' ').toUpperCase()}: ${count} match${count === 1 ? '' : 'es'} (value hidden)`
    );

  return {
    id: 'public_pii_secret_exposure',
    rule: 'Rule 6 · Safeguards',
    title: 'Public HTML PII & secret leak scan',
    status: 'warning',
    summary: `Detected ${detections.length} potential secret or sensitive identifier pattern(s) in public HTML. Review manually (could include test/example strings).`,
    evidence: summaryParts,
  };
}

export function analyzeWebsiteForDpdp(input: {
  scannedUrl: string;
  finalUrl: string;
  statusCode: number;
  html: string;
  headers: Record<string, string>;
  privacyPage?: WebsiteScanPrivacyPage | null;
  nowIso?: string;
  durationMs?: number;
}): DpdpWebsiteScanResult {
  const { scannedUrl, finalUrl, statusCode, html, headers, privacyPage, durationMs } = input;
  const scannedAt = input.nowIso ?? new Date().toISOString();
  const homeText = stripHtmlToText(html);
  const isJsRendered = detectJsRenderedShell(html, homeText);
  const origin = new URL(finalUrl).origin;
  const trackers = detectThirdPartyTrackers(html, origin);
  const consentSignals = detectConsentSignals(html, homeText);
  const discoveredPrivacyUrl = privacyPage?.url ?? discoverPrivacyPolicyUrl(html, finalUrl);
  const privacyHtml = privacyPage?.fetched && privacyPage.html ? privacyPage.html : '';
  const privacyText = privacyHtml ? stripHtmlToText(privacyHtml) : '';
  const policyCorpus = privacyText || homeText;
  const langResult = findLanguageSignals(`${html}\n${privacyHtml}`);

  const checks: WebsiteScanCheck[] = [];
  const suggestedAnswers: Record<string, boolean> = {};

  // 1. HTTPS & Security Headers (Rule 6)
  checks.push(checkHttpsAndHeaders(finalUrl, headers));

  // 2. Privacy Notice Link (Rule 3)
  if (discoveredPrivacyUrl) {
    checks.push({
      id: 'privacy_notice_link',
      rule: 'Rule 3 · Notice',
      title: 'Privacy policy / notice link',
      status: 'signal_found',
      summary: privacyPage?.fetched
        ? 'Found a privacy notice link and successfully loaded the page.'
        : 'Found a privacy notice link in the homepage HTML.',
      evidence: [
        `Link: ${discoveredPrivacyUrl}`,
        ...(privacyPage?.note ? [`Note: ${privacyPage.note}`] : []),
      ],
    });
  } else {
    checks.push({
      id: 'privacy_notice_link',
      rule: 'Rule 3 · Notice',
      title: 'Privacy policy / notice link',
      status: isJsRendered ? 'manual' : 'warning',
      summary: isJsRendered
        ? 'No static privacy link in raw HTML — site looks JavaScript-rendered. Verify in browser.'
        : 'No privacy policy or notice link was found in the fetched homepage HTML.',
      evidence: isJsRendered
        ? ['Raw HTML had minimal text and JS mount/scripts.']
        : ['Looked for links containing privacy, data-protection, or dpdp terms.'],
    });
  }

  // 3. Notice Content Signals (Rule 3) — strict grievance/DPO regex
  const hasPurpose = /\b(purpose|why we collect|how we use|personal data|collect and use)\b/i.test(
    policyCorpus
  );
  const hasWithdrawal = /\b(withdraw(?:al)?|opt[\s-]?out|revoke consent|unsubscribe)\b/i.test(
    policyCorpus
  );
  const hasGrievance = GRIEVANCE_DPO_RE.test(policyCorpus);
  const hasUpdatedDate = /\b(last updated|effective date|updated on|version\s+\d)\b/i.test(
    policyCorpus
  );

  const noticeHits = [
    hasPurpose ? 'Purpose / data usage language found' : null,
    hasWithdrawal ? 'Consent withdrawal / opt-out language found' : null,
    hasGrievance ? 'Grievance officer / DPO / privacy@ contact found' : null,
    hasUpdatedDate ? 'Last updated / effective date / version marker found' : null,
  ].filter((x): x is string => Boolean(x));

  const noticeMissing = [
    !hasPurpose ? 'No clear data-purpose wording detected' : null,
    !hasWithdrawal ? 'No consent withdrawal wording detected' : null,
    !hasGrievance ? 'No Grievance Officer / DPO / privacy@ contact detected' : null,
    !hasUpdatedDate ? 'No version or last-updated date detected' : null,
  ].filter((x): x is string => Boolean(x));

  if (privacyText && noticeHits.length >= 3) {
    suggestedAnswers.notice_versioned = true;
    checks.push({
      id: 'notice_content_signals',
      rule: 'Rule 3 · Notice',
      title: 'Notice wording (purpose, withdrawal, grievance, version)',
      status: 'signal_found',
      summary: `Found ${noticeHits.length}/4 key DPDP notice cues on the privacy page. Counsel review still required.`,
      evidence: [...noticeHits, ...noticeMissing],
      linkedQuestionId: 'notice_versioned',
    });
  } else if (isJsRendered && !privacyText) {
    checks.push({
      id: 'notice_content_signals',
      rule: 'Rule 3 · Notice',
      title: 'Notice wording (purpose, withdrawal, grievance, version)',
      status: 'manual',
      summary: 'Could not read notice copy from raw HTML (JavaScript-rendered site).',
      evidence: [
        'Open the site in a browser and confirm purpose, withdrawal, and grievance wording.',
      ],
      linkedQuestionId: 'notice_versioned',
    });
  } else {
    checks.push({
      id: 'notice_content_signals',
      rule: 'Rule 3 · Notice',
      title: 'Notice wording (purpose, withdrawal, grievance, version)',
      status: noticeHits.length >= 2 ? 'manual' : 'warning',
      summary: privacyText
        ? `Found ${noticeHits.length}/4 key notice cues on the linked privacy page.`
        : 'Privacy page was not fetched (external or missing); homepage alone showed limited notice cues.',
      evidence: [...noticeHits, ...noticeMissing].slice(0, 6),
      linkedQuestionId: 'notice_versioned',
    });
  }

  // 4. Multi-language / Indian Language Signals (Rule 3) — strict nav/hreflang/html-lang only
  if (langResult.hasIndianLang) {
    suggestedAnswers.notice_languages = true;
  }
  checks.push({
    id: 'notice_languages',
    rule: 'Rule 3 · Notice',
    title: 'English & Indian language notice cues',
    status: langResult.hasIndianLang ? 'signal_found' : isJsRendered ? 'manual' : 'warning',
    summary: langResult.hasIndianLang
      ? 'Detected Indian language html lang, hreflang, or navigation switcher control.'
      : isJsRendered
        ? 'No static Indian language cues in raw HTML — verify dynamically loaded switcher.'
        : 'No Indian language hreflang or switcher control detected in fetched HTML.',
    evidence:
      langResult.signals.length > 0
        ? langResult.signals
        : ['No lang, hreflang, or Indian language navigation controls found.'],
    linkedQuestionId: 'notice_languages',
  });

  // 5. Public HTML PII & Secret Scan (Rule 6) — homepage + fetched privacy page
  checks.push(checkExposedPiiOrSecrets(html, privacyHtml || undefined));

  // 6. Third-party Trackers & Consent / CMP Signal (Rule 3)
  checks.push({
    id: 'third_party_trackers',
    rule: 'Rule 3 · Notice',
    title: 'Third-party scripts & consent banner (CMP)',
    status:
      trackers.length === 0 ? 'signal_found' : consentSignals.length > 0 ? 'manual' : 'warning',
    summary:
      trackers.length === 0
        ? consentSignals.length > 0
          ? 'No static third-party trackers found; consent/CMP signal present.'
          : 'No external <script src> trackers detected in static HTML.'
        : consentSignals.length > 0
          ? `Found ${trackers.length} tracker host(s) and consent/CMP signal(s). Verify opt-in blocks scripts before consent.`
          : `Found ${trackers.length} external script host(s) with no static CMP/cookie banner detected in raw HTML.`,
    evidence: [
      ...consentSignals,
      ...(trackers.length > 0
        ? trackers
        : ['Note: trackers injected by client-side JavaScript after load will not appear here.']),
    ].slice(0, 10),
  });

  // 7. Retention & Rights / Erasure Wording (Rule 8 & Rule 14)
  const hasRetention = /\b(retention|how long we keep|stored for|legal hold|delete after)\b/i.test(
    policyCorpus
  );
  const hasRights =
    /\b(access|correct(?:ion)?|eras(?:e|ure)|delete your data|deletion request|data principal)\b/i.test(
      policyCorpus
    );

  if (privacyText && hasRetention) suggestedAnswers.retention_and_holds = true;
  if (privacyText && hasRights) suggestedAnswers.rights_erasure_receipts = true;

  checks.push({
    id: 'rights_and_retention_signals',
    rule: 'Rule 14 · Rights',
    title: 'Retention & data rights wording (access, correction, erasure)',
    status:
      privacyText && hasRetention && hasRights
        ? 'signal_found'
        : isJsRendered && !privacyText
          ? 'manual'
          : 'warning',
    summary:
      privacyText && hasRetention && hasRights
        ? 'Privacy page mentions both retention windows and data access/correction/erasure rights. Actual backend deletion still requires internal verification.'
        : 'Could not confirm both retention schedules and data principal rights wording from fetched HTML.',
    evidence: [
      hasRetention
        ? 'Retention / storage duration wording detected'
        : 'No retention schedule wording detected',
      hasRights
        ? 'Data access / correction / erasure wording detected'
        : 'No access / correction / erasure wording detected',
    ],
    linkedQuestionId: 'rights_erasure_receipts',
  });

  const counts = {
    signalFound: checks.filter((c) => c.status === 'signal_found').length,
    warning: checks.filter((c) => c.status === 'warning').length,
    manual: checks.filter((c) => c.status === 'manual').length,
  };

  return {
    scannedUrl,
    finalUrl,
    statusCode,
    scannedAt,
    ...(typeof durationMs === 'number' ? { durationMs } : {}),
    isJsRendered,
    privacyPageUrl: discoveredPrivacyUrl,
    privacyPageFetched: Boolean(privacyPage?.fetched),
    thirdPartyTrackers: trackers,
    counts,
    checks,
    suggestedAnswers,
    notExternallyVerifiable: NOT_EXTERNALLY_VERIFIABLE,
    disclaimer: SCAN_DISCLAIMER,
  };
}

export function exportWebsiteScanMarkdown(result: DpdpWebsiteScanResult): string {
  const lines = [
    '# DPDP Rules 2025 — Website Technical Signal Scan',
    '',
    `- **Scanned URL:** ${result.finalUrl}`,
    `- **HTTP Status:** ${result.statusCode}`,
    `- **Timestamp:** ${result.scannedAt}`,
    ...(typeof result.durationMs === 'number' ? [`- **Duration:** ${result.durationMs} ms`] : []),
    `- **JS-Rendered Shell Detected:** ${result.isJsRendered ? 'Yes' : 'No'}`,
    `- **Summary:** ${result.counts.signalFound} Signal Found · ${result.counts.warning} Warning · ${result.counts.manual} Manual Check`,
    '',
    `> ${result.disclaimer}`,
    '',
    '## Automated Public Signal Checks',
  ];

  for (const check of result.checks) {
    const tag =
      check.status === 'signal_found'
        ? 'SIGNAL FOUND'
        : check.status === 'warning'
          ? 'WARNING'
          : 'MANUAL CHECK';
    lines.push(`- [${tag}] **${check.rule} — ${check.title}**: ${check.summary}`);
    for (const ev of check.evidence) {
      lines.push(`  - ${ev}`);
    }
  }

  lines.push('', '## Cannot Be Verified Externally');
  for (const item of result.notExternallyVerifiable) {
    lines.push(`- ${item}`);
  }

  return lines.join('\n');
}
