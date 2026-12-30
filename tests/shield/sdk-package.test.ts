import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createShield, createStreamingShieldGuard } from '../../packages/shield-sdk/src/index';

describe('@astrasai/shield private SDK package', () => {
  it('stays private with zero runtime dependencies and zero framework imports', () => {
    const pkgPath = path.resolve(process.cwd(), 'packages/shield-sdk/package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
      private: boolean;
      dependencies: Record<string, string>;
      peerDependencies: Record<string, string>;
    };
    expect(pkg.private).toBe(true);
    expect(Object.keys(pkg.dependencies)).toHaveLength(0);
    expect(Object.keys(pkg.peerDependencies)).toHaveLength(0);

    const entrySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'packages/shield-sdk/src/index.ts'),
      'utf8'
    );
    expect(entrySrc).not.toMatch(/from ['"](next|react|firebase|@upstash|@sentry)/);
  });

  it('redacts Indic/Indian identifiers and guards split streaming chunks with zero network', () => {
    const shield = createShield({ profile: 'india-strict' });
    const res = shield.redact({
      text: 'ಆಧಾರ್ ೨೩೪೧ ೨೩೪೧ ೨೩೪೧, UPI demo@okaxis, GSTIN 29ABCDE1234F1Z5',
      blockHighRiskSecrets: true,
      mode: 'typed',
    });
    expect(res.status).toBe('protected');
    expect(res.protectedText).toContain('[AADHAAR_1]');
    expect(res.protectedText).toContain('[UPI_1]');
    expect(res.protectedText).toContain('[GSTIN_1]');

    const guard = createStreamingShieldGuard({ profile: 'india-strict' });
    const combined =
      guard.push('PAN is ABCDE') + guard.push('1234F for verification.') + guard.flush();
    expect(combined).not.toContain('ABCDE1234F');
    expect(combined).toContain('[PAN_1]');
  });
});
