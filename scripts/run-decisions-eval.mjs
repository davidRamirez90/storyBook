import { evaluationAssets, installObserver } from '../tests/e2e/helpers/decisions-observer.mjs';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { brief, title, pool, pins, length } from './fixtures/staged-wedding-eval.mjs';
import { writeReview } from './decisions-eval-review.mjs';
import { weddingFiles } from '../tests/e2e/helpers/staged-wedding-images.mjs';
import { caps, clean, dummy, forwarder, imageHash } from '../tests/e2e/helpers/decisions-forwarder.mjs';

const live = process.argv[2] === '--live';
const key = process.env.FOLIO_GEMINI_DECISIONS_API_KEY;
delete process.env.FOLIO_GEMINI_DECISIONS_API_KEY;
const sentinel = key?.startsWith('FAKE_DECISIONS_KEY_SENTINEL_');
if (
  !key ||
  (live
    ? sentinel ||
      key === dummy ||
      process.env.CI !== undefined ||
      process.env.FOLIO_LIVE_DECISIONS_OPT_IN !== '1' ||
      process.env.npm_lifecycle_event !== 'eval:decisions:live'
    : !sentinel || process.argv[2] !== '--offline')
) {
  console.error('Evaluation requires the authorized manual command or offline test wrapper.');
  process.exit(1);
}

const fake = live
  ? null
  : (await import('../tests/e2e/helpers/fake-decisions-upstream.mjs')).fakeUpstream(key, process.argv[3]);
const gate = forwarder({ key, fake, live });
const dir = 'test-results/decisions-eval/' + randomBytes(10).toString('hex');
const app = 'https://folio.invalid';
const save = (name, data) =>
  writeFile(dir + '/' + name, clean(typeof data === 'string' ? data : JSON.stringify(data, null, 2), key));

async function journey(browser, remote, files) {
  const context = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 1440, height: 900 },
    timezoneId: 'UTC',
  });
  await context.addInitScript(installObserver, !live && remote && process.argv[3] === 'ignored-proof');
  const page = await context.newPage();
  page.setDefaultTimeout(caps.maxElapsedMs);
  const inspect = (value) => {
    try {
      clean(value, key);
    } catch {
      gate.report.failure = 'credential-leak';
    }
  };
  page.on('console', (msg) => inspect(msg.text()));
  await context.routeWebSocket('**/*', (socket) => {
    gate.report.failure = 'unexpected-socket';
    return socket.close();
  });
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    const { pathname, origin } = new URL(url);
    const method = req.method();
    const headers = req.headers();
    const body = req.postData() || '';
    inspect(JSON.stringify({ url, headers, body }));
    if (origin === app && method === 'GET') {
      if (pathname.startsWith('/samples/'))
        return route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>',
        });
      const asset = bundle.get(pathname === '/' ? '/index.html' : pathname);
      if (asset) return route.fulfill({
        body: asset,
        contentType: pathname.endsWith('.js') ? 'text/javascript' :
          pathname.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8',
      });
      return route.fulfill({ status: 404 });
    }
    if (!remote) {
      gate.report.failure = 'unexpected-network';
      return route.abort();
    }
    const result = await gate.send({ url, method, headers, body });
    return route.fulfill({ ...result, headers: { 'access-control-allow-origin': app } });
  });
  await page.goto(app + '/');
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  if (remote) {
    await click('Photo selection settings');
    await page.getByLabel('Gemini API key').fill(dummy);
    await click('Done');
  }
  files ??= await weddingFiles(page);
  assert.equal(files.length, pool.length);
  assert(files[1].buffer.equals(files[2].buffer));
  const picker = page.waitForEvent('filechooser');
  await click('Choose photos');
  await (await picker).setFiles(files);
  await page.getByLabel('Book title').fill(title);
  await page.locator('textarea').fill(brief);
  await click('Choose photos I can’t leave out');
  for (const pin of pins) await click('Select ' + pin);
  await click('Done');
  const start = performance.now();
  await click(remote ? 'See my story' : 'Shape chapters first');
  const confirm = page.getByRole('button', {
    name: remote ? 'Send photos & make book' : 'Make my book',
    exact: true,
  });
  await confirm.or(page.locator('.fb-error')).first().waitFor();
  assert(await confirm.count());
  await confirm.click();
  const saved = page.locator('header [role=status]').filter({ hasText: /^Saved$/ });
  await saved.or(page.locator('.fb-error')).first().waitFor({ state: 'attached' });
  assert(await saved.count());
  const ms = Math.round(performance.now() - start);
  const state = await page.evaluate(async () => {
    const read = (req) =>
      new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    const db = await read(indexedDB.open('folio-books'));
    const all = (name) => read(db.transaction(name).objectStore(name).getAll());
    return {
      evidence: globalThis.__folioEval.evidence,
      books: await all('books'),
      collections: await all('collections'),
      dom: document.body.outerHTML,
      fields: [...document.querySelectorAll('input,textarea')].map((e) => e.value),
      localStorage,
      sessionStorage,
      url: location.href,
    };
  });
  clean(JSON.stringify(state), key);
  await context.close();
  assert.equal(state.books.length, 1);
  assert.equal(state.collections.length, 1);
  const [book] = state.books;
  const [photos] = state.collections;
  const name = (id) => photos.find((p) => p.id === id).name;
  const plan = book.plan;
  if (remote) gate.verify(live, state.evidence, book);
  assert.equal(plan.live, remote);
  assert.equal(plan.prompt, brief);
  assert.equal(plan.title, title);
  assert.equal(plan.length, length);
  assert.equal(plan.templates, undefined);
  assert.deepEqual(plan.pins.map(name), pins);
  assert.deepEqual(
    photos.map((p) => p.name),
    pool.map((p) => p.name),
  );
  const assets = photos.map(({ name, exifTime, filenameSeq, dataUrl }, i) => {
    assert.equal(exifTime, Date.UTC(2024, 5, 1, 16, pool[i].minute));
    return { name, exifTime, filenameSeq, hash: imageHash(dataUrl) };
  });
  const spreads = book.pages.map((p) => ({
    chapter: plan.chapters.find((c) => c.id === p.chapter)?.title || 'In between',
    design: p.design,
    photos: p.ids.map(name),
  }));
  return { files, assets, spreads, ms };
}

async function compare(browser) {
  gate.budget();
  gate.report.phase = 'device';
  const device = await journey(browser, false);
  gate.bindAssets(device.assets);
  gate.report.onDevice = { calls: gate.report.calls.length };
  gate.budget();
  gate.report.phase = 'provider';
  const provider = await journey(browser, true, device.files);
  assert.deepEqual(device.assets, provider.assets);
  gate.report.phase = 'comparison';
  gate.budget();
  for (const file of device.files) {
    clean(file.buffer.toString('latin1'), key);
    await writeFile(dir + '/' + file.name, file.buffer);
  }
  await writeReview(device, provider, gate.report.mode, save);
  gate.budget();
}

await mkdir(dir, { recursive: true });
let browser, timer, bundle;
try {
  bundle = await evaluationAssets();
  gate.report.phase = 'launch';
  const { chromium } = await import('playwright');
  browser = await chromium.launch({ env: process.env });
  gate.budget();
  timer = setTimeout(() => {
    gate.report.failure = 'deadline';
    void browser.close();
  }, caps.maxElapsedMs - gate.report.elapsedMs);
  await compare(browser);
  gate.report.phase = 'complete';
  console.log('Evaluation saved in ' + dir);
} catch (error) {
  gate.report.failure ||= [
    'unverified-consumption',
    'fallback',
    'missing-stage',
    'wrong-upstream',
    'credential-leak',
    'deadline',
  ].includes(error.message)
    ? error.message
    : 'journey-failed';
  // A journey can stop before it reaches the saved book. Preserve partial stage counts.
  gate.summarize();
  for (const name of ['scorecard.md', 'scorecard.json', 'unblind-key.json', 'arm-A.json', 'arm-B.json', 'arm-C.json'])
    await rm(dir + '/' + name, { force: true });
  console.error('Evaluation stopped. See ' + dir + '/stage-report.json');
  process.exitCode = 1;
} finally {
  clearTimeout(timer);
  await browser?.close();
  await save('stage-report.json', gate.report);
}
