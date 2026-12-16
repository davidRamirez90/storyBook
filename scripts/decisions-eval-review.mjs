import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { brief, title, pins, length } from './fixtures/staged-wedding-eval.mjs';
import { chronological, rule } from './decisions-eval-baseline.mjs';

export async function writeReview(device, provider, mode, save) {
  const start = performance.now();
  const spreads = chronological(device.assets, device.spreads);
  const arms = {
    chronological: { spreads, ms: performance.now() - start },
    device,
    [mode]: provider,
  };
  const seed = randomBytes(16).toString('hex');
  const rank = (method) =>
    createHash('sha256')
      .update(seed + method)
      .digest('hex');
  const methods = Object.keys(arms).sort((a, b) => rank(a).localeCompare(rank(b)));
  const mapping = {},
    scores = {};
  const note =
    'Automated invariants are not a human preference verdict. Score coherence and repetition, list missed moments and count edits to “I’d keep this”.';
  let md = '# ' + title + '\n\n' + brief + '\n\n' + note +
    '\n\nRate coherence from 1 (fragmented) to 5 (clear arc) and repetition from 1 (little) to 5 (frequent).' +
    '\n\nPinned frames\n\n' + pins.map((name) => '<img width="150" src="' + name + '">').join(' ') + '\n';

  for (const [i, method] of methods.entries()) {
    const label = 'ABC'[i];
    const { spreads, ms } = arms[method];
    const used = spreads.flatMap((p) => p.photos);
    assert.equal(spreads.length, length);
    assert.equal(new Set(used).size, used.length);
    assert(pins.every((pin) => used.includes(pin)));
    scores[label] = {
      chapterCoherence: null,
      missedMoments: null,
      repetition: null,
      editsToKeep: null,
      pinRetention: '2/2',
    };
    // Keep method-specific titles out of the blind packet, preserving chapter boundaries.
    const chapters = new Map();
    const blind = spreads.map(({ chapter, ...spread }) => {
      if (!chapters.has(chapter)) chapters.set(chapter, 'Chapter ' + (chapters.size + 1));
      return { chapter: chapters.get(chapter), ...spread };
    });
    await save('arm-' + label + '.json', { title, brief, pins, spreads: blind });
    md +=
      '\n## ' +
      label +
      '\n\nChapter coherence ___ / Missed moments ___ / Repetition ___ / Pins 2 of 2 / Edits to keep ___\n\n';
    for (const [j, p] of blind.entries()) {
      md +=
        '#### ' +
        (j + 1) +
        ' ' +
        p.chapter +
        '\n\n' +
        p.photos.map((name) => '<img width="220" src="' + name + '" alt="' + name + '">').join(' ') +
        '\n\n';
    }
    mapping[label] = { method, timeToDraftMs: ms, chapterTitles: [...chapters.keys()] };
  }

  md +=
    '\n## Full collection for checking omissions\n\n' +
    device.files.map(({ name }) => '<img width="150" src="' + name + '" alt="' + name + '">').join(' ') +
    '\n';
  await save('scorecard.md', md + '\nTime to draft is in the unblind key. Record it after scoring.\n');
  await save('scorecard.json', { note, scores, timeToDraftMs: 'See unblind-key.json after scoring' });
  await save('unblind-key.json', { seed, mapping, rule });
}
