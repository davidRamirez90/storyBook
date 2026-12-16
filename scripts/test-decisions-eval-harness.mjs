import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { installObserver, instrument } from '../tests/e2e/helpers/decisions-observer.mjs';
import { brief, pool, pins, title, length } from './fixtures/staged-wedding-eval.mjs';
import { writeReview } from './decisions-eval-review.mjs';
import { chronological } from './decisions-eval-baseline.mjs';
import {
  caps,
  clean,
  decisions,
  dummy,
  forwarder,
  imageHash,
  origin,
  planning,
} from '../tests/e2e/helpers/decisions-forwarder.mjs';
import { fakeUpstream } from '../tests/e2e/helpers/fake-decisions-upstream.mjs';

const key = 'FAKE_DECISIONS_KEY_SENTINEL_UNIT';
const start = {
  method: 'POST',
  url: origin + planning,
  headers: { 'x-goog-api-key': dummy, 'content-type': 'application/json' },
  body: JSON.stringify({ contents: [{ parts: [{ text: `Story thread description: "Tell the story from beginning to end.\n${brief}"` }] }] }),
};
const photo = {
  ...start,
  url: origin + decisions,
  body: JSON.stringify({
    model: 'gemini-decision-1',
    input: [{ type: 'image', resolution: 'low', mime_type: 'image/jpeg', data: '/9j/' }],
    questions: { story_chapter: { type: 'choice', criteria: { chapter_1: 'A' } } },
  }),
};
const gate = (mode, options) => forwarder({ key, fake: fakeUpstream(key, mode), ...options });

test('reject other routes, query credentials, methods, redirects and leaked artifacts', async () => {
  for (const patch of [
    { method: 'GET' },
    { url: start.url + '?key=x' },
    { url: start.url + '/' },
    { url: 'https://example.org' + planning },
    { headers: {} },
    { headers: { ...start.headers, authorization: 'unexpected' } },
    { headers: { ...start.headers, 'x-goog-api-key': 'wrong' } },
    { headers: { ...start.headers, 'content-type': 'text/plain' } },
  ]) {
    const f = gate();
    assert.equal((await f.send({ ...start, ...patch })).status, 400);
    assert.equal(f.report.calls.length, 0);
  }
  assert.throws(() => clean('artifact' + key, key), /credential-leak/);
  const redirect = gate(null, { fake: async () => Response.redirect('https://example.org') });
  assert.equal((await redirect.send(start)).status, 400);
});

test('reject substituted images before sending, even on an allowed route', async () => {
  const f = gate();
  f.bindAssets(pool.map(() => ({ hash: imageHash('data:image/jpeg;base64,/9j/expected') })));
  await f.send(start);
  assert.equal((await f.send(photo)).status, 400);
  assert.equal(f.report.failure, 'blocked-payload');
  assert.equal(f.report.calls.length, 1);
});

test('hard budgets, terminal failures and zero retries', async () => {
  assert.throws(() => forwarder({ key }), /wrong-upstream/);
  assert.throws(() => gate(null, { limits: { ...caps, maxRetries: 1 } }), /retry-budget/);
  assert.throws(() => gate(null, { limits: { ...caps, maxTotalCalls: 35 } }), /invalid-budget/);
  let time = 0;
  const slow = gate(null, { now: () => time, fake: async (req) => {
    time += caps.maxElapsedMs;
    return fakeUpstream(key)(req);
  } });
  assert.equal((await slow.send(start)).status, 400);
  assert.equal(slow.report.failure, 'deadline');
  const once = gate(null, { limits: { ...caps, maxTotalCalls: 1 } });
  await once.send(start);
  assert.equal((await once.send(photo)).status, 400);
  assert.equal(once.report.failure, 'call-budget');
  for (const limits of [{ maxImages: 17 }, { maxTotalCalls: 0 }, { maxElapsedMs: 0 }]) {
    const f = gate(null, { limits: { ...caps, ...limits } });
    assert.equal((await f.send(start)).status, 400);
    assert.equal(f.report.calls.length, 0);
  }
  for (const mode of ['500', 'malformed', 'missing', 'unknown', 'echo']) {
    const f = gate(mode);
    assert.equal((await f.send(start)).status, 200);
    assert.equal((await f.send(photo)).status, 400);
    assert.equal((await f.send(photo)).status, 400);
    assert.equal(f.report.calls.length, 2);
    if (mode === 'echo') assert.equal(f.report.failure, 'credential-leak');
    assert.throws(() => f.verify(false));
    assert(f.report.stages.classification.fallbackDetected);
    assert.equal(f.report.verdict, null);
    clean(JSON.stringify(f.report), key);
  }
});

test('real edition pipeline requires every stage, rejects fake live and records burst and proof fallback', async (t) => {
  const hooks = registerHooks({
    load(url, context, next) {
      const loaded = next(url, context);
      if (!url.includes('/src/')) return loaded;
      return { ...loaded, source: instrument(loaded.source.toString(), url.split('/src/').at(-1)) };
    },
  });
  t.after(() => {
    hooks.deregister();
    delete globalThis.__folioEval;
  });
  const { compose, newBrief, propose } = await import('../src/folio/compose.js');
  // Canvas drawing is covered by Chromium. Keep actual question generation and API clients here.
  const ctx = new Proxy(
    { createLinearGradient: () => ({ addColorStop() {} }) },
    { get: (obj, k) => obj[k] ?? (() => {}) },
  );
  globalThis.document = {
    createElement: () => ({ getContext: () => ctx, toDataURL: () => 'data:image/jpeg;base64,/9j/' }),
  };
  t.after(() => delete globalThis.document);
  const assets = pool.map(({ name, minute }, i) => ({
    name,
    id: name,
    exifTime: 1000000 + minute * 60000,
    filenameSeq: i * 10,
    width: 720,
    height: 480,
    aspect: 'landscape',
    base64NoPrefix: '/9j/',
    dataUrl: 'data:image/jpeg;base64,/9j/',
    fingerprint: {
      vec: Array.from({ length: 18 }, (_, j) => Number(j === (i === 2 ? 1 : i === 5 || i === 6 ? 4 : i))),
      luma: 0.5,
      warmth: 0.1,
    },
  }));
  const original = globalThis.fetch;
  t.after(() => (globalThis.fetch = original));
  let device;
  for (const mode of ['device', 'happy', 'ignored-proof', 'burst-fallback', 'proof-fallback']) {
    const f = gate(mode);
    installObserver(mode === 'ignored-proof');
    f.bindAssets(assets.map((p) => ({ hash: imageHash(p.dataUrl) })));
    globalThis.fetch = async (url, options) => {
      const result = await f.send({ url, ...options });
      return Response.json(result.json, { status: result.status });
    };
    const plan = await propose(
      { ...newBrief(false), title, prompt: brief, pins, length, live: mode !== 'device' },
      dummy,
    );
    const book = await compose({ id: 'synthetic', photos: assets }, plan, dummy, () => {});
    const { evidence } = globalThis.__folioEval;
    assert.equal(book.pages.length, length);
    const draft = {
      assets, files: pool, ms: 10,
      spreads: book.pages.map(({ ids, design, chapter }) => ({ photos: ids, design, chapter: mode + chapter })),
    };
    if (mode === 'device') {
      device = draft;
      assert.equal(f.report.calls.length, 0);
      const layouts = book.pages.map(({ ids, design }) => ({ photos: ids, design }));
      const baseline = chronological(assets.toReversed(), layouts);
      const names = baseline.flatMap((s) => s.photos);
      assert.deepEqual(names, names.toSorted());
      assert(pins.every((name) => names.includes(name)));
      assert.deepEqual(
        baseline.map((s) => s.photos.length),
        layouts.map((s) => s.photos.length),
      );
    } else if (mode === 'happy') {
      f.verify(false, evidence, book);
      assert.equal(f.report.consumptionVerified, true);
      const packet = {};
      await writeReview(device, draft, f.report.mode, (name, data) => { packet[name] = data; });
      const { mapping } = packet['unblind-key.json'];
      assert.deepEqual(Object.values(mapping).map((v) => v.method).sort(), ['chronological', 'device', 'offline-fake']);
      for (const label of 'ABC') {
        const arm = packet['arm-' + label + '.json'];
        assert.equal(arm.spreads.length, 10);
        assert.doesNotMatch(JSON.stringify(arm), /device|happy|chronological|offline-fake/);
        assert.equal(packet['scorecard.json'].scores[label].pinRetention, '2/2');
      }
      assert.doesNotMatch(packet['scorecard.md'], /device|happy|chronological|offline-fake/);
      assert.equal(f.report.verdict, null);
      assert.throws(() => f.verify(true), /wrong-upstream/);
      assert.throws(() => f.verify(false, evidence, { ...book, pages: [] }), /unverified-consumption/);
      assert.throws(() => f.verify(false), /unverified-consumption/);
      assert.equal(f.report.verdict, null);
    } else if (mode === 'ignored-proof') {
      assert.throws(() => f.verify(false, evidence, book), /unverified-consumption/);
      assert.equal(f.report.transport, 'provider-requests-verified');
      assert(f.report.calls.every((call) => call.status === 200));
      const proof = f.report.stages.proofCritic;
      assert(proof.consumed > 0 && proof.local > 0 && proof.fallbackDetected);
      assert.equal(proof.consumed, proof.answered - 1);
      assert.equal(f.report.verdict, null);
    } else {
      assert.throws(() => f.verify(false));
      const stage = mode === 'burst-fallback' ? 'burstDedup' : 'proofCritic';
      assert.equal(f.report.stages.classification.answered, 18);
      assert.equal(f.report.stages[stage].failed, 1);
      assert(f.report.stages[stage].fallbackDetected);
      assert.equal(f.report.verdict, null);
    }
  }
});

test('missing stages cannot pass verification', async () => {
  const f = gate();
  await f.send(start);
  assert.throws(() => f.verify(false), /missing-stage/);
  assert(f.report.stages.classification.fallbackDetected);
  assert.equal(f.report.verdict, null);
});
