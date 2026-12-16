import { MAX_SPREADS, generateLayer2SchemaWithLLM, resizeImageFile, loadSamplePhotosAsync } from '../photoBook.js';
import { localPlan, fromGenerated } from '../editionPlan.js';
import { makeEdition } from '../editionEngine.js';
import { asBook, uid } from './book.js';

export const directions = [
  ['day', 'The whole day', 'Follow the day in order, from getting ready to the last dance.'],
  ['people', 'The people', 'Give candid hugs, guests, laughter and toasts a chapter of their own.'],
  ['objects', 'The little things', 'Open with details like the flowers, rings and handwritten vows.'],
  ['free', 'My own story', ''],
];
export const personalDirections = [
  ['free', 'In order', 'Tell the story from beginning to end.'],
  ['people', 'Together', 'Give the people and their shared moments the most space.'],
  ['objects', 'Small details', 'Give small objects and quiet details a chapter of their own.'],
];
export function newBrief(sample) {
  return {
    theme: sample ? 'day' : 'free',
    title: sample ? 'Under the olive trees' : '',
    recipient: '',
    dedication: '',
    prompt: '',
    pins: [],
    chapters: [],
    checks: [],
    sample,
    live: false,
  };
}
export async function collect(files, report) {
  const photos = [];
  if (files) {
    for (const [index, file] of files.entries()) {
      const p = await resizeImageFile(file, 1440, 0.87).catch(() => null);
      if (p) photos.push(p);
      if (index % 5 === 0) report((index + 1) / files.length);
    }
  } else {
    photos.push(...(await loadSamplePhotosAsync()));
  }
  if (!photos.length) throw Error('These images could not be opened. Try JPEG or PNG photographs.');
  return { id: uid(), photos, skipped: files ? files.length - photos.length : 0 };
}

export async function propose(brief, key) {
  const directionsList = brief.sample ? directions : personalDirections;
  const inspiration = directionsList.find((d) => d[0] === brief.theme)?.[2] || '';
  const prompt = [inspiration, brief.prompt.trim()].filter(Boolean).join('\n');
  if (brief.live) {
    const result = await generateLayer2SchemaWithLLM(
      prompt || 'A personal photo book, told in order.',
      key,
      true,
    );
    const checks = Object.values(result.questions)
      .filter((q) => q.type === 'noul')
      .map((q) => q.instructions);
    return {
      ...brief,
      chapters: fromGenerated(result),
      checks: checks.slice(0, 3),
      title: brief.title || result.title,
    };
  }
  let chapters = localPlan(brief.sample ? brief.theme : 'free', brief.prompt);
  if (!brief.sample) {
    const focus = { people: 'together', objects: 'details' }[brief.theme];
    if (focus) {
      if (focus === 'details' && !chapters.some((c) => c.id === focus)) {
        chapters.splice(1, 0, localPlan('objects', '')[0]);
      }
      chapters = chapters.map((c) => ({ ...c, weight: c.id === focus ? 3 : 2 }));
    }
  }
  return { ...brief, chapters, checks: [] };
}

export async function compose(collection, brief, key, report) {
  const photos = [...collection.photos];
  // Keep the user's order if capture times are missing or only partially available.
  if (photos.every((p) => Number.isFinite(p.exifTime))) photos.sort((a, b) => a.exifTime - b.exifTime);
  const plan = {
    ...brief,
    title: brief.title.trim() || 'Our story',
    length: brief.length === undefined
      ? Math.min(MAX_SPREADS, Math.max(brief.chapters.length, Math.ceil(photos.length * 0.54)))
      : brief.length,
  };
  const result = await makeEdition(photos, plan, key, (phase, done, total) => {
    const step = [
      'Sorting the collection',
      'Checking similar frames',
      'Composing pages',
      'Reviewing the layout',
    ].indexOf(phase);
    const part = total ? done / total : 0;
    report([0.05 + part * 0.5, 0.55 + part * 0.12, 0.7, 0.74 + part * 0.24][step] || 0.05);
  });
  return asBook(result, collection.id, photos);
}
