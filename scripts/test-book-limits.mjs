import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { compose } from '../src/folio/compose.js';
import { stubCanvas, syntheticKey, withMockedFetch } from './fixtures/api-fixtures.mjs';
import { generateSyntheticWeddingCollection as generate, assertNoPersonalData } from './fixtures/synthetic-wedding.mjs';

const chapters = ['Preparation', 'Ceremony', 'Reception'].map((title, i) => ({
  id: 'chapter_' + (i + 1), title, cues: title, weight: 2,
}));
const report = [];
after(async () => {
  await mkdir('test-results', { recursive: true });
  await writeFile('test-results/book-limits-report.json', JSON.stringify(report, null, 2) + '\n');
});

function scenario(name, size, requestedSpreads, pins, options = {}) {
  test(name, async t => {
    stubCanvas(t);
    const fixture = generate({ size });
    const photos = fixture.photos.slice(0, options.count ?? size);
    const pinnedIds = pins(fixture);
    const saved = {
      id: 'original', pages: [{ chapter: 'chapter_1', ids: [photos[0].id], caption: 'Original' }],
      plan: { title: 'Wedding', live: true, chapters, pins: pinnedIds, length: requestedSpreads },
    };
    if (options.templates) saved.plan.templates = options.templates;
    if (options.automatic) delete saved.plan.length;
    const snapshot = structuredClone(saved);
    const collection = { id: 'synthetic', photos };
    if (options.rateLimits) t.mock.method(globalThis, 'setTimeout', fn => queueMicrotask(fn));
    await withMockedFetch({ photos, ...options }, async ({ calls }) => {
      let book, error;
      try {
        book = await compose(collection, saved.plan, syntheticKey, () => {});
      } catch (e) {
        error = e;
      }
      const pages = book?.pages ?? [];
      const ids = pages.flatMap(p => p.ids);
      const metrics = {
        name, requestedSpreads, plannedSpreads: book?.plan.length ?? null, actualSpreads: pages.length,
        pinnedIds: snapshot.plan.pins, missingPinIds: snapshot.plan.pins.filter(id => !ids.includes(id)),
        chapterCoverage: [...new Set(pages.map(p => p.chapter))],
        duplicateIds: [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))],
        attemptCount: calls.length, conflictCode: error?.name === 'BookConstraintConflictError' ? error.code : null,
        interruption: options.timeout || options.rateLimits ? error?.status ?? error?.name : null,
        savedEditionUnchanged: JSON.stringify(saved) === JSON.stringify(snapshot),
      };
      report.push(metrics);
      assert.deepEqual(saved, snapshot);
      assertNoPersonalData(calls);
      if (options.conflict) {
        assert.equal(calls.length, options.attempts ?? 0);
        assert.equal(error?.name, 'BookConstraintConflictError');
        assert.equal(error.code, options.conflict);
      } else if (options.timeout || options.rateLimits) {
        assert.equal(calls.length, options.attempts ?? (options.timeout ? 1 : 4));
        if (options.timeout) assert.equal(error?.name, 'AbortError');
        else assert.equal(error?.status, 429);
      } else {
        if (error) throw error;
        assert.notEqual(book.id, saved.id);
        assert.notEqual(book.plan.pins, saved.plan.pins);
        assert.equal(book.plan.length, requestedSpreads);
        assert.equal(pages.length, requestedSpreads);
        assert.ok(pages.every(p => p.ids.length >= 1 && p.ids.length <= 8));
        if (options.templates?.fourUp) {
          for (const { design, ids } of pages) {
            assert.ok([1, 4].includes(design.cut));
            assert.ok([0, 1, 4].includes(ids.length - design.cut));
          }
        }
        if (options.templates?.twoUp) {
          for (const { design, ids } of pages) {
            assert.equal(design.cut, 2);
            assert.equal(design.left, 'stacked');
            assert.ok(ids.length === 2 || ids.length === 4);
            assert.equal(design.right, ids.length === 2 ? 'blank' : 'stacked');
          }
        }
        assert.deepEqual(metrics.missingPinIds, []);
        assert.deepEqual(metrics.duplicateIds, []);
        assert.deepEqual(metrics.chapterCoverage, chapters.map(c => c.id));
        assert.equal(calls.filter(c => c.kind === 'classification').length, size);
        assert.ok(calls.some(c => c.kind === 'proof'));
        assert.ok(calls.length <= size + fixture.manifest.bursts.length * 2 + 3 * Math.ceil(requestedSpreads / 4));
      }
    });
  });
}

const none = () => [];
scenario('large collection', 1000, 20, f => f.pins);
scenario('wedding', 200, 13, f => [f.pins[0], f.manifest.bursts[0][1], f.pins[2], ...f.manifest.rareMoments]);
scenario('explicit above twenty', 100, 21, f => f.pins);
scenario('automatic default', 100, 54, none, { automatic: true });
scenario('full capacity', 100, 3, f => [0, 34, 67].flatMap(i => f.photos.slice(i, i + 8).map(p => p.id)));
scenario('tight budget', 20, 15, none);
scenario('insufficient', 20, 13, none, { count: 12, conflict: 'INSUFFICIENT_IMAGES' });
scenario('excess pins', 100, 3, f => f.photos.slice(0, 25).map(p => p.id), { conflict: 'EXCESS_PINS' });
scenario('unknown pin', 20, 10, () => ['syn_20_99'], { conflict: 'UNKNOWN_PIN' });
scenario('invalid length', 100, 121, none, { conflict: 'INVALID_LENGTH' });
scenario('timeout', 20, 10, none, { timeout: true });
scenario('rate limit', 20, 10, none, { rateLimits: 4 });
scenario('burst timeout', 20, 10, none, { timeout: 'burst', attempts: 21 });
scenario('proof timeout', 20, 10, none, { timeout: 'proof', attempts: 23 });

scenario('quality shortage', 20, 20, none, { conflict: 'INSUFFICIENT_IMAGES', attempts: 6 });
scenario('chapter capacity', 20, 1, f => [f.photos[0].id, f.photos[7].id], { conflict: 'EXCESS_PINS', attempts: 8 });

const twoUpOnly = { twoUp: true };
scenario('two-up only', 100, 3, f => [0, 34, 67].flatMap(i => f.photos.slice(i, i + 3).map(p => p.id)),
  { templates: twoUpOnly });
scenario('two-up overflow', 100, 3, f => f.photos.slice(0, 13).map(p => p.id),
  { templates: twoUpOnly, conflict: 'EXCESS_PINS' });
scenario('no enabled layouts', 100, 3, f => f.pins, { templates: {}, conflict: 'LAYOUT_CONFLICT' });
scenario('automatic ceiling', 500, 120, none, { automatic: true });
scenario('mixed single and grid', 100, 6, f => [0, 34, 67].flatMap(i => f.photos.slice(i, i + 7).map(p => p.id)),
  { templates: { fullPage: true, fourUp: true } });
