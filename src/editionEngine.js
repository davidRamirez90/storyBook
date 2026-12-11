import { LAYER_1_QUESTIONS, classifyWithDecisionsAPI, compilePhotoBook } from './photoBook.js';
import { runStageABurstDedup, runStageBProofCritic } from './refinementEngine.js';
import { localAnswers } from './folio/local.js';
import { DEFAULT_CULL_THRESHOLD } from './photoCulling.js';
import { questionsFor, sampleChapter, spreadPhotos } from './editionPlan.js';

export async function makeEdition(photos, plan, key, progress) {
  const story = questionsFor(plan.chapters, plan.checks);
  const questions = { ...LAYER_1_QUESTIONS, ...story };
  const engineMode = plan.live ? 'decisions' : 'local';
  const weights = Object.fromEntries(plan.chapters.map((c) => [c.id, c.weight]));
  const pinSet = new Set(plan.pins);
  const classified = [];
  for (const [i, p] of photos.entries()) {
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
    classified.push({ ...p, status: 'done', answers });
  }
  const config = {
    targetSpreads: plan.length,
    cullThreshold: DEFAULT_CULL_THRESHOLD,
    enforceRhythm: true,
    temporalAdherence: 'artistic',
    enforceTimeline: false,
    templates: { twoPageSpread: true, fullPage: true, twoUp: true, threeUp: true, fourUp: true },
  };
  progress('Checking similar frames', 0, 1);
  const bursts = await runStageABurstDedup({
    photos: classified,
    cullThreshold: config.cullThreshold,
    engineMode,
    apiKey: key,
    onProgress: ({ done, total }) => progress('Checking similar frames', done, total),
  });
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
  const spreads = [...result.bestBook.spreads];
  const used = new Set(spreads.flatMap(spreadPhotos).map((p) => p.id));
  // Honour explicit keeps even if a quality check or burst filter set the frame aside.
  for (const p of classified) {
    if (!pinSet.has(p.id) || used.has(p.id)) continue;
    const chapter = p.answers.story_chapter.choice;
    const at = spreads.findLastIndex((s) => s.chapter === chapter);
    const rank = Object.keys(story.story_chapter.criteria);
    const after = spreads.findIndex((s) => rank.indexOf(s.chapter) > rank.indexOf(chapter));
    spreads.splice(at >= 0 ? at + 1 : after >= 0 ? after : spreads.length, 0, {
      type: 'split',
      chapter,
      left: { photos: [p], template: 'fullPage' },
      right: null,
      manual: true,
    });
  }
  if (!spreads.length) throw Error('No photographs were placed. Mark a photo to keep or change the brief.');
  return {
    ...plan,
    spreads,
    answers: classified.map((p) => ({ id: p.id, chapter: p.answers.story_chapter.choice })),
  };
}
