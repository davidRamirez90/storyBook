import assert from 'node:assert/strict';
import test from 'node:test';
import { runStageABurstDedup } from '../src/refinementEngine.js';

function frame(id, score, overrides = {}) {
  const { answers: extraAnswers = {}, ...photoFields } = overrides;
  return {
    id,
    name: id + '.jpg',
    status: 'done',
    exifTime: 1700000000000,
    fingerprint: { vec: new Float32Array(12 * 12 * 3).fill(0.5) },
    answers: {
      visual_composition_score: { score },
      story_importance: { score },
      is_unintentionally_blurry: { noul: 0 },
      has_eyes_closed_or_awkward: { noul: 0 },
      ...extraAnswers,
    },
    ...photoFields,
  };
}

const dedup = (photos, cullThreshold = 0.72) =>
  runStageABurstDedup({ photos, cullThreshold, engineMode: 'benchmark' });

test('an ineligible blurry favorite cannot suppress the only sharp frame', async () => {
  const sharp = frame('sharp', 1);
  const blurry = frame('blurry', 3, {
    answers: { is_unintentionally_blurry: { probabilities: { yes: 1 } } },
  });
  const result = await dedup([sharp, blurry]);
  assert.deepEqual([...result.suppressedIds], []);
  assert.equal(result.clustersFound, 0);
});

test('applies the selected threshold, including the boundary, to awkward frames', async () => {
  const sharp = frame('sharp', 1);
  const awkward = frame('awkward', 3, {
    answers: { has_eyes_closed_or_awkward: { noul: 0.6 } },
  });
  assert.deepEqual([...(await dedup([sharp, awkward], 0.6)).suppressedIds], []);
  assert.deepEqual([...(await dedup([sharp, awkward], 0.8)).suppressedIds], ['sharp']);
});

test('ignores photos whose classification failed', async () => {
  const sharp = frame('sharp', 1);
  const failed = frame('failed', 3, { status: 'error' });
  assert.deepEqual([...(await dedup([sharp, failed])).suppressedIds], []);
});

test('still deduplicates a burst of eligible frames', async () => {
  const answer = await dedup([frame('alternate', 1), frame('best', 3)]);
  assert.deepEqual([...answer.suppressedIds], ['alternate']);
  assert.equal(answer.clustersFound, 1);
});
