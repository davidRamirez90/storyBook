import { MAX_SPREADS, BookConstraintConflictError, spreadLayouts, LAYER_1_QUESTIONS, classifyWithDecisionsAPI, compilePhotoBook } from './photoBook.js';
import { runStageABurstDedup, runStageBProofCritic } from './refinementEngine.js';
import { localAnswers } from './folio/local.js';
import { assessPhotoCulling, DEFAULT_CULL_THRESHOLD } from './photoCulling.js';
import { questionsFor, sampleChapter, spreadPhotos } from './editionPlan.js';

export { BookConstraintConflictError };

export async function makeEdition(photos, plan, key, progress) {
  const story = questionsFor(plan.chapters, plan.checks);
  const questions = { ...LAYER_1_QUESTIONS, ...story };
  const engineMode = plan.live ? 'decisions' : 'local';
  const weights = Object.fromEntries(plan.chapters.map((c) => [c.id, c.weight]));
  const pinSet = new Set(plan.pins);
  const ids = new Set(photos.map(p => p.id));
  if (!Number.isInteger(plan.length) || plan.length < 1 || plan.length > MAX_SPREADS)
    throw new BookConstraintConflictError('INVALID_LENGTH', `Choose between 1 and ${MAX_SPREADS} interior spreads.`);
  if (ids.size < plan.length)
    throw new BookConstraintConflictError('INSUFFICIENT_IMAGES', 'Add more photos or request fewer spreads.');
  if ([...pinSet].some(id => !ids.has(id)))
    throw new BookConstraintConflictError('UNKNOWN_PIN', 'A pinned photo is missing from this collection.');
  const templates = plan.templates ?? { twoPageSpread: true, fullPage: true, twoUp: true, threeUp: true, fourUp: true };
  const { min, max } = spreadLayouts(templates);
  const required = plan.length * min;
  if (ids.size < required)
    throw new BookConstraintConflictError('LAYOUT_CONFLICT', 'Too few photos for the enabled layouts.');
  if (pinSet.size > plan.length * max)
    throw new BookConstraintConflictError('EXCESS_PINS', `Enabled layouts fit at most ${max} photos per spread.`);
  const classified = [];
  const pinCounts = new Map();
  let minimum = 0;
  let eligibleCount = 0;
  for (const [i, p] of photos.entries()) {
    if (!ids.delete(p.id)) continue;
    progress('Sorting the collection', i, photos.length);
    let answers;
    if (plan.live) {
      answers = (await classifyWithDecisionsAPI(p, questions, key)).answers;
      if (!Object.hasOwn(story.story_chapter.criteria, answers.story_chapter?.choice))
        throw Error('Missing or unknown chapter in the Decisions response.');
    } else {
      answers = localAnswers(p, i, photos.length, plan.chapters);
      if (p.sampleHint) answers.story_chapter.choice = sampleChapter(p, i, photos.length, plan.chapters);
      const priority = weights[answers.story_chapter.choice] === 3;
      answers.is_signature_favorite_moment = {
        type: 'noul',
        noul: priority && p.sampleHint?.imp >= 2.6 ? 0.75 : 0.2,
      };
      if (priority) answers.story_importance.score = Math.min(3, answers.story_importance.score + 0.4);
      if (i % 8 === 0) await new Promise((r) => setTimeout(r, 10));
    }
    if (pinSet.has(p.id)) {
      const chapter = answers.story_chapter.choice;
      const count = pinCounts.get(chapter) || 0;
      pinCounts.set(chapter, count + 1);
      if (count % max === 0) minimum++;
      if (minimum > plan.length)
        throw new BookConstraintConflictError('EXCESS_PINS', 'Pinned photos need more chapter spreads.');
    }
    if (pinSet.has(p.id) || !assessPhotoCulling(answers).isCulled) eligibleCount++;
    if (eligibleCount + ids.size < required)
      throw new BookConstraintConflictError('INSUFFICIENT_IMAGES', 'Too few photos passed the quality checks.');
    classified.push({ ...p, status: 'done', answers });
  }
  const config = {
    pinnedIds: pinSet,
    targetSpreads: plan.length,
    cullThreshold: DEFAULT_CULL_THRESHOLD,
    enforceRhythm: true,
    temporalAdherence: 'artistic',
    enforceTimeline: false,
    templates,
  };
  progress('Checking similar frames', 0, 1);
  const bursts = await runStageABurstDedup({
    photos: classified,
    pinnedIds: pinSet,
    cullThreshold: config.cullThreshold,
    engineMode,
    apiKey: key,
    onProgress: ({ done, total }) => progress('Checking similar frames', done, total),
  });
  if (eligibleCount - bursts.suppressedIds.size < required)
    throw new BookConstraintConflictError('INSUFFICIENT_IMAGES', 'Too few distinct photos remain after burst selection.');
  progress('Composing pages', 0, 1);
  const result = await runStageBProofCritic({
    photos: classified,
    bookConfig: config,
    layer2Questions: story,
    chapterWeights: weights,
    chapterSpreadDeltas: {},
    initialConstraints: { suppressedIds: bursts.suppressedIds },
    bookFormat: 'portrait',
    spreadRatio: 1.6,
    compileFn: compilePhotoBook,
    engineMode,
    apiKey: key,
    maxPasses: 3,
    onProgress: ({ doneSheets, totalSheets }) => progress('Reviewing the layout', doneSheets, totalSheets),
  });
  const spreads = result.bestBook.spreads;
  const placed = spreads.flatMap(spreadPhotos).map(p => p.id);
  const used = new Set(placed);
  if (spreads.length !== plan.length || used.size !== placed.length || [...pinSet].some(id => !used.has(id)))
    throw new BookConstraintConflictError('LAYOUT_CONFLICT', 'Cannot fit the pinned photos into the requested length.');
  return {
    ...structuredClone(plan),
    spreads,
    answers: classified.map((p) => ({ id: p.id, chapter: p.answers.story_chapter.choice })),
  };
}
