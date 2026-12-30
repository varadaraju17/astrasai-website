#!/usr/bin/env node
/**
 * Runs the canonical Vitest 660-case synthetic multilingual Shield benchmark
 * (single source of truth in tests/shield/benchmark.test.ts).
 */
import { spawnSync } from 'node:child_process';

const res = spawnSync('npx', ['vitest', 'run', 'tests/shield/benchmark.test.ts'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(res.status ?? 1);
