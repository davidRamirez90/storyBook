#!/usr/bin/env node
// ============================================================================
// 300-PHOTO SYNTHETIC TEMPORAL CONTINUITY BENCHMARK
// Tests 'strict', 'balanced', and 'artistic' temporalAdherence modes on 300
// photos with realistic EXIF timestamps, 18% noisy chapter misclassifications,
// 'other' outliers, and 22 burst clusters.
// ============================================================================

import {
  computeVisualSimilarity,
  runStageABurstDedup,
  runStageBProofCritic,
} from '../src/refinementEngine.js';

const CHAPTERS = [
  'getting_ready',
  'details_and_venue',
  'ceremony',
  'portraits',
  'cocktail_and_candid',
  'party',
];
const LIGHTINGS = ['warm_golden', 'cool_daylight', 'neutral_indoor', 'moody_night'];

// Deterministic PRNG (Mulberry32) so benchmark results are 100% reproducible
function createRng(seed = 42) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeFingerprint(rng, baseVec = null, noise = 0.03) {
  const vec = new Float32Array(12 * 12 * 3);
  for (let i = 0; i < vec.length; i++) {
    vec[i] = baseVec
      ? Math.max(0, Math.min(1, baseVec[i] + (rng() - 0.5) * noise))
      : rng();
  }
  return { vec, warmth: rng() * 0.2 - 0.05, luma: 0.3 + rng() * 0.5 };
}

function generate300SyntheticPhotos() {
  const rng = createRng(20261209);
  const startMs = new Date('2026-06-14T08:00:00Z').getTime();
  const photos = [];
  let curMs = startMs;
  let burstBaseFp = null;
  let burstRemaining = 0;

  for (let i = 0; i < 300; i++) {
    // Every ~13 photos, inject a 2–4 frame burst taken 4–12 seconds apart
    if (burstRemaining === 0 && i % 13 === 5) {
      burstRemaining = 2 + Math.floor(rng() * 3);
      burstBaseFp = makeFingerprint(rng);
    }

    let fp;
    if (burstRemaining > 0) {
      curMs += (4 + Math.floor(rng() * 10)) * 1000; // 4–14s burst gap
      fp = makeFingerprint(rng, burstBaseFp.vec, 0.05);
      burstRemaining -= 1;
    } else {
      curMs += (90 + Math.floor(rng() * 150)) * 1000; // 1.5–4 min normal gap
      fp = makeFingerprint(rng);
    }

    const trueChIdx = Math.min(CHAPTERS.length - 1, Math.floor((i / 300) * CHAPTERS.length));
    // Inject realistic 18% noisy Pass 1 chapter misclassifications + 5% 'other' outliers!
    const roll = rng();
    let noisyCh = CHAPTERS[trueChIdx];
    let conf = 0.86;
    if (roll < 0.05) {
      noisyCh = 'other';
      conf = 0.84;
    } else if (roll < 0.18) {
      const wrongIdx = (trueChIdx + 1 + Math.floor(rng() * (CHAPTERS.length - 1))) % CHAPTERS.length;
      noisyCh = CHAPTERS[wrongIdx];
      conf = 0.58 + rng() * 0.18;
    }

    const probs = {};
    CHAPTERS.forEach((c) => {
      probs[c] = c === noisyCh ? conf : (1 - conf) / (CHAPTERS.length - 1);
    });
    if (noisyCh === 'other') probs.other = conf;

    const aspectRoll = rng();
    const aspect = aspectRoll < 0.52 ? 'portrait' : aspectRoll < 0.88 ? 'landscape' : 'square';
    const width = aspect === 'landscape' ? 768 : aspect === 'portrait' ? 576 : 640;
    const height = aspect === 'landscape' ? 512 : aspect === 'portrait' ? 768 : 640;
    const lighting = LIGHTINGS[Math.min(3, Math.floor((i / 300) * 3.5 + rng() * 0.6))];

    photos.push({
      id: `sim_${String(i + 1).padStart(3, '0')}`,
      name: `IMG_${1001 + i}.jpg`,
      width,
      height,
      aspect,
      exifTime: curMs,
      filenameSeq: 1001 + i,
      lastModified: curMs,
      fingerprint: fp,
      status: 'done',
      trueOrder: i,
      answers: {
        story_chapter: { choice: noisyCh, confidence: conf, probabilities: probs },
        shot_scale: { choice: aspect === 'landscape' ? 'establishing_wide' : 'portrait', confidence: 0.85 },
        subject_position: { choice: i % 3 === 0 ? 'center' : i % 2 === 0 ? 'left' : 'right', confidence: 0.8 },
        vertical_focal_zone: { choice: 'upper_third', confidence: 0.8 },
        lighting_temp: { choice: lighting, confidence: 0.85 },
        moment_energy: { choice: i % 4 === 0 ? 'quiet_still' : 'warm_candid', confidence: 0.8 },
        is_unintentionally_blurry: { noul: rng() < 0.04 ? 'yes' : 'no', confidence: 0.9 },
        has_eyes_closed_or_awkward: { noul: rng() < 0.04 ? 'yes' : 'no', confidence: 0.9 },
        visual_composition_score: { score: Number((1.4 + rng() * 1.6).toFixed(2)) },
        story_importance: { score: Number((1.3 + rng() * 1.7).toFixed(2)) },
      },
    });
  }
  return photos;
}

// Mirror photoBook.js's Viterbi smoothing & temporal-adherence-aware compiler
function applyViterbi(candidates, adherence) {
  const N = candidates.length;
  const K = CHAPTERS.length;
  const sorted = [...candidates].sort((a, b) => a.exifTime - b.exifTime);
  const isStrict = adherence === 'strict';
  const dp = Array.from({ length: N }, () => new Float64Array(K).fill(-Infinity));
  const back = Array.from({ length: N }, () => new Int32Array(K).fill(0));

  const emitScore = (p, cIdx, idx) => {
    const chKey = CHAPTERS[cIdx];
    const pr = p.answers.story_chapter.probabilities?.[chKey] ?? 0.1;
    const rel = idx / Math.max(1, N - 1);
    const exp = cIdx / Math.max(1, K - 1);
    return Math.log(Math.max(0.03, pr)) + (isStrict ? -0.68 : -0.38) * Math.abs(rel - exp);
  };

  for (let c = 0; c < K; c++) dp[0][c] = emitScore(sorted[0], c, 0) - (isStrict ? 0.3 : 0.15) * c;
  for (let i = 1; i < N; i++) {
    for (let c = 0; c < K; c++) {
      const em = emitScore(sorted[i], c, i);
      let best = -Infinity;
      let bp = 0;
      for (let prev = 0; prev <= c; prev++) {
        const jump = c - prev;
        const pen = jump === 0 ? 0 : jump === 1 ? (isStrict ? -0.45 : -0.32) : (isStrict ? -0.85 : -0.55) * jump;
        const sc = dp[i - 1][prev] + pen + em;
        if (sc > best) {
          best = sc;
          bp = prev;
        }
      }
      dp[i][c] = best;
      back[i][c] = bp;
    }
  }
  let cur = 0;
  for (let c = 1; c < K; c++) if (dp[N - 1][c] > dp[N - 1][cur]) cur = c;
  const assigned = new Array(N);
  for (let i = N - 1; i >= 0; i--) {
    assigned[i] = CHAPTERS[cur];
    cur = back[i][cur];
  }
  return sorted.map((p, idx) => ({
    ...p,
    meta: {
      ...p.meta,
      chapter:
        !isStrict && p.answers.story_chapter.choice === 'other' && p.answers.story_chapter.confidence > 0.92
          ? 'other'
          : assigned[idx],
      chronoRank: idx,
    },
  }));
}

function compileBenchmarkBook(photos, config, _l2, _cw, _cd, constraints = null, bookFormat = 'portrait') {
  const suppressedIds = constraints?.suppressedIds || new Set();
  const pairBans = constraints?.pairBans || new Set();
  const adherence = config.temporalAdherence || 'balanced';

  let candidates = photos
    .filter(
      (p) =>
        p.answers.is_unintentionally_blurry.noul !== 'yes' &&
        p.answers.has_eyes_closed_or_awkward.noul !== 'yes' &&
        !suppressedIds.has(p.id)
    )
    .map((p) => ({
      ...p,
      meta: {
        compScore: p.answers.visual_composition_score.score,
        impScore: p.answers.story_importance.score,
        compositeScore: Number(
          (p.answers.visual_composition_score.score * 0.55 + p.answers.story_importance.score * 0.45).toFixed(2)
        ),
        chapter: p.answers.story_chapter.choice,
        lighting: p.answers.lighting_temp.choice,
        subjectPos: p.answers.subject_position.choice,
        chronoRank: 0,
      },
    }));

  const maxLocalTimeWindow =
    adherence === 'strict'
      ? Math.max(4, Math.round(candidates.length * 0.03))
      : adherence === 'balanced'
      ? Math.max(8, Math.round(candidates.length * 0.08))
      : Infinity;

  if (adherence !== 'artistic') {
    candidates = applyViterbi(candidates, adherence);
  } else {
    const sorted = [...candidates].sort((a, b) => a.exifTime - b.exifTime);
    candidates = sorted.map((p, idx) => ({ ...p, meta: { ...p.meta, chronoRank: idx } }));
  }

  const byChapter = {};
  [...CHAPTERS, 'other'].forEach((c) => (byChapter[c] = []));
  candidates.forEach((p) => (byChapter[p.meta.chapter] || byChapter.other).push(p));
  Object.keys(byChapter).forEach((ch) =>
    byChapter[ch].sort((a, b) => b.meta.compositeScore - a.meta.compositeScore || a.meta.chronoRank - b.meta.chronoRank)
  );

  const used = new Set();
  const rem = (ch) => byChapter[ch].filter((p) => !used.has(p.id));
  const take = (p) => {
    used.add(p.id);
    return p;
  };

  const targetSpreads = config.targetSpreads || 24;
  const activeChs = [...CHAPTERS, 'other'].filter((c) => byChapter[c].length > 0);
  const perCh = Math.max(1, Math.floor(targetSpreads / activeChs.length));
  const spreads = [];

  activeChs.forEach((ch, ci) => {
    const budget = perCh + (ci < targetSpreads % activeChs.length ? 1 : 0);
    if (adherence === 'strict' && byChapter[ch].length > budget * 3) {
      byChapter[ch] = byChapter[ch]
        .slice(0, Math.max(budget * 3, budget + 4))
        .sort((a, b) => a.meta.chronoRank - b.meta.chronoRank);
    }

    const chSpreads = [];
    for (let b = 0; b < budget && rem(ch).length > 0; b++) {
      const buildPage = (anchorRank) => {
        let pool = rem(ch);
        if (pool.length === 0) return null;
        if (adherence === 'strict') {
          pool = [...pool].sort((a, bP) => a.meta.chronoRank - bP.meta.chronoRank);
        } else if (adherence === 'balanced' && typeof anchorRank === 'number') {
          const near = pool.filter((p) => Math.abs(p.meta.chronoRank - anchorRank) <= maxLocalTimeWindow);
          if (near.length > 0) pool = near;
        }
        // Try 3-Up on strict/balanced
        if (pool.length >= 4 && b % 3 === 1) {
          if (adherence === 'strict') {
            const trio = pool.slice(0, 3);
            trio.forEach(take);
            return { template: 'threeUp', layoutDir: 'topHero', chapter: ch, photos: trio, chronoRank: trio[0].meta.chronoRank };
          }
          const hero = pool[0];
          const others = pool.filter(
            (p) => p.id !== hero.id && Math.abs(p.meta.chronoRank - hero.meta.chronoRank) <= maxLocalTimeWindow
          );
          if (others.length >= 2) {
            const trio = [hero, others[0], others[1]].sort((a, bP) => a.meta.chronoRank - bP.meta.chronoRank);
            trio.forEach(take);
            return { template: 'threeUp', layoutDir: 'topHero', chapter: ch, photos: trio, chronoRank: trio[0].meta.chronoRank };
          }
        }
        // Try 2-Up
        if (pool.length >= 2 && b % 2 === 0) {
          const limit = adherence === 'strict' ? 2 : 8;
          for (let i = 0; i < Math.min(pool.length, limit); i++) {
            for (let j = i + 1; j < Math.min(pool.length, adherence === 'strict' ? 2 : 10); j++) {
              const a = pool[i];
              const bp = pool[j];
              if (Math.abs(a.meta.chronoRank - bp.meta.chronoRank) > maxLocalTimeWindow) continue;
              if (pairBans.has([a.id, bp.id].sort().join('::'))) continue;
              if (computeVisualSimilarity(a.fingerprint, bp.fingerprint) >= 0.8) continue;
              const pair = [a, bp].sort((x, y) => x.meta.chronoRank - y.meta.chronoRank);
              pair.forEach(take);
              return { template: 'twoUp', layoutDir: 'mattedDiptych', chapter: ch, photos: pair, chronoRank: pair[0].meta.chronoRank };
            }
          }
        }
        const solo = take(pool[0]);
        return { template: 'fullPage', chapter: ch, photos: [solo], chronoRank: solo.meta.chronoRank };
      };

      const left = buildPage(null);
      if (!left) break;
      const right = buildPage(left.chronoRank);
      const swap = adherence !== 'artistic' && right && right.chronoRank < left.chronoRank;
      const L = swap ? right : left;
      const R = swap ? left : right;
      chSpreads.push({ type: 'split', chapter: ch, left: L, right: R, chronoRank: L.chronoRank });
    }
    if (adherence !== 'artistic') chSpreads.sort((a, b) => a.chronoRank - b.chronoRank);
    chSpreads.forEach((sp) => spreads.push({ ...sp, index: spreads.length }));
  });

  return {
    spreads,
    unused: candidates.filter((p) => !used.has(p.id)),
    stats: { total: photos.length, placed: used.size },
  };
}

function evaluateTemporalMetrics(book) {
  const seq = [];
  book.spreads.forEach((sp) => {
    if (sp.photos) seq.push(...sp.photos);
    if (sp.left?.photos) seq.push(...sp.left.photos);
    if (sp.right?.photos) seq.push(...sp.right.photos);
  });

  const n = seq.length;
  let concordant = 0;
  let discordant = 0;
  let maxBackJumpMin = 0;
  let severeMisplacements = 0;

  // Map placed sequence to their sorted chronological indices
  const sortedTimes = [...seq].map((p) => p.exifTime).sort((a, b) => a - b);
  const totalSpanMs = Math.max(1, sortedTimes[sortedTimes.length - 1] - sortedTimes[0]);

  for (let i = 0; i < n; i++) {
    const expectedPos = sortedTimes.indexOf(seq[i].exifTime);
    if (Math.abs(i - expectedPos) / Math.max(1, n) > 0.12) {
      severeMisplacements++;
    }
    for (let j = i + 1; j < n; j++) {
      if (seq[i].exifTime <= seq[j].exifTime) concordant++;
      else {
        discordant++;
        const jumpMin = (seq[i].exifTime - seq[j].exifTime) / 60000;
        if (jumpMin > maxBackJumpMin) maxBackJumpMin = jumpMin;
      }
    }
  }

  const totalPairs = concordant + discordant;
  const kendallTau = totalPairs > 0 ? (concordant - discordant) / totalPairs : 1;
  return {
    spreads: book.spreads.length,
    placedPhotos: n,
    kendallTau: Number(kendallTau.toFixed(4)),
    inversions: discordant,
    severeMisplacements,
    maxBackJumpMin: Number(maxBackJumpMin.toFixed(1)),
    spanHours: Number((totalSpanMs / 3600000).toFixed(1)),
  };
}

const photos300 = generate300SyntheticPhotos();
console.log(`Generated ${photos300.length} synthetic photos spanning ~12 hours (18% noisy chapters, 5% 'other', 22 burst clusters).\n`);

// Run Stage A once (fast headless mode without UI waits by passing engineMode='benchmark')
const stageA = await runStageABurstDedup({ photos: photos300, engineMode: 'benchmark' });
console.log(`Stage A burst deduplication: ${stageA.clustersFound} clusters found, ${stageA.suppressedIds.size} duplicates trimmed.\n`);

for (const mode of ['strict', 'balanced', 'artistic']) {
  const cfg = { targetSpreads: 24, temporalAdherence: mode, enforceRhythm: true };
  const stageB = await runStageBProofCritic({
    photos: photos300,
    bookConfig: cfg,
    layer2Questions: {},
    chapterWeights: {},
    chapterSpreadDeltas: {},
    initialConstraints: { suppressedIds: stageA.suppressedIds },
    bookFormat: 'portrait',
    compileFn: compileBenchmarkBook,
    engineMode: 'benchmark',
    maxPasses: 3,
  });
  const metrics = evaluateTemporalMetrics(stageB.bestBook);
  console.log(`[${mode.toUpperCase().padEnd(8)}]`, metrics);
}
