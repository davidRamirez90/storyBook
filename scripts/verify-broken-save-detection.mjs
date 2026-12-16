import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const dir = mkdtempSync(join(tmpdir(), 'save-proof-'));
const proof = join(dir, 'result');
try {
  const cli = join(dirname(createRequire(import.meta.url).resolve('playwright/package.json')), 'cli.js');
  const run = spawnSync(process.execPath, [cli, 'test', '--project=chromium-desktop'], {
    stdio: 'inherit',
    env: { ...process.env, INJECT_BROKEN_SAVE: '1', SAVE_PROOF_FILE: proof },
  });
  if (run.status !== 1 || !existsSync(proof)) throw Error('Missing expected reload failure or abort warning');
  console.log('Confirmed both the save warning and detection of a silently dropped edit on reload.');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
