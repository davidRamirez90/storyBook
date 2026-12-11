// Stable ids stay independent of user-facing titles, language and chapter order.
const library = {
  morning: [
    'Before the ceremony',
    'Getting ready, candid window portraits and embraces before the ceremony.',
    'Start with the anticipation before the ceremony.',
  ],
  details: [
    'Small details',
    'Close views of rings, bouquets, invitations, handwritten vows or table settings.',
    'Give the objects and preparations a chapter of their own.',
  ],
  ceremony: [
    'The vows',
    'Walking down the aisle, exchanging vows or rings, or the ceremony itself.',
    'Keep the ceremony together as a turning point.',
  ],
  couple: [
    'Just the two of us',
    'Couple portraits or a quiet walk together outside the ceremony.',
    'Leave space for a quieter moment together.',
  ],
  guests: [
    'Our guests',
    'Friends mingling, toasts, speeches, laughter or groups at dinner.',
    'Show the day from the tables as well as the aisle.',
  ],
  party: [
    'After dark',
    'A dance floor, a party or the evening under lights.',
    'Close with movement and the energy of the evening.',
  ],
  first: [
    'The beginning',
    'Arrivals, preparations and views that establish a place.',
    'Introduce the setting.',
  ],
  together: [
    'Together',
    'People interacting, shared activities and candid expressions.',
    'Bring the relationships into focus.',
  ],
  end: [
    'The last light',
    'Farewells, evening scenes, departures or a final shared moment.',
    'Give the story a closing beat.',
  ],
};
export const themes = {
  day: {
    name: 'Wedding day',
    order: ['morning', 'details', 'ceremony', 'couple', 'guests', 'party'],
    focus: 'ceremony',
  },
  people: {
    name: 'Friends & family',
    order: ['morning', 'guests', 'ceremony', 'couple', 'party'],
    focus: 'guests',
  },
  objects: {
    name: 'Small details',
    order: ['details', 'morning', 'ceremony', 'guests', 'party'],
    focus: 'details',
  },
  free: { name: 'Another story', order: ['first', 'together', 'end'], focus: 'together' },
};
export function localPlan(theme, prompt) {
  const { name, order, focus } = themes[theme];
  const ids = [...order];
  const matches = [];
  for (const [id, re] of Object.entries({
    guests: /\b(guests?|friends?|speeches|toasts?|gäste|freunde)\b/i,
    details: /\b(details?|rings?|flowers?|bouquets?|objects?|blumen|ringe)\b/i,
    ceremony: /\b(ceremony|vows|trauung)\b/i,
    party: /\b(danc\w*|party|tanz)\b/i,
  })) {
    const match = prompt.match(re);
    if (match) {
      matches.push([id, match[0]]);
      if (!ids.includes(id)) ids.push(id);
    }
  }
  return ids.map((id) => {
    const [title, cues, reason] = library[id];
    const word = matches.find(([key]) => key === id)?.[1];
    return {
      id,
      title,
      cues,
      reason,
      origin: word ? 'Brief · “' + word + '”' : 'Template · ' + name,
      weight: word || id === focus ? 3 : 2,
    };
  });
}
export function fromGenerated(result) {
  if (!Array.isArray(result.chapters) || !result.chapters.length)
    throw Error('No chapters returned. Try a more specific brief.');
  return result.chapters.slice(0, 8).map((ch, i) => ({
    id: 'chapter_' + (i + 1),
    title: ch.title || ch.key.replaceAll('_', ' '),
    cues: ch.description,
    origin: 'Gemini · your brief',
    reason: ch.reason,
    weight: result.featuredChapter === ch.key ? 3 : 2,
  }));
}
export function validPlan(chapters) {
  return (
    chapters.length > 0 &&
    chapters.every((c) => c.title.trim() && c.cues.trim()) &&
    new Set(chapters.map((c) => c.title.trim().toLowerCase())).size === chapters.length
  );
}

// Derive every chapter-dependent question from the reviewed plan, never the first draft.
export function questionsFor(chapters, checks = []) {
  if (!validPlan(chapters)) throw Error('Give every chapter a unique title and visual cues.');
  const featured = chapters.filter((c) => c.weight === 3);
  const focus = (featured.length ? featured : chapters).map((c) => c.cues.trim()).join(' / ');
  const criteria = Object.fromEntries(chapters.map((c) => [c.id, c.title.trim() + '. ' + c.cues.trim()]));
  criteria.other = 'None of the described scenes are clearly visible.';
  const questions = {
    story_chapter: {
      type: 'choice',
      instructions:
        'Which chapter best matches visible evidence in this photograph? Do not infer identity or kinship.',
      criteria,
    },
    story_importance: {
      type: 'score',
      instructions: 'How strongly does this image tell the story, especially these priorities? ' + focus,
      criteria: [
        'Unrelated or unreadable',
        'Incidental context',
        'Clearly shows a relevant scene',
        'An expressive, defining view of a priority scene',
      ],
    },
    is_signature_favorite_moment: {
      type: 'noul',
      instructions: 'Is the central subject a distinctive, clear example of one of these moments? ' + focus,
    },
  };
  checks
    .filter((x) => x.trim())
    .forEach((q, i) => {
      questions['visual_check_' + (i + 1)] = { type: 'noul', instructions: q.trim() };
    });
  return questions;
}
// Small controlled vocabulary for the bundled sample images only.
const sampleTags = {
  w10: 'hug hugs embrace window mother mum',
  w01: 'rings ring flowers bouquet',
  w13: 'rings ring jewelry',
  w02: 'courtyard table',
  w09: 'vows flowers stationery',
  e01: 'coffee breakfast',
  w03: 'aisle ceremony',
  w04: 'couple portrait trees',
  w11: 'dinner table',
  w07: 'walk sunset',
  w05: 'toast glasses guests',
  w06: 'speech speeches guests',
  e03: 'dinner bread',
  w08: 'dance dancing',
  w14: 'dance dancing',
};
export function sampleChapter(photo, i, total, chapters) {
  const code = photo.sampleHint?.sampleUrl?.split('/').pop().split('_')[0];
  const tags = sampleTags[code]?.split(' ') || [];
  for (const c of chapters) {
    if (!c.edited && !c.id.startsWith('custom_')) continue;
    const words = (c.title + ' ' + c.cues).toLowerCase().split(/[^a-z]+/);
    if (tags.some((tag) => words.includes(tag))) return c.id;
  }
  const key = photo.sampleHint?.chapter;
  const scene = {
    getting_ready: 'morning',
    details_and_venue: 'details',
    ceremony: 'ceremony',
    portraits: 'couple',
    cocktail_and_candid: 'guests',
    speeches: 'guests',
    party: 'party',
  }[key];
  const ids = chapters.map((c) => c.id);
  if (scene && ids.includes(scene)) return scene;
  if (scene && !ids.includes('first')) return 'other';
  return ids[Math.floor((i * ids.length) / total)];
}
export function spreadPhotos(spread) {
  return spread.type === 'twoPageSpread'
    ? spread.photos
    : [...(spread.left?.photos || []), ...(spread.right?.photos || [])];
}
