import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { clean } from '../tests/e2e/helpers/decisions-forwarder.mjs';

const summary = [];
for (const mode of ['happy', 'ignored-proof', 'burst-fallback', 'proof-fallback']) {
  const key = 'FAKE_DECISIONS_KEY_SENTINEL_' + randomUUID();
  const result = spawnSync(process.execPath, ['scripts/run-decisions-eval.mjs', '--offline', mode], {
    env: { ...process.env, FOLIO_GEMINI_DECISIONS_API_KEY: key },
    encoding: 'utf8',
    timeout: 200000,
  });
  if (result.error) throw result.error;
  const output = clean(result.stdout + result.stderr, key);
  const dir = output.match(/test-results\/decisions-eval\/[a-f0-9]+/)?.[0];
  assert(dir, 'Missing evaluation report');
  const read = (file) => JSON.parse(readFileSync(dir + '/' + file, 'utf8'));
  for (const file of readdirSync(dir, { recursive: true })) {
    assert(!/\.(zip|webm|png|trace)$/.test(file));
    clean(readFileSync(dir + '/' + file, 'latin1'), key);
  }
  const report = read('stage-report.json');
  assert.equal(report.mode, 'offline-fake');
  assert.notEqual(report.phase, 'launch', 'Chromium could not launch. Check browser installation and sandbox permissions.');
  assert.equal(
    report.calls.filter((c) => c.stage === 'classification' && c.outcome === 'answered').length,
    18,
    'The browser journey failed before completing classification. See ' + dir,
  );
  assert.equal(report.verdict, null);
  assert.equal(report.onDevice.calls, 0);
  assert.equal(report.retries, 0);
  const files = readdirSync(dir);
  if (mode !== 'happy') {
    const stage = mode === 'burst-fallback' ? 'burstDedup' : 'proofCritic';
    assert.equal(result.status, 1);
    assert(!files.some((file) => /^(scorecard\.|unblind-key\.|arm-)/.test(file)));
    assert(report.stages[stage].fallbackDetected);
    if (mode === 'ignored-proof') {
      assert.equal(report.failure, 'unverified-consumption');
      assert.equal(report.transport, 'provider-requests-verified');
      assert(report.calls.every((call) => call.status === 200));
      const proof = report.stages.proofCritic;
      assert(proof.consumed > 0 && proof.local > 0);
      assert.equal(proof.consumed, proof.answered - 1);
    } else {
      assert.equal(report.failure, 'http-error');
      assert.equal(report.stages[stage].failed, 1);
      assert.equal(report.calls.at(-1).stage, stage);
      assert.equal(report.calls.at(-1).status, 500);
    }
  } else {
    assert.equal(result.status, 0);
    assert.equal(report.consumptionVerified, true);
    assert.equal(report.failure, null);
    assert.equal(report.phase, 'complete');
    assert(Object.values(report.stages).every((stage) => stage.answered && !stage.fallbackDetected));
    assert(files.includes('scorecard.md'));
    assert.deepEqual(Object.keys(read('unblind-key.json').mapping), ['A', 'B', 'C']);
    assert.deepEqual(Object.keys(read('scorecard.json').scores), ['A', 'B', 'C']);
    for (const label of 'ABC') {
      const arm = read('arm-' + label + '.json');
      assert.equal(arm.spreads.length, 10);
      assert.doesNotMatch(JSON.stringify(arm), /offline-fake|device|gemini|chronological|provenance/i);
    }
  }
  summary.push({ mode, transport: report.transport, consumptionVerified: report.consumptionVerified, failure: report.failure, stages: report.stages, verdict: report.verdict });
  writeFileSync('test-results/decisions-eval/ci-summary.json', clean(JSON.stringify(summary, null, 2), key) + '\n');
  console.log('Verified offline ' + mode + ' in ' + dir);
}
