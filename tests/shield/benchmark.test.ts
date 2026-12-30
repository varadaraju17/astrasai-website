import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { createShield } from '@/lib/shield';

function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const INDIC_MAP: Record<'hi' | 'kn' | 'te' | 'fw', string> = {
  hi: '०१२३४५६७८९',
  kn: '೦೧೨೩೪೫೬೭೮೯',
  te: '౦౧౨౩౪౫౬౭౮౯',
  fw: '０１２３４５６７８９',
};

const toScriptDigits = (str: string, script: keyof typeof INDIC_MAP) =>
  str.replace(/\d/g, (d) => INDIC_MAP[script][Number(d)]);

const BASE36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function synthGstin(pan: string, state = '29'): string {
  const first14 = `${state}${pan}1Z`;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = BASE36.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return first14 + BASE36[(36 - (sum % 36)) % 36];
}

function randPan(i: number): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const ent = 'PCHFATBLJG';
  const l = (n: number) => letters[(i * 7 + n * 13) % letters.length];
  const d = String(1000 + ((i * 37) % 8999));
  return `${l(1)}${l(2)}${l(3)}${ent[i % ent.length]}${l(4)}${d}${l(5)}`;
}

function synthAadhaar(i: number): string {
  const start = 2 + (i % 8);
  const body = String(10000000000 + ((i * 9876543) % 89999999999)).slice(0, 11);
  const full = `${start}${body}`;
  return `${full.slice(0, 4)} ${full.slice(4, 8)} ${full.slice(8, 12)}`;
}

const PSP_HANDLES = [
  'upi',
  'okaxis',
  'okicici',
  'oksbi',
  'okhdfcbank',
  'ybl',
  'ibl',
  'axl',
  'paytm',
  'apl',
];

const CLEAN_TEMPLATES = [
  'Order #20261231{N} shipped via courier yesterday.',
  'Please review the Q{Q} roadmap deck before Friday standup.',
  'Our office opens at 9:30 AM and closes at 6:30 PM IST.',
  'Invoice total is ₹{AMT} including 18% GST for 3 deliverables.',
  'Release tag v4.2.{Q} passed 317 unit tests in 2.97 seconds.',
  'Use the dark mode toggle in the top bar to switch themes.',
  'We support Next.js 16, React 19, FastAPI, and Upstash Redis.',
  'Meeting moved from Room 402 to Conference Hall B at 11 AM.',
  'Deployment completed for build #{N} without any warnings.',
  'Thank you for sharing the PDF summary of our design workshop.',
];

interface BenchCase {
  lang: string;
  text: string;
  expect: string[];
}

function buildDataset(): BenchCase[] {
  const rng = createRng(20261231);
  const pick = <T>(arr: T[]) => arr[Math.floor(rng() * arr.length)];
  const cases: BenchCase[] = [];

  for (let i = 0; i < 120; i++) {
    const aad = synthAadhaar(i + 1);
    const pan = randPan(i + 1);
    const gst = synthGstin(pan, pick(['27', '29', '07', '33']));
    const upi = `user${i}@${pick(PSP_HANDLES)}`;
    const email = `person${i}@example.invalid`;
    const phone = `+91 ${9 - (i % 4)}${String(100000000 + ((i * 1234567) % 899999999))}`;
    const list: BenchCase[] = [
      { lang: 'en', text: `My Aadhaar number is ${aad}.`, expect: ['aadhaar'] },
      { lang: 'en', text: `Please verify PAN ${pan} for onboarding.`, expect: ['pan'] },
      { lang: 'en', text: `Billing GSTIN: ${gst}`, expect: ['gstin'] },
      { lang: 'en', text: `Pay invoice using UPI ${upi}`, expect: ['upi'] },
      { lang: 'en', text: `Reach out at ${email} anytime.`, expect: ['email'] },
      { lang: 'en', text: `Call me on ${phone} tomorrow.`, expect: ['phone'] },
    ];
    cases.push(list[i % 6]);
  }

  for (let i = 0; i < 120; i++) {
    const aad = synthAadhaar(i + 200);
    const pan = randPan(i + 200);
    const upi = `rahul.${i}@${pick(PSP_HANDLES)}`;
    const phone = `9${String(100000000 + ((i * 4444441) % 899999999))}`;
    const list: BenchCase[] = [
      { lang: 'hinglish', text: `Mera aadhar card no ${aad} hai`, expect: ['aadhaar'] },
      { lang: 'hinglish', text: `Bhai mera PAN card ${pan} check karo`, expect: ['pan'] },
      { lang: 'hinglish', text: `Payment is UPI ID pe bhejo: ${upi}`, expect: ['upi'] },
      { lang: 'hinglish', text: `Mera mobile number ${phone} pe call karna`, expect: ['phone'] },
    ];
    cases.push(list[i % 4]);
  }

  for (let i = 0; i < 80; i++) {
    const aad = toScriptDigits(synthAadhaar(i + 400), 'hi');
    const pan = randPan(i + 400);
    const upi = `anita${i}@upi`;
    const otp = toScriptDigits(String(100000 + ((i * 733) % 899999)), 'hi');
    const list: BenchCase[] = [
      { lang: 'hi', text: `मेरा आधार नंबर ${aad} है`, expect: ['aadhaar'] },
      { lang: 'hi', text: `मेरा पैन कार्ड ${pan} है`, expect: ['pan'] },
      { lang: 'hi', text: `यूपीआई भुगतान: ${upi}`, expect: ['upi'] },
      { lang: 'hi', text: `मेरा ओटीपी: ${otp}`, expect: ['otp_pin'] },
    ];
    cases.push(list[i % 4]);
  }

  for (let i = 0; i < 80; i++) {
    const aad = toScriptDigits(synthAadhaar(i + 600), 'kn');
    const pan = randPan(i + 600);
    const upi = `kiran${i}@okhdfcbank`;
    const acct = toScriptDigits(String(100000000000 + i * 9191), 'kn');
    const list: BenchCase[] = [
      { lang: 'kn', text: `ಆಧಾರ್: ${aad}`, expect: ['aadhaar'] },
      { lang: 'kn', text: `ನನ್ನ ಪ್ಯಾನ್ ಸಂಖ್ಯೆ ${pan}`, expect: ['pan'] },
      { lang: 'kn', text: `ಯುಪಿಐ ಐಡಿ ${upi}`, expect: ['upi'] },
      { lang: 'kn', text: `ಬ್ಯಾಂಕ್ ಖಾತೆ ${acct}`, expect: ['bank_account'] },
    ];
    cases.push(list[i % 4]);
  }

  for (let i = 0; i < 80; i++) {
    const aad = synthAadhaar(i + 800);
    const pan = randPan(i + 800);
    const upi = `deepa${i}@ybl`;
    const email = `deepa${i}@example.invalid`;
    const list: BenchCase[] = [
      { lang: 'kanglish', text: `Nanna aadhaara number ${aad} ide`, expect: ['aadhaar'] },
      { lang: 'kanglish', text: `PAN card detail ${pan} kalside`, expect: ['pan'] },
      { lang: 'kanglish', text: `Duddanna ${upi} ge send maadi`, expect: ['upi'] },
      { lang: 'kanglish', text: `Email ID ${email} ge reply maadi`, expect: ['email'] },
    ];
    cases.push(list[i % 4]);
  }

  for (let i = 0; i < 60; i++) {
    const aad = synthAadhaar(i + 1000);
    const pan = randPan(i + 1000);
    const upi = `mix${i}@okicici`;
    const email = `mix${i}@example.invalid`;
    cases.push({
      lang: 'mixed',
      text: `Customer Aadhaar ${aad}, PAN ${pan}, UPI ${upi}, Email ${email}.`,
      expect: ['aadhaar', 'pan', 'upi', 'email'],
    });
  }

  for (let i = 0; i < 60; i++) {
    const rawAad = synthAadhaar(i + 1200);
    const fwAad = toScriptDigits(rawAad, 'fw');
    const teAad = toScriptDigits(rawAad, 'te');
    const zwAad = rawAad.replace(' ', '\u200B ');
    const list: BenchCase[] = [
      { lang: 'obfuscated', text: `Aadhaar: ${fwAad}`, expect: ['aadhaar'] },
      { lang: 'obfuscated', text: `Aadhaar: ${teAad}`, expect: ['aadhaar'] },
      { lang: 'obfuscated', text: `Aadhaar: ${zwAad}`, expect: ['aadhaar'] },
    ];
    cases.push(list[i % 3]);
  }

  for (let i = 0; i < 60; i++) {
    const text = CLEAN_TEMPLATES[i % CLEAN_TEMPLATES.length]
      .replace('{N}', String(100 + i))
      .replace('{Q}', String((i % 4) + 1))
      .replace('{AMT}', String(15000 + i * 500));
    cases.push({ lang: 'clean', text, expect: [] });
  }

  return cases;
}

describe('Astras AI Shield — 660-Case Synthetic Multilingual Benchmark', () => {
  it('meets MVP precision, recall, FPR, and latency gates with zero LLM tokens', () => {
    const cases = buildDataset();
    const shield = createShield({ profile: 'india-strict' });

    const perCat = new Map<string, { tp: number; fp: number; fn: number }>();
    const getCat = (k: string) => {
      if (!perCat.has(k)) perCat.set(k, { tp: 0, fp: 0, fn: 0 });
      return perCat.get(k)!;
    };

    let tp = 0;
    let fp = 0;
    let fn = 0;
    let cleanTotal = 0;
    let cleanFp = 0;
    const latenciesMs: number[] = [];

    for (const c of cases) {
      const t0 = performance.now();
      const dets = shield.detect(c.text);
      latenciesMs.push(performance.now() - t0);

      const expected = new Map<string, number>();
      for (const e of c.expect) expected.set(e, (expected.get(e) ?? 0) + 1);
      const found = new Map<string, number>();
      for (const d of dets) found.set(d.type, (found.get(d.type) ?? 0) + 1);

      if (c.lang === 'clean') {
        cleanTotal += 1;
        if (dets.length > 0) cleanFp += 1;
      }

      const types = new Set([...expected.keys(), ...found.keys()]);
      for (const t of types) {
        const exp = expected.get(t) ?? 0;
        const got = found.get(t) ?? 0;
        const cTp = Math.min(exp, got);
        const cFp = Math.max(0, got - exp);
        const cFn = Math.max(0, exp - got);
        const row = getCat(t);
        row.tp += cTp;
        row.fp += cFp;
        row.fn += cFn;
        tp += cTp;
        fp += cFp;
        fn += cFn;
      }
    }

    latenciesMs.sort((a, b) => a - b);
    const p50 = latenciesMs[Math.floor(latenciesMs.length * 0.5)];
    const p95 = latenciesMs[Math.floor(latenciesMs.length * 0.95)];
    const precision = tp / Math.max(1, tp + fp);
    const recall = tp / Math.max(1, tp + fn);
    const f1 = (2 * tp) / Math.max(1, 2 * tp + fp + fn);
    const fpr = cleanFp / Math.max(1, cleanTotal);

    console.log(
      `[SHIELD-BENCH] cases=${cases.length} P=${(precision * 100).toFixed(2)}% R=${(recall * 100).toFixed(2)}% F1=${(f1 * 100).toFixed(2)}% cleanFPR=${(fpr * 100).toFixed(2)}% p50=${p50.toFixed(3)}ms p95=${p95.toFixed(3)}ms`
    );
    for (const [cat, v] of [...perCat.entries()].sort()) {
      console.log(`  [CAT] ${cat} TP=${v.tp} FP=${v.fp} FN=${v.fn}`);
    }

    expect(cases).toHaveLength(660);
    expect(precision).toBeGreaterThanOrEqual(0.98);
    expect(recall).toBeGreaterThanOrEqual(0.98);
    expect(fpr).toBeLessThanOrEqual(0.02);
    expect(p95).toBeLessThan(20);
  });
});
