import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { button, expect, importWedding, saved, test } from './helpers/sandbox.mjs';
import { wedding } from './helpers/synthetic-images.mjs';

const [pin, missed] = wedding.photos.map(p => p.name);

async function edition(page) {
  // Read only persisted metadata. Random browser IDs never enter the report.
  return page.evaluate(async () => {
    const read = request => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await read(indexedDB.open('folio-books'));
    try {
      const books = await read(db.transaction('books').objectStore('books').getAll());
      const book = books.find(b => b.title === 'Edition One');
      const photos = await read(db.transaction('collections').objectStore('collections').get(book.collection));
      const names = new Map(photos.map(p => [p.id, p.name]));
      return {
        editions: books.length,
        shared: books.every(b => b.collection === book.collection),
        files: photos.map(p => p.name),
        pages: book.pages.map(p => ({ design: p.design, photos: p.ids.map(id => names.get(id)) })),
        finalPins: book.plan.pins.map(id => names.get(id)),
        finalFitState: Object.fromEntries(book.pages.flatMap(p =>
          p.ids.map(id => [names.get(id), book.fit?.[id] ? 'contain' : 'cover']))),
      };
    } finally {
      db.close();
    }
  });
}

test('first draft, restored photo, edition isolation and print', async ({ page }, info) => {
  const click = name => button(page, name).click();
  const started = await importWedding(page);
  await page.getByLabel('Book title').fill('Edition One');
  await click('Choose photos I can’t leave out');
  await click('Select ' + pin);
  await click('Done');
  await click('Shape chapters first');
  await click('Edit chapters');
  const chapters = page.getByRole('dialog').locator('.fb-chapter');
  const opening = await chapters.first().locator('[aria-expanded]').textContent();
  await chapters.first().getByRole('button', { name: 'Later' }).click();
  await expect(chapters.nth(1)).toContainText(opening.slice(2).trim());
  await chapters.last().locator('[aria-expanded]').click();
  await page.getByLabel('Chapter name').fill('Last dance');
  await click('Done');
  await expect(button(page, 'Edit chapters')).toContainText('Last dance');
  await click('Make my book');
  await saved(page);
  const elapsedMsToFirstDraft = Date.now() - started;
  const draft = await edition(page);
  expect(draft.pages.flatMap(p => p.photos)).not.toContain(missed);

  async function lastChapter() {
    await click('Chapters');
    await expect(chapters.last()).toContainText('Last dance');
    await chapters.last().getByRole('button', { name: /Last dance/ }).click();
    await expect(page.locator('.fb-stage .fb-photo').first()).toBeVisible();
  }
  const restoreStart = Date.now();
  await lastChapter();
  if (process.env.INJECT_BROKEN_SAVE) {
    await page.evaluate(() => { window.saveFault = 'silent'; });
  }
  await page.locator('.fb-stage .fb-photo').first().click();
  await click('Unused photos');
  await click('Select ' + missed);
  await click('Replace photo');
  const restored = button(page, 'Change photo ' + missed);
  await restored.click();
  await click('Show whole photo');
  const whole = () => expect(restored.locator('img')).toHaveCSS('object-fit', 'contain');
  await whole();
  await saved(page);
  const elapsedMsToRestore = Date.now() - restoreStart;

  const layout = () => page.locator('.fb-stage .fb-paper').evaluate(paper =>
    Array.from(paper.querySelectorAll('.fb-leaf,.fb-cells'), node => node.className));
  const original = await layout();
  await click('Layout');
  await page.locator('.fb-layouts button[aria-pressed=false]').first().click();
  await click('Use this layout');
  await expect.poll(layout).not.toEqual(original);
  const changed = await layout();
  await click('Undo');
  await expect.poll(layout).toEqual(original);
  await whole();
  await click('Redo');
  await expect.poll(layout).toEqual(changed);
  await saved(page);
  if (process.env.INJECT_BROKEN_SAVE) {
    expect(await page.evaluate(() => window.droppedWrites)).toBeGreaterThan(0);
  }

  async function reopen() {
    await page.reload();
    await click('My books');
    await expect(button(page, 'Delete Edition Two')).toHaveCount(0);
    await page.locator('#library').getByRole('button', { name: /Edition One.*spreads/ }).click();
    await saved(page);
    await lastChapter();
    expect(await restored.count(), 'Reload lost the restored photo').toBe(1);
    await whole();
    expect(await layout()).toEqual(changed);
    return edition(page);
  }
  const edited = await reopen();
  const before = draft.pages.flatMap(p => p.photos);
  const after = edited.pages.flatMap(p => p.photos);
  const manualSwaps = after.filter((name, i) => name !== before[i]).length;
  expect(after).toHaveLength(before.length);
  expect(manualSwaps).toBe(1);
  expect(after).toContain(pin);
  expect(edited.finalPins).toEqual([pin]);
  expect(edited.finalFitState[missed]).toBe('contain');

  await click('More options');
  await click('Make another edition');
  await page.getByLabel('Book title').fill('Edition Two');
  await click('Make my book');
  await saved(page);
  expect(await edition(page)).toMatchObject({ editions: 2, shared: true });
  await click('My books');
  await click('Delete Edition Two');
  await click('Delete book');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const final = await reopen();
  expect(final).toEqual(edited);
  expect(final.files).toEqual(wedding.photos.map(p => p.name));

  await click('More options');
  await click('Print or save as PDF');
  const preview = page.locator('.fb-print');
  await expect.poll(() => page.evaluate(() => window.printCalls)).toBe(1);
  await expect(preview.locator('section')).toHaveCount(final.pages.length + 1);
  await expect(preview.locator('section').first()).toContainText('Edition One');
  await expect(preview.locator('img')).toHaveCount(after.length + 1);
  expect(await preview.locator('img').evaluateAll(imgs => imgs.every(i => i.complete && i.naturalWidth > 0))).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(preview).toHaveCount(0);

  const project = info.project.name;
  await writeFile(join(info.project.outputDir, 'first-use-metrics-' + project + '.json'), JSON.stringify({
    project, emulation: project === 'webkit-tablet' ? 'WebKit tablet emulation' : 'desktop browser',
    elapsedMsToFirstDraft, elapsedMsToRestore, manualSwaps,
    finalPins: final.finalPins, finalFitState: final.finalFitState,
  }, null, 2) + '\n');
});
