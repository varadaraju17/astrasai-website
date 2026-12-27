import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const VALID_STATUSES = [
  "VERIFIED",
  "UNVERIFIED",
  "LAB",
  "SIM",
  "PLANNED",
  "BLOCKED",
];
const EXPECTED_TOTAL = 160;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const conceptsPath = resolve(__dirname, "..", "docs", "concepts-160.json");

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

let data;
try {
  data = JSON.parse(readFileSync(conceptsPath, "utf8"));
} catch (err) {
  fail(`Failed to read or parse ${conceptsPath}: ${err.message}`);
}

if (!data || typeof data !== "object") {
  fail("Top-level JSON must be an object.");
}

if (!Array.isArray(data.concepts)) {
  fail("`concepts` must be an array.");
}

if (data.concepts.length !== EXPECTED_TOTAL) {
  fail(`Expected ${EXPECTED_TOTAL} concepts, got ${data.concepts.length}.`);
}

const seenIds = new Set();
const computedCounts = Object.fromEntries(VALID_STATUSES.map((s) => [s, 0]));

for (const [index, entry] of data.concepts.entries()) {
  if (!entry || typeof entry !== "object") {
    fail(`Concept at index ${index} is not an object.`);
  }

  const { id, domain, concept, status, evidence } = entry;

  if (!Number.isInteger(id) || id < 1 || id > EXPECTED_TOTAL) {
    fail(`Invalid id at index ${index}: ${String(id)} (must be integer 1..${EXPECTED_TOTAL}).`);
  }
  if (seenIds.has(id)) {
    fail(`Duplicate concept id: ${id}.`);
  }
  seenIds.add(id);

  if (typeof domain !== "string" || domain.trim().length === 0) {
    fail(`Concept #${id} has invalid or empty domain.`);
  }
  if (typeof concept !== "string" || concept.trim().length === 0) {
    fail(`Concept #${id} has invalid or empty concept name.`);
  }
  if (typeof evidence !== "string" || evidence.trim().length === 0) {
    fail(`Concept #${id} has invalid or empty evidence.`);
  }
  if (!VALID_STATUSES.includes(status)) {
    fail(`Concept #${id} has invalid status "${String(status)}".`);
  }

  computedCounts[status] += 1;
}

for (let expectedId = 1; expectedId <= EXPECTED_TOTAL; expectedId += 1) {
  if (!seenIds.has(expectedId)) {
    fail(`Missing concept id: ${expectedId}.`);
  }
}

if (!data.summary || typeof data.summary !== "object") {
  fail("Missing `summary` object.");
}
if (data.summary.total !== EXPECTED_TOTAL) {
  fail(`summary.total mismatch: expected ${EXPECTED_TOTAL}, got ${String(data.summary.total)}.`);
}
if (!data.summary.counts || typeof data.summary.counts !== "object") {
  fail("Missing `summary.counts` object.");
}

const summaryKeys = Object.keys(data.summary.counts);
for (const key of summaryKeys) {
  if (!VALID_STATUSES.includes(key)) {
    fail(`Unexpected status key in summary.counts: "${key}".`);
  }
}

const mismatches = [];
for (const status of VALID_STATUSES) {
  const reported = data.summary.counts[status];
  const computed = computedCounts[status];
  if (reported !== computed) {
    mismatches.push(`${status}: summary=${reported}, computed=${computed}`);
  }
}

const computedTotal = VALID_STATUSES.reduce((acc, s) => acc + computedCounts[s], 0);
if (computedTotal !== EXPECTED_TOTAL) {
  mismatches.push(`TOTAL: summary=${data.summary.total}, computed=${computedTotal}`);
}

const statusWidth = 12;
const countWidth = 7;
const pctWidth = 10;
const sep = `+${"-".repeat(statusWidth + 2)}+${"-".repeat(countWidth + 2)}+${"-".repeat(pctWidth + 2)}+`;

console.log(`160-Concept Audit Check (${data.generatedFrom} @ ${data.updatedAt})`);
console.log(sep);
console.log(
  `| ${"Status".padEnd(statusWidth)} | ${"Count".padStart(countWidth)} | ${"% of 160".padStart(pctWidth)} |`
);
console.log(sep);

for (const status of VALID_STATUSES) {
  const count = computedCounts[status];
  const pct = `${((count / EXPECTED_TOTAL) * 100).toFixed(2)}%`;
  console.log(
    `| ${status.padEnd(statusWidth)} | ${String(count).padStart(countWidth)} | ${pct.padStart(pctWidth)} |`
  );
}

console.log(sep);
console.log(
  `| ${"TOTAL".padEnd(statusWidth)} | ${String(computedTotal).padStart(countWidth)} | ${"100.00%".padStart(pctWidth)} |`
);
console.log(sep);

if (mismatches.length > 0) {
  fail(`Summary counts mismatch -> ${mismatches.join("; ")}`);
}

console.log("PASS: 160 concepts validated, IDs 1..160 unique, summary.counts match.");
