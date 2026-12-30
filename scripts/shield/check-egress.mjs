#!/usr/bin/env node
/**
 * Astras AI Shield — Outbound AI Egress Inventory & Regression Gate
 * Scans TypeScript and Python source for direct external LLM provider URLs
 * and confirms every transport file enforces Shield/piiGuard protection.
 *
 * Usage: node scripts/shield/check-egress.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TARGET_DIRS = ['src', 'backend/app'];
const EXTENSIONS = new Set(['.ts', '.tsx', '.py']);

const PROVIDER_URL_RE =
  /generativelanguage\.googleapis\.com|api\.groq\.com|openrouter\.ai|api\.openai\.com|api\.anthropic\.com|api\.together\.xyz|api\.mistral\.ai|api\.cerebras\.ai/;

const GUARD_IMPORT_RE =
  /shield\/egressGuard|shield\/engine|protectOutbound|redactPiiText|piiGuard|shield_policy|redact_outbound/;

// Explicitly reviewed files that receive already-guarded context or are wrapper helpers
const ALLOWLIST = new Map();

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__pycache__' || entry.name === '.next') {
        continue;
      }
      walk(full, out);
    } else if (EXTENSIONS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

const files = TARGET_DIRS.flatMap((d) => walk(path.join(ROOT, d)));
const results = [];
let unguardedCount = 0;

for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');
  if (!PROVIDER_URL_RE.test(content)) continue;

  const hasGuard = GUARD_IMPORT_RE.test(content);
  const allowReason = ALLOWLIST.get(rel);
  const status = hasGuard ? 'GUARDED' : allowReason ? 'ALLOWLISTED' : 'UNGUARDED';
  if (status === 'UNGUARDED') unguardedCount += 1;
  results.push({ file: rel, status, note: allowReason || '' });
}

results.sort((a, b) => a.file.localeCompare(b.file));
console.log(`Astras AI Shield Egress Check (${results.length} outbound provider file(s)):`);
for (const r of results) {
  console.log(`  [${r.status}] ${r.file}${r.note ? ` — ${r.note}` : ''}`);
}

if (unguardedCount > 0) {
  console.error(`\nFAIL: ${unguardedCount} unguarded outbound AI transport file(s) found.`);
  process.exit(1);
}
console.log('\nPASS: All outbound AI provider transport files reference a Shield/PII guard.');
