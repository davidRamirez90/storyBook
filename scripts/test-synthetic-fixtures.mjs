import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { generateSyntheticWeddingCollection as generate, assertNoPersonalData } from './fixtures/synthetic-wedding.mjs';
import { syntheticKey, withMockedFetch, UnexpectedNetworkAccessError } from './fixtures/api-fixtures.mjs';
import { generateLayer2SchemaWithLLM } from '../src/photoBook.js';
import { fromGenerated, spreadPhotos } from '../src/editionPlan.js';
import { makeEdition } from '../src/editionEngine.js';
import { assessPhotoCulling } from '../src/photoCulling.js';
import { runStageABurstDedup, runStageBProofCritic } from '../src/refinementEngine.js';

function stubCanvas(t) {
  const noop = () => {};
  const ctx = {
    save: noop, restore: noop, beginPath: noop, rect: noop, clip: noop, drawImage: noop,
    fillRect: noop, fillText: noop, createLinearGradient: () => ({ addColorStop: noop }),
  };
  globalThis.document = {
    createElement: () => ({ getContext: () => ctx, toDataURL: () => 'data:image/jpeg;base64,c3lu' }),
  };
  globalThis.Image = class {
    width = 800;
    height = 600;
    set src(_) { this.onload(); }
  };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.Image;
  });
}

const plan = () => generateLayer2SchemaWithLLM('Synthetic wedding', syntheticKey, true);

async function replay({ photos, pins, manifest }) {
  return withMockedFetch({ photos }, async ({ calls }) => {
    const generated = await plan();
    assert.equal(generated.featuredChapter, 'chapter_2');
    const chapters = fromGenerated(generated);
    const dedup = await runStageABurstDedup({ photos, apiKey: syntheticKey, engineMode: 'gemini_vision' });
    const groups = [...manifest.duplicates, ...manifest.bursts];
    assert.equal(dedup.totalCalls, groups.length);
    assert.deepEqual(dedup.suppressedIds, new Set(groups.flatMap(group => group.slice(1))));
    const edition = await makeEdition(photos, { pins, chapters, live: true, length: 10 }, syntheticKey, () => {});
    assert.deepEqual(edition.answers, photos.map(p => ({ id: p.id, chapter: p.answers.story_chapter.choice })));
    assert.deepEqual(edition.spreads.filter(s => s.manual).flatMap(spreadPhotos).map(p => p.id), pins);
    const spreads = edition.spreads.map(s => spreadPhotos(s).map(p => p.id));
    assert.ok(spreads.length > pins.length);
    assert.ok(spreads.flat().every(id => !dedup.suppressedIds.has(id)));
    assert.equal(calls.filter(c => c.kind === 'classification').length, photos.length);
    assert.equal(calls.filter(c => c.kind === 'burst').length, groups.length * 2);
    assert.ok(calls.some(c => c.kind === 'proof' && c.payload.answers.sheet_coherence_score.score === 3));
    assertNoPersonalData(calls);
    return { calls, spreads };
  });
}

for (const size of [20, 100, 500, 1000]) {
  test(`seed 42, ${size} photos: identical IDs, fingerprints, manifests, API responses and spreads, no personal data`, async t => {
    stubCanvas(t);
    const a = generate({ size, seed: 42 });
    const b = generate({ size, seed: 42 });
    assert.deepEqual(a, b);
    assertNoPersonalData(a);
    const { photos, pins, manifest } = a;
    const byId = new Map(photos.map(p => [p.id, p]));
    assert.equal(byId.size, size);
    assert.ok(photos.every(p => p.fingerprint.vec instanceof Float32Array && p.fingerprint.vec.length === 432));
    assert.deepEqual(manifest.chapterCounts, Object.fromEntries(
      Object.entries(Object.groupBy(photos, p => p.answers.story_chapter.choice)).map(([k, v]) => [k, v.length])
    ));
    assert.ok(manifest.duplicates.length && manifest.bursts.length);
    for (const [first, second] of manifest.duplicates) {
      assert.deepEqual(byId.get(first).fingerprint, byId.get(second).fingerprint);
      assert.equal(byId.get(first).dataUrl, byId.get(second).dataUrl);
    }
    for (const group of manifest.bursts) {
      for (const [i, id] of group.slice(1).entries()) {
        const gap = byId.get(id).exifTime - byId.get(group[i]).exifTime;
        assert.ok(gap >= 3000 && gap <= 10000);
      }
    }
    assert.ok(manifest.missingTimestamps.length);
    assert.deepEqual(photos.filter(p => p.exifTime === null).map(p => p.id), manifest.missingTimestamps);
    assert.ok(photos.every(p => Number.isInteger(p.filenameSeq) && p.lastModified > 0));
    assert.ok(pins.length);
    assert.deepEqual(pins, manifest.rejectedPins);
    assert.deepEqual(photos.filter(p => assessPhotoCulling(p.answers).isCulled).map(p => p.id), pins);
    assert.equal(manifest.rareMoments.length, 2);
    assert.deepEqual(photos.filter(p => p.answers.is_signature_favorite_moment.noul > 0.9 &&
      p.answers.story_importance.score === 3).map(p => p.id), manifest.rareMoments);
    assert.deepEqual(await replay(a), await replay(b));
  });
}

test('Vision proof uses the returned score and issue flags', async t => {
  stubCanvas(t);
  const { photos } = generate({ size: 20 });
  await withMockedFetch({}, async ({ calls }) => {
    const result = await runStageBProofCritic({
      photos, engineMode: 'gemini_vision', apiKey: syntheticKey, maxPasses: 1,
      compileFn: () => ({ spreads: [{ type: 'twoPageSpread', photos: [photos[0]] }] }),
    });
    assert.equal(result.totalCalls, 1);
    assert.deepEqual(result.sheetReports, [{
      sheetIdx: 0, startSpreadIdx: 0, score: 3, dupFlag: 'none', cropFlag: 'none',
      moodFlag: 'none', weakFlag: 'none_all_strong',
    }]);
    assertNoPersonalData(calls);
  });
});

test('seed changes visual inputs and privacy checks reject injected data', () => {
  const first = generate({ size: 20, seed: 1 });
  assert.notDeepEqual(first.photos[0].fingerprint, generate({ size: 20, seed: 2 }).photos[0].fingerprint);
  for (const value of ['fixture@example.invalid', '/tmp/fixture', 'Bearer synthetic']) {
    assert.throws(() => assertNoPersonalData({ nested: [value] }));
  }
});

test('blocked unexpected GET https://unexpected.invalid/ is recorded even if caught', async () => {
  const url = 'https://unexpected.invalid/';
  const original = globalThis.fetch;
  await assert.rejects(withMockedFetch({}, async ({ blocked }) => {
    await assert.rejects(fetch(url), UnexpectedNetworkAccessError);
    assert.deepEqual(blocked, [url]);
  }), UnexpectedNetworkAccessError);
  assert.equal(globalThis.fetch, original);
});

test('timeout aborts immediately', async () => {
  await withMockedFetch({ timeout: true }, async ({ calls }) => {
    await assert.rejects(plan(), { name: 'AbortError' });
    assert.deepEqual(calls, [{ kind: 'planning', error: 'AbortError' }]);
  });
});

for (const rateLimits of [2, 4]) {
  test(`${rateLimits} rate limits exercise planning backoff`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    await withMockedFetch({ rateLimits }, async ({ calls }) => {
      const result = rateLimits === 4 ? assert.rejects(plan(), { status: 429 }) : plan();
      for (const delay of [1000, 2000, 4000].slice(0, rateLimits)) {
        await setImmediate();
        t.mock.timers.tick(delay);
      }
      const response = await result;
      if (rateLimits === 2) assert.equal(response.title, 'Synthetic wedding');
      assert.deepEqual(calls.map(c => c.status), rateLimits === 4 ? [429, 429, 429, 429] : [429, 429, 200]);
      assert.equal(calls[0].payload.error.status, 'RESOURCE_EXHAUSTED');
      assertNoPersonalData(calls);
    });
  });
}
