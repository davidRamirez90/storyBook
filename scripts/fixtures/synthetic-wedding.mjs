import assert from 'node:assert/strict';

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const choice = choice => ({ type: 'choice', choice });
const score = score => ({ type: 'score', score });
const noul = yes => ({ type: 'noul', noul: yes ? 0.99 : 0.01 });

export function generateSyntheticWeddingCollection({ size, seed = 6 }) {
  if (![20, 100, 200, 500, 1000].includes(size)) throw RangeError('Unsupported collection size');
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw RangeError('Expected a uint32 seed');
  const random = mulberry32(seed);
  const pick = (...options) => options[Math.floor(random() * options.length)];
  const id = i => `syn_${size}_${i}`;
  const photos = [];
  const manifest = {
    duplicates: [], bursts: [], missingTimestamps: [], rejectedPins: [], rareMoments: [],
    chapterCounts: { chapter_1: 0, chapter_2: 0, chapter_3: 0 },
  };
  let time = Date.UTC(2000, 0, 1, 8);
  for (let i = 0; i < size; i++) {
    // One exact copy and a separate three-frame burst per hundred inputs.
    const slot = i % 100;
    const duplicate = slot === 1;
    const burst = slot === 3 || slot === 4;
    const source = duplicate ? photos[i - 1] : burst ? photos[i - slot + 2] : null;
    if (slot === 0) manifest.duplicates.push([id(i), id(i + 1)]);
    if (slot === 2) manifest.bursts.push([id(i), id(i + 1), id(i + 2)]);
    if (slot === 5 || slot === 6) manifest.rejectedPins.push(id(i));
    const missing = i % 10 === 9;
    if (missing) manifest.missingTimestamps.push(id(i));
    const rings = i === size / 2 - 2;
    const dance = i === size - 2;
    if (rings || dance) manifest.rareMoments.push(id(i));
    time += duplicate ? 0 : burst ? (3 + Math.floor(random() * 8)) * 1000 : 30000;
    const chapter = 'chapter_' + (1 + Math.floor(i * 3 / size));
    manifest.chapterCounts[chapter]++;
    const width = source?.width ?? pick(800, 1200, 1800);
    const height = 1200;
    const vec = source
      ? source.fingerprint.vec.map(v => burst ? v * 0.98 + random() * 0.02 : v)
      : Float32Array.from({ length: 432 }, random);
    const base64NoPrefix = Buffer.from(id(duplicate ? i - 1 : i)).toString('base64');
    const answers = duplicate ? structuredClone(source.answers) : {
      shot_scale: choice(rings ? 'macro_detail' : pick('establishing_wide', 'medium_action', 'portrait')),
      subject_position: choice(pick('left', 'center', 'right')),
      vertical_focal_zone: choice(pick('upper_third', 'middle_third')),
      lighting_temp: choice(pick('warm_golden', 'cool_daylight', 'neutral_indoor')),
      moment_energy: choice(dance ? 'high_energy' : pick('quiet_still', 'warm_candid')),
      is_unintentionally_blurry: noul(slot === 5),
      has_eyes_closed_or_awkward: noul(slot === 6),
      visual_composition_score: score(burst ? 1 : pick(2, 3)),
      story_chapter: choice(chapter),
      story_importance: score(rings || dance ? 3 : 2),
      is_signature_favorite_moment: noul(rings || dance),
    };
    photos.push({
      id: id(i), name: id(i) + '.jpg', filenameSeq: i, lastModified: time, exifTime: missing ? null : time,
      width, height, aspect: width > height ? 'landscape' : width < height ? 'portrait' : 'square', fingerprint: { vec }, status: 'done', answers,
      moment: rings ? 'ring_exchange' : dance ? 'first_dance' : null,
      base64NoPrefix, dataUrl: 'data:image/jpeg;base64,' + base64NoPrefix,
    });
  }
  return { seed, size, photos, pins: [...manifest.rejectedPins], manifest };
}

// Permit only generated identifiers in image placeholders. Check nested Gemini JSON too.
export function assertNoPersonalData(value) {
  if (ArrayBuffer.isView(value)) return;
  if (typeof value === 'string') {
    if (value.startsWith('{')) return assertNoPersonalData(JSON.parse(value));
    assert.doesNotMatch(value, /@|https?:|file:|[/\\]|\+?\d[\d ().-]{8,}\d|AIza|Bearer |PRIVATE KEY|sk-/i);
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      assert.doesNotMatch(key, /email|phone|gps|latitude|longitude|address|password|secret|api.?key|authorization|token$|path/i);
      if (key === 'name') assert.match(item, /^syn_\d+_\d+\.jpg$/);
      if (key === 'base64NoPrefix' || key === 'dataUrl') {
        const payload = item.replace(/^data:image\/jpeg;base64,/, '');
        const decoded = Buffer.from(payload, 'base64');
        assert.equal(decoded.toString('base64'), payload);
        assert.match(decoded.toString(), /^syn_\d+_\d+$/);
      } else assertNoPersonalData(item);
    }
  }
}
