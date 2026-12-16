import assert from 'node:assert/strict';
import test from 'node:test';
import { assessPhotoCulling, getNoulYesProb } from '../src/photoCulling.js';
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

test('penalizes sub-threshold numeric/probability blur when ranking eligible burst frames', async () => {
  const sharp = frame('sharp', 2.2);
  const borderlineBlurry = frame('borderline', 2.8, {
    answers: { is_unintentionally_blurry: { probabilities: { yes: 0.65 } } },
  });
  const result = await dedup([sharp, borderlineBlurry], 0.72);
  assert.deepEqual([...result.suppressedIds], ['borderline']);
  assert.equal(result.clustersFound, 1);
});

test('getNoulYesProb and assessPhotoCulling handle all answer shapes', () => {
  assert.equal(getNoulYesProb(null), 0);
  assert.equal(getNoulYesProb({ noul: 0.42 }), 0.42);
  assert.equal(getNoulYesProb({ probabilities: { yes: 0.77 } }), 0.77);
  assert.equal(getNoulYesProb({ noul: 'yes', confidence: 0.91 }), 0.91);
  assert.equal(getNoulYesProb({ noul: true }), 0.88);
  assert.equal(getNoulYesProb({ noul: 'no', confidence: 0.9 }), 0.09999999999999998);
  assert.equal(getNoulYesProb({ noul: false }), 0.12);
  assert.equal(getNoulYesProb({}), 0.5);

  const res = assessPhotoCulling(
    { is_unintentionally_blurry: { noul: 'no', confidence: 0.95 }, has_eyes_closed_or_awkward: { noul: 'yes', confidence: 0.8 } },
    0.72
  );
  assert.equal(res.isCulled, true);
  assert.equal(res.awkwardProb, 0.8);
});
