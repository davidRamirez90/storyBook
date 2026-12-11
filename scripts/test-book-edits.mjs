import test from 'node:test';
import assert from 'node:assert/strict';
import { asBook, changePage, exchange, layouts, resizePage, groupPages } from '../src/folio/book.js';

const photos = Array.from({ length: 9 }, (_, i) => ({ id: String(i) }));
const original = asBook(
  {
    title: 'Our day',
    chapters: [{ id: 'one', title: 'Vows' }],
    pins: ['1'],
    spreads: [
      {
        type: 'split',
        chapter: 'one',
        left: { photos: photos.slice(0, 2), template: 'twoUp', layoutDir: 'sideBySide' },
        right: { photos: [photos[2]], template: 'fullPage', styleVariant: 'bleed' },
      },
      { type: 'twoPageSpread', chapter: 'two', photos: [photos[3]] },
    ],
  },
  'test',
  photos,
);

test('each layout fits every photo on a spread, preserving page counts', () => {
  for (let n = 1; n <= 8; n++) {
    const choices = layouts({ ids: photos.slice(0, n).map((p) => p.id) });
    assert.ok(choices.length >= 2);
    for (const [, d] of choices) {
      if (d.panorama) {
        assert.equal(n, 1);
        continue;
      }
      const count = {
        matted: 1,
        blank: 0,
        bleed: 1,
        quietSolo: 1,
        mattedDiptych: 2,
        sideBySide: 2,
        stacked: 2,
        leftHero: 3,
        topHero: 3,
        grid: 4,
        tight: 4,
      };
      assert.equal(count[d.left], d.cut);
      assert.equal(count[d.right], n - d.cut);
    }
  }
});
test('restoring the design leaves a replacement and the other spread intact', () => {
  const edited = exchange(original, '0', '5');
  const changed = changePage(edited, 0, { design: layouts(edited.pages[0])[1][1] });
  const restored = changePage(changed, 0, { design: changed.pages[0].suggested });
  assert.deepEqual(restored.pages[0].design, { left: 'sideBySide', cut: 2, right: 'bleed' });
  assert.deepEqual(restored.pages[0].ids, ['5', '1', '2']);
  assert.deepEqual(original.pages[0].ids, ['0', '1', '2']);
  assert.equal(restored.pages[1], original.pages[1]);
});
test('cross-spread swaps preserve keeps, positions and uniqueness', () => {
  assert.throws(() => exchange(original, '1', '6'));
  const swapped = exchange(original, '1', '3');
  assert.deepEqual(swapped.pages[0].ids, ['0', '3', '2']);
  assert.deepEqual(swapped.pages[1].ids, ['1']);
  assert.equal(resizePage(swapped, 1, '1'), swapped);
  assert.equal(resizePage(original, 0, '1'), original);
  assert.equal(resizePage(original, 0, '3'), original);
  const added = resizePage(original, 1, '5');
  assert.deepEqual(added.pages[1].ids, ['3', '5']);
  assert.deepEqual(resizePage(added, 1, '5').pages[1].ids, ['3']);
  assert.equal(groupPages(added)[0].title, 'Vows');
});
