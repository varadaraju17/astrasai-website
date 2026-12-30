import { createShield, createStreamingShieldGuard } from '../src/index.ts';

const shield = createShield({ profile: 'india-strict' });

const sample =
  'Customer ಆಧಾರ್ ೨೩೪೧ ೨೩೪೧ ೨೩೪೧, PAN ABCDE1234F, UPI demo@okaxis, API key sk-1234567890abcdefghij123456';

const result = shield.redact({ text: sample, blockHighRiskSecrets: false, mode: 'typed' });
console.log('Status:', result.status);
console.log('Protected:', result.protectedText);
console.log('Categories (counts only):', result.categories);

// Streaming SSE holdback guard (buffers 64-char tail so split tokens never leak raw)
const guard = createStreamingShieldGuard({ profile: 'india-strict' });
const out1 = guard.push('Call me at +91 98765');
const out2 = guard.push('43210 or email ops@example.invalid.');
const tail = guard.flush();
console.log('Stream output:', out1 + out2 + tail);
