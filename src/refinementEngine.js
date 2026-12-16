import { assessPhotoCulling, DEFAULT_CULL_THRESHOLD } from './photoCulling.js';

// ============================================================================
// FOLIO EDITORIAL REFINEMENT ENGINE
// Stage A: Perceptual Burst Clustering + Decisions API "Burst Winner" Sprites
// Stage B: 3-Pass Rendered Proof-Sheet Critic Loop (Dirty-Sheet Hill-Climbing)
// ============================================================================

const DECISIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/decisions';
const VISION_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent';

const SLOT_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// ----------------------------------------------------------------------------
// 1. PERCEPTUAL VISUAL FINGERPRINT (12x12 RGB Grid, Zero Dependencies)
// ----------------------------------------------------------------------------
export function computeVisualFingerprintFromCanvas(sourceCanvas) {
  try {
    const size = 12;
    const fpCanvas =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(size, size)
        : document.createElement('canvas');
    fpCanvas.width = size;
    fpCanvas.height = size;
    const ctx = fpCanvas.getContext('2d');
    ctx.drawImage(sourceCanvas, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    const vec = new Float32Array(size * size * 3);
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      vec[j] = r;
      vec[j + 1] = g;
      vec[j + 2] = b;
      rSum += r;
      gSum += g;
      bSum += b;
    }
    const n = size * size;
    return {
      vec,
      warmth: (rSum - bSum) / n,
      luma: (0.299 * rSum + 0.587 * gSum + 0.114 * bSum) / n,
    };
  } catch {
    return null;
  }
}

export function computeVisualSimilarity(fpA, fpB) {
  if (!fpA?.vec || !fpB?.vec || fpA.vec.length !== fpB.vec.length) return 0;
  let absDiff = 0;
  const len = fpA.vec.length;
  for (let i = 0; i < len; i++) {
    absDiff += Math.abs(fpA.vec[i] - fpB.vec[i]);
  }
  const meanAbsDiff = absDiff / len;
  // Convert L1 distance in [0..1] to similarity in [0..1]
  return Math.max(0, Math.min(1, 1 - meanAbsDiff * 2.2));
}

// ----------------------------------------------------------------------------
// 2. ZERO-COST LOCAL BURST CLUSTERING (Temporal + Visual Similarity)
// ----------------------------------------------------------------------------
export function detectBurstClusters(photos, options = {}) {
  const {
    temporalWindowMs = 180_000, // 3 minutes EXIF window (catches re-framed & mirrored selfies)
    seqGapMax = 4, // within 4 consecutive shutter numbers
    temporalSimThreshold = 0.58, // same-scene / different-angle bursts within 3 min EXIF
    seqSimThreshold = 0.80, // consecutive shutter numbers without EXIF require tighter visual match
    globalDupThreshold = 0.89, // exact/near-exact duplicate regardless of timestamp (e.g. "IMG_2977 (1).jpeg")
    maxClusterSize = 6,
  } = options;

  const valid = (photos || []).filter((p) => p && p.fingerprint?.vec);
  if (valid.length < 2) return { clusters: [], photoToClusterId: {} };

  // Sort chronologically so burst adjacency is preserved
  const ordered = [...valid].sort((a, b) => {
    const ta = a.exifTime ?? a.lastModified ?? 0;
    const tb = b.exifTime ?? b.lastModified ?? 0;
    if (ta !== tb) return ta - tb;
    if (typeof a.filenameSeq === 'number' && typeof b.filenameSeq === 'number' && a.filenameSeq !== b.filenameSeq) {
      return a.filenameSeq - b.filenameSeq;
    }
    return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true });
  });

  const parent = ordered.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < ordered.length; i++) {
    for (let j = i + 1; j < ordered.length; j++) {
      const a = ordered[i];
      const b = ordered[j];
      const sim = computeVisualSimilarity(a.fingerprint, b.fingerprint);
      if (sim >= globalDupThreshold) {
        union(i, j);
        continue;
      }

      const closeExif =
        typeof a.exifTime === 'number' &&
        typeof b.exifTime === 'number' &&
        Math.abs(a.exifTime - b.exifTime) <= temporalWindowMs;
      const closeSeq =
        typeof a.filenameSeq === 'number' &&
        typeof b.filenameSeq === 'number' &&
        Math.abs(a.filenameSeq - b.filenameSeq) <= seqGapMax;
      const closeIndex = j - i <= 3 && !a.exifTime && !b.exifTime;

      if ((closeExif && sim >= temporalSimThreshold) || ((closeSeq || closeIndex) && sim >= seqSimThreshold)) {
        union(i, j);
      }
    }
  }

  const groupsMap = new Map();
  ordered.forEach((photo, idx) => {
    const root = find(idx);
    if (!groupsMap.has(root)) groupsMap.set(root, []);
    groupsMap.get(root).push(photo);
  });

  const clusters = [];
  const photoToClusterId = {};
  let clusterIdx = 0;
  for (const members of groupsMap.values()) {
    if (members.length < 2) continue;
    // Split oversized bursts into chunks of maxClusterSize so sprite tiles stay crisp
    for (let k = 0; k < members.length; k += maxClusterSize) {
      const slice = members.slice(k, k + maxClusterSize);
      if (slice.length < 2) continue;
      const cid = `burst_${clusterIdx++}`;
      clusters.push({ id: cid, photos: slice });
      slice.forEach((p) => {
        photoToClusterId[p.id] = cid;
      });
    }
  }

  return { clusters, photoToClusterId };
}

// ----------------------------------------------------------------------------
// 3. CANVAS SPRITE / PROOF-SHEET RENDERERS (Browser HTML5 Canvas)
// ----------------------------------------------------------------------------
function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

function drawCoverImage(ctx, img, dx, dy, dw, dh, objectPosition = '50% 50%') {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const targetRatio = dw / Math.max(1, dh);
  const srcRatio = iw / Math.max(1, ih);

  const [posXStr = '50%', posYStr = '50%'] = String(objectPosition).split(/\s+/);
  const px = Math.max(0, Math.min(1, parseFloat(posXStr) / 100 || 0.5));
  const py = Math.max(0, Math.min(1, parseFloat(posYStr) / 100 || 0.5));

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (srcRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) * px;
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) * py;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();
}

export async function renderBurstSpriteDataUrl(clusterPhotos) {
  const count = Math.min(clusterPhotos.length, SLOT_LETTERS.length);
  const cols = count <= 2 ? 2 : count <= 4 ? 2 : 3;
  const rows = Math.ceil(count / cols);
  const tileW = 360;
  const tileH = 340;
  const pad = 16;

  const canvas = document.createElement('canvas');
  canvas.width = cols * tileW + (cols + 1) * pad;
  canvas.height = rows * tileH + (rows + 1) * pad;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1E1C1A';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < count; i++) {
    const photo = clusterPhotos[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (tileW + pad);
    const y = pad + row * (tileH + pad);

    ctx.fillStyle = '#2B2825';
    ctx.fillRect(x, y, tileW, tileH);

    try {
      const img = await loadImageFromDataUrl(photo.dataUrl);
      drawCoverImage(ctx, img, x, y, tileW, tileH, '50% 50%');
    } catch {
      // ignore missing image
    }

    // High-contrast slot badge (A, B, C, ...)
    ctx.fillStyle = 'rgba(20, 18, 16, 0.86)';
    ctx.fillRect(x + 10, y + 10, 40, 34);
    ctx.fillStyle = '#FAF8F4';
    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(SLOT_LETTERS[i], x + 30, y + 28);
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  return { dataUrl, base64NoPrefix: dataUrl.split(',')[1] };
}

async function drawPageSlotToCanvas(ctx, page, x, y, w, h, pageNum) {
  ctx.fillStyle = '#FCFBF8';
  ctx.fillRect(x, y, w, h);

  const margin = Math.round(w * 0.08);
  const headerH = 18;
  const footerH = 16;
  const innerX = x + margin;
  const innerY = y + margin + headerH;
  const innerW = w - margin * 2;
  const innerH = h - margin * 2 - headerH - footerH;

  if (!page || !page.photos || page.photos.length === 0) {
    ctx.fillStyle = '#B5B0A8';
    ctx.font = 'italic 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Chapter Pause', x + w / 2, y + h / 2);
    return;
  }

  ctx.fillStyle = '#8A847C';
  ctx.font = '600 9px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText((page.chapter || '').replace(/_/g, ' ').toUpperCase().slice(0, 22), innerX, y + margin + 10);

  const gap = 8;
  if (page.template === 'fullPage' && page.photos[0]) {
    try {
      const img = await loadImageFromDataUrl(page.photos[0].dataUrl);
      if (page.styleVariant === 'bleed') {
        drawCoverImage(ctx, img, x, y, w, h, page.photos[0].meta?.objectPosition);
      } else if (page.styleVariant === 'quietSolo') {
        const qw = innerW * 0.72;
        const qh = innerH * 0.72;
        drawCoverImage(
          ctx,
          img,
          innerX + (innerW - qw) / 2,
          innerY + (innerH - qh) / 2,
          qw,
          qh,
          page.photos[0].meta?.objectPosition
        );
      } else {
        drawCoverImage(ctx, img, innerX, innerY, innerW, innerH, page.photos[0].meta?.objectPosition);
      }
    } catch {
      // ignore
    }
  } else if (page.template === 'threeUp') {
    const photos3 = page.photos.slice(0, 3);
    if (page.layoutDir === 'leftHero') {
      const lw = Math.round((innerW - gap) * 0.57);
      const rw = innerW - gap - lw;
      const rh = (innerH - gap) / 2;
      const boxes = [
        [innerX, innerY, lw, innerH],
        [innerX + lw + gap, innerY, rw, rh],
        [innerX + lw + gap, innerY + rh + gap, rw, rh],
      ];
      for (let i = 0; i < photos3.length; i++) {
        try {
          const img = await loadImageFromDataUrl(photos3[i].dataUrl);
          drawCoverImage(ctx, img, ...boxes[i], photos3[i].meta?.objectPosition);
        } catch {
          // ignore
        }
      }
    } else {
      // topHero: 1 wide hero on top (58% height) + 2 supporting frames below (42% height)
      const th = Math.round((innerH - gap) * 0.58);
      const bh = innerH - gap - th;
      const bw = (innerW - gap) / 2;
      const boxes = [
        [innerX, innerY, innerW, th],
        [innerX, innerY + th + gap, bw, bh],
        [innerX + bw + gap, innerY + th + gap, bw, bh],
      ];
      for (let i = 0; i < photos3.length; i++) {
        try {
          const img = await loadImageFromDataUrl(photos3[i].dataUrl);
          drawCoverImage(ctx, img, ...boxes[i], photos3[i].meta?.objectPosition);
        } catch {
          // ignore
        }
      }
    }
  } else if (page.template === 'twoUp') {
    const photos2 = page.photos.slice(0, 2);
    if (page.layoutDir === 'mattedDiptych') {
      // Matted Portrait Diptych: two aspect-[3/4] frames centered vertically inside generous gallery margins (0% face slicing!)
      const cw = (innerW - gap) / 2;
      const ch = Math.min(innerH, cw * (4 / 3));
      const sy = innerY + (innerH - ch) / 2;
      for (let i = 0; i < photos2.length; i++) {
        const p = photos2[i];
        try {
          const img = await loadImageFromDataUrl(p.dataUrl);
          drawCoverImage(ctx, img, innerX + i * (cw + gap), sy, cw, ch, p.meta?.objectPosition);
        } catch {
          // ignore
        }
      }
    } else {
      for (let i = 0; i < photos2.length; i++) {
        const p = photos2[i];
        const sx = page.layoutDir === 'sideBySide' ? innerX + i * ((innerW - gap) / 2 + gap) : innerX;
        const sy = page.layoutDir === 'sideBySide' ? innerY : innerY + i * ((innerH - gap) / 2 + gap);
        const sw = page.layoutDir === 'sideBySide' ? (innerW - gap) / 2 : innerW;
        const sh = page.layoutDir === 'sideBySide' ? innerH : (innerH - gap) / 2;
        try {
          const img = await loadImageFromDataUrl(p.dataUrl);
          drawCoverImage(ctx, img, sx, sy, sw, sh, p.meta?.objectPosition);
        } catch {
          // ignore
        }
      }
    }
  } else if (page.template === 'fourUp') {
    const photos4 = page.photos.slice(0, 4);
    const cw = (innerW - gap) / 2;
    const ch = (innerH - gap) / 2;
    for (let i = 0; i < photos4.length; i++) {
      const p = photos4[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      try {
        const img = await loadImageFromDataUrl(p.dataUrl);
        drawCoverImage(ctx, img, innerX + col * (cw + gap), innerY + row * (ch + gap), cw, ch, p.meta?.objectPosition);
      } catch {
        // ignore
      }
    }
  }

  ctx.fillStyle = '#57534E';
  ctx.font = '10px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(pageNum), x + w - margin, y + h - margin + 4);
}

export async function renderProofSheetDataUrl(spreadsSlice, startSpreadIndex = 0, spreadRatio = 1.6) {
  const count = Math.min(spreadsSlice.length, 4);
  const cols = 2;
  const rows = count <= 2 ? 1 : 2;
  const spreadW = 580;
  const spreadH = Math.round(spreadW / Math.max(1.2, spreadRatio));
  const pad = 28;
  const labelH = 26;

  const canvas = document.createElement('canvas');
  canvas.width = cols * spreadW + (cols + 1) * pad;
  canvas.height = rows * (spreadH + labelH) + (rows + 1) * pad;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#181614';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < count; i++) {
    const spread = spreadsSlice[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (spreadW + pad);
    const y = pad + row * (spreadH + labelH + pad);
    const slotTag = `S${i + 1}`;
    const leftNum = (startSpreadIndex + i) * 2 + 1;
    const rightNum = leftNum + 1;

    // Bold Proof Sheet Header
    ctx.fillStyle = '#FAF8F4';
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      `${slotTag}  ·  Pages ${leftNum}–${rightNum}  ·  ${(spread.chapter || '').replace(/_/g, ' ')}`,
      x,
      y + 16
    );

    const sy = y + labelH;
    // Book cover rim
    ctx.fillStyle = '#3B3632';
    ctx.fillRect(x - 4, sy - 4, spreadW + 8, spreadH + 8);

    if (spread.type === 'twoPageSpread' && spread.photos?.[0]) {
      try {
        const img = await loadImageFromDataUrl(spread.photos[0].dataUrl);
        drawCoverImage(ctx, img, x, sy, spreadW, spreadH, spread.photos[0].meta?.objectPosition);
      } catch {
        // ignore
      }
    } else {
      await drawPageSlotToCanvas(ctx, spread.left, x, sy, spreadW / 2, spreadH, leftNum);
      await drawPageSlotToCanvas(ctx, spread.right, x + spreadW / 2, sy, spreadW / 2, spreadH, rightNum);
    }

    // Center gutter crease
    const gutter = ctx.createLinearGradient(x + spreadW / 2 - 14, 0, x + spreadW / 2 + 14, 0);
    gutter.addColorStop(0, 'rgba(0,0,0,0)');
    gutter.addColorStop(0.5, 'rgba(0,0,0,0.22)');
    gutter.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gutter;
    ctx.fillRect(x + spreadW / 2 - 14, sy, 28, spreadH);
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
  return { dataUrl, base64NoPrefix: dataUrl.split(',')[1] };
}

// ----------------------------------------------------------------------------
// 4. DECISIONS API SCHEMAS FOR STAGE A & STAGE B
// ----------------------------------------------------------------------------
export function buildBurstCriticQuestions(count) {
  const letters = SLOT_LETTERS.slice(0, count);
  const frameCriteria = {};
  letters.forEach((L) => {
    frameCriteria[L] = `Frame ${L} has the cleanest framing, sharpest focus, and best expression/composition.`;
  });
  const secondCriteria = {
    none: 'No second frame is needed — all other frames are redundant near-duplicates.',
  };
  letters.forEach((L) => {
    secondCriteria[L] = `Frame ${L} offers a meaningfully distinct angle, crop scale, or expression worth keeping alongside the best frame.`;
  });

  return {
    are_near_duplicates: {
      type: 'noul',
      instructions:
        'Do two or more labeled frames in this contact grid show essentially the same moment, pose, or scene taken seconds apart?',
    },
    best_frame: {
      type: 'choice',
      instructions:
        'Which single labeled frame (A, B, C...) is the strongest keeper in sharpness, expression, and composition?',
      criteria: frameCriteria,
    },
    keep_second_angle: {
      type: 'choice',
      instructions:
        'Is there a second labeled frame that adds a genuinely different angle or scale worth keeping, or none?',
      criteria: secondCriteria,
    },
  };
}

export function buildProofSheetCriticQuestions(slotCount) {
  const slots = Array.from({ length: slotCount }, (_, i) => `S${i + 1}`);
  const spreadIssueCriteria = (issueDesc) => {
    const c = { none: `No spread on this proof sheet has ${issueDesc}.` };
    slots.forEach((s) => {
      c[s] = `Spread ${s} clearly exhibits ${issueDesc}.`;
    });
    c.multiple = `Two or more spreads on this proof sheet exhibit ${issueDesc}.`;
    return c;
  };
  const weakestCriteria = {
    none_all_strong: 'All spreads on this proof sheet look cohesive, well-cropped, and visually varied.',
  };
  slots.forEach((s) => {
    weakestCriteria[s] = `Spread ${s} is the weakest spread in layout balance, variety, or crop quality.`;
  });

  return {
    duplicate_spread: {
      type: 'choice',
      instructions:
        'Look across all labeled spreads (S1..S4) on this proof sheet. Does any spread repeat essentially the same photo/moment on both pages or across adjacent spreads?',
      criteria: spreadIssueCriteria('repeated or near-duplicate photos of the same moment'),
    },
    bad_crop_spread: {
      type: 'choice',
      instructions:
        'Does any spread slice off a person’s face/head or force a wide scene into an awkwardly narrow vertical strip?',
      criteria: spreadIssueCriteria('an awkward tight crop or sliced face/subject'),
    },
    mood_clash_spread: {
      type: 'choice',
      instructions:
        'Does any spread pair photos with jarring lighting/color-temperature clash or disconnected visual mood?',
      criteria: spreadIssueCriteria('a jarring color/lighting or mood clash'),
    },
    weakest_spread: {
      type: 'choice',
      instructions: 'Which labeled spread looks weakest overall as a printed editorial photo-book spread?',
      criteria: weakestCriteria,
    },
    sheet_coherence_score: {
      type: 'score',
      instructions:
        'Rate the overall editorial quality, visual variety, crop safety, and continuity of these printed spreads.',
      criteria: [
        'Poor — obvious repeated photos, sliced faces, or incoherent pairings.',
        'Fair — noticeable repetition or tight crops that need refinement.',
        'Strong — cohesive pacing, varied framing, clean crops, and pleasing flow.',
        'Gallery-grade — every spread feels curated, distinct, balanced, and print-ready.',
      ],
    },
  };
}

// ----------------------------------------------------------------------------
// 5. UNIFIED DECISIONS API / VISION / SIMULATOR CALLER FOR COMPOSITE IMAGES
// ----------------------------------------------------------------------------
async function callCompositeCritic({ base64NoPrefix, questions, engineMode, apiKey, resolution = 'medium' }) {
  if (engineMode === 'decisions' && apiKey) {
    const payload = {
      model: 'gemini-decision-1',
      input: [
        {
          type: 'image',
          data: base64NoPrefix,
          mime_type: 'image/jpeg',
          resolution,
        },
      ],
      questions,
    };
    const res = await fetch(DECISIONS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => res.statusText);
      throw Object.assign(new Error(`Refinement Decisions API (${res.status}): ${txt.slice(0, 180)}`), { status: res.status });
    }
    const data = await res.json();
    const inputTokens = data.usage?.input_tokens ?? (resolution === 'medium' ? 680 : 266) + Math.ceil(JSON.stringify(questions).length / 4);
    return {
      answers: data.answers || {},
      usage: {
        engine: 'decisions',
        inputTokens,
        outputTokens: 0,
        costUsd: (inputTokens / 1_000_000) * 0.1,
        isExact: Boolean(data.usage?.input_tokens),
      },
    };
  }

  if (engineMode === 'gemini_vision' && apiKey) {
    const prompt = `You are a photo-book art director evaluating a labeled composite sheet. Return ONLY valid JSON mapping each question key to its answer object:
- for "choice": {"choice": "<option_key>", "confidence": 0.9}
- for "noul": {"noul": "yes" | "no", "confidence": 0.9}
- for "score": {"score": 0..3}
Questions:\n${JSON.stringify(questions, null, 2)}`;

    const res = await fetch(`${VISION_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: 'image/jpeg', data: base64NoPrefix } },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => res.statusText);
      throw Object.assign(new Error(`Refinement Vision Fallback (${res.status}): ${txt.slice(0, 180)}`), { status: res.status });
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(text);
    const inTok = data.usageMetadata?.promptTokenCount || 900;
    const outTok = data.usageMetadata?.candidatesTokenCount || 180;
    return {
      answers: parsed,
      usage: {
        engine: 'gemini_vision',
        inputTokens: inTok,
        outputTokens: outTok,
        costUsd: (inTok / 1_000_000) * 0.5 + (outTok / 1_000_000) * 3.0,
        isExact: Boolean(data.usageMetadata?.promptTokenCount),
      },
    };
  }

  return null; // Caller handles local simulator fallback
}

// ----------------------------------------------------------------------------
// 6. STAGE A EXECUTOR: BURST DEDUPLICATION
// ----------------------------------------------------------------------------
function getPhotoQualityRank(p) {
  const ans = p.answers || {};
  const comp = typeof ans.visual_composition_score?.score === 'number' ? ans.visual_composition_score.score : 1.5;
  const imp = typeof ans.story_importance?.score === 'number' ? ans.story_importance.score : 1.5;
  const { blurProb, awkwardProb } = assessPhotoCulling(ans);
  return comp * 0.55 + imp * 0.45 - blurProb * 2.0 - awkwardProb * 1.5;
}

export async function runStageABurstDedup({
  photos,
  pinnedIds = new Set(),
  cullThreshold = DEFAULT_CULL_THRESHOLD,
  engineMode = 'simulator',
  apiKey = '',
  onProgress = null,
}) {
  // Only rank and compare frames that the book compiler could keep.
  const eligiblePhotos = (photos || []).filter(
    (photo) =>
      photo?.status === 'done' &&
      photo.answers &&
      (pinnedIds.has(photo.id) || !assessPhotoCulling(photo.answers, cullThreshold).isCulled)
  );
  const { clusters } = detectBurstClusters(eligiblePhotos);
  const suppressedIds = new Set();
  const burstLogs = [];
  let totalCalls = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCostUsd = 0;

  if (clusters.length === 0) {
    if (engineMode === 'simulator') {
      await new Promise((r) => setTimeout(r, 1100));
    }
    return { suppressedIds, burstLogs, clustersFound: 0, totalCalls, totalInputTokens, totalOutputTokens, totalCostUsd };
  }

  const simClusterDelayMs = engineMode === 'simulator' ? Math.max(140, Math.min(340, Math.round(1800 / clusters.length))) : 0;

  for (let idx = 0; idx < clusters.length; idx++) {
    const cluster = clusters[idx];
    onProgress?.({ done: idx, total: clusters.length, clusterSize: cluster.photos.length });

    let keeperIds = new Set();
    let areNearDups = true;

    if (engineMode === 'simulator') {
      await new Promise((r) => setTimeout(r, simClusterDelayMs));
    }

    if ((engineMode === 'decisions' || engineMode === 'gemini_vision') && apiKey) {
      try {
        const { base64NoPrefix } = await renderBurstSpriteDataUrl(cluster.photos);
        const questions = buildBurstCriticQuestions(cluster.photos.length);
        const res = await callCompositeCritic({
          base64NoPrefix,
          questions,
          engineMode,
          apiKey,
          resolution: 'medium',
        });
        if (res) {
          totalCalls += 1;
          totalInputTokens += res.usage.inputTokens;
          totalOutputTokens += res.usage.outputTokens;
          totalCostUsd += res.usage.costUsd;

          const dupAns = res.answers.are_near_duplicates;
          const dupProb =
            typeof dupAns?.noul === 'number'
              ? dupAns.noul
              : dupAns?.probabilities?.yes ?? (dupAns?.noul === 'yes' ? 0.9 : 0.15);
          areNearDups = dupProb >= 0.52;

          if (areNearDups) {
            const bestLetter = res.answers.best_frame?.choice;
            const bestIdx = SLOT_LETTERS.indexOf(bestLetter);
            if (bestIdx >= 0 && cluster.photos[bestIdx]) {
              keeperIds.add(cluster.photos[bestIdx].id);
            }
            const secondLetter = res.answers.keep_second_angle?.choice;
            const secondConf = res.answers.keep_second_angle?.confidence ?? 0.7;
            const secondIdx = SLOT_LETTERS.indexOf(secondLetter);
            if (secondIdx >= 0 && secondConf >= 0.72 && cluster.photos[secondIdx]) {
              keeperIds.add(cluster.photos[secondIdx].id);
            }
          }
        }
      } catch (error) {
        if (['AbortError', 'TimeoutError'].includes(error.name) || error.status === 429) throw error;
        // Graceful fallback to local visual + score winner
      }
    }

    // Fallback or Simulator mode: pick highest-scoring photo in burst
    if (areNearDups && keeperIds.size === 0) {
      const sorted = [...cluster.photos].sort((a, b) => getPhotoQualityRank(b) - getPhotoQualityRank(a));
      keeperIds.add(sorted[0].id);
    }

    if (areNearDups) {
      for (const p of cluster.photos) if (pinnedIds.has(p.id)) keeperIds.add(p.id);
      const removedNames = [];
      cluster.photos.forEach((p) => {
        if (!keeperIds.has(p.id)) {
          suppressedIds.add(p.id);
          removedNames.push(p.name);
        }
      });
      burstLogs.push({
        clusterId: cluster.id,
        total: cluster.photos.length,
        kept: keeperIds.size,
        suppressed: removedNames.length,
        removedNames,
      });
    }
  }

  onProgress?.({ done: clusters.length, total: clusters.length, clusterSize: 0 });
  return {
    suppressedIds,
    burstLogs,
    clustersFound: clusters.length,
    totalCalls,
    totalInputTokens,
    totalOutputTokens,
    totalCostUsd,
  };
}

// ----------------------------------------------------------------------------
// 7. STAGE B EXECUTOR: 3-PASS RENDERED PROOF-SHEET CRITIC LOOP
// ----------------------------------------------------------------------------
function extractSpreadPhotos(spread) {
  if (!spread) return [];
  if (spread.type === 'twoPageSpread') return spread.photos || [];
  return [...(spread.left?.photos || []), ...(spread.right?.photos || [])];
}

function getSheetSignature(spreadsSlice) {
  return spreadsSlice
    .map((sp) => {
      const ids = extractSpreadPhotos(sp).map((p) => p.id).join(',');
      const tpl = sp.type === 'twoPageSpread' ? '2P' : `${sp.left?.template}:${sp.left?.layoutDir || ''}|${sp.right?.template}:${sp.right?.layoutDir || ''}`;
      return `${tpl}[${ids}]`;
    })
    .join('||');
}

// Local deterministic proof-sheet auditor (used in Simulator mode or API fallback)
function simulateProofSheetAudit(spreadsSlice) {
  let duplicateSpread = 'none';
  let badCropSpread = 'none';
  let moodClashSpread = 'none';
  let weakestSpread = 'none_all_strong';
  let worstScore = 3.0;
  let scoreSum = 0;

  spreadsSlice.forEach((sp, idx) => {
    const tag = `S${idx + 1}`;
    const spPhotos = extractSpreadPhotos(sp);
    let spScore = 2.65;

    // 1. Check intra-spread visual duplicates
    for (let i = 0; i < spPhotos.length; i++) {
      for (let j = i + 1; j < spPhotos.length; j++) {
        const sim = computeVisualSimilarity(spPhotos[i].fingerprint, spPhotos[j].fingerprint);
        if (sim >= 0.79) {
          duplicateSpread = duplicateSpread === 'none' ? tag : 'multiple';
          spScore -= 0.9;
        }
      }
    }

    // 2. Check narrow sideBySide crop risk OR portrait squeezed into wide stacked slot!
    const checkPageCrop = (page) => {
      if (!page || page.template !== 'twoUp') return false;
      if (page.layoutDir === 'sideBySide') {
        return (page.photos || []).some((p) => {
          const ratio = (p.width || 3) / Math.max(1, p.height || 4);
          return ratio > 0.72 || p.meta?.subjectPos !== 'center';
        });
      }
      if (page.layoutDir === 'stacked') {
        return (page.photos || []).some((p) => p.aspect === 'portrait');
      }
      return false;
    };
    if (checkPageCrop(sp.left) || checkPageCrop(sp.right)) {
      badCropSpread = badCropSpread === 'none' ? tag : 'multiple';
      spScore -= 0.7;
    }

    // 3. Check lighting temperature clash inside same spread
    if (spPhotos.length >= 2) {
      const lights = new Set(spPhotos.map((p) => p.meta?.lighting).filter(Boolean));
      if (lights.has('warm_golden') && lights.has('moody_night')) {
        moodClashSpread = moodClashSpread === 'none' ? tag : 'multiple';
        spScore -= 0.45;
      }
    }

    scoreSum += Math.max(0.5, spScore);
    if (spScore < worstScore) {
      worstScore = spScore;
      if (spScore < 2.25) weakestSpread = tag;
    }
  });

  return {
    duplicate_spread: { choice: duplicateSpread },
    bad_crop_spread: { choice: badCropSpread },
    mood_clash_spread: { choice: moodClashSpread },
    weakest_spread: { choice: weakestSpread },
    sheet_coherence_score: { score: Number((scoreSum / Math.max(1, spreadsSlice.length)).toFixed(2)) },
  };
}

function cloneConstraints(c) {
  return {
    suppressedIds: new Set(c.suppressedIds || []),
    disallowNarrowStripIds: new Set(c.disallowNarrowStripIds || []),
    forceFullPageIds: new Set(c.forceFullPageIds || []),
    pairBans: new Set(c.pairBans || []),
  };
}

export async function runStageBProofCritic({
  photos,
  bookConfig,
  layer2Questions,
  chapterWeights,
  chapterSpreadDeltas,
  initialConstraints,
  bookFormat = 'portrait',
  spreadRatio = 1.6,
  compileFn,
  engineMode = 'simulator',
  apiKey = '',
  maxPasses = 3,
  onProgress = null,
}) {
  let currentConstraints = cloneConstraints(initialConstraints || {});
  let currentBook = compileFn(
    photos,
    bookConfig,
    layer2Questions,
    chapterWeights,
    chapterSpreadDeltas,
    currentConstraints,
    bookFormat
  );

  let bestConstraints = cloneConstraints(currentConstraints);
  let bestBook = currentBook;
  let bestAvgScore = -1;

  const sheetCache = new Map(); // signature -> audit result
  const fixesApplied = [];
  let totalCalls = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCostUsd = 0;
  let passesRun = 0;
  let lastSheetReports = [];

  if (!currentBook.spreads || currentBook.spreads.length === 0) {
    return {
      bestConstraints,
      bestBook,
      passesRun: 0,
      totalCalls: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCostUsd: 0,
      fixesApplied,
      sheetReports: [],
    };
  }

  for (let pass = 1; pass <= maxPasses; pass++) {
    passesRun = pass;
    const sheets = [];
    for (let i = 0; i < currentBook.spreads.length; i += 4) {
      sheets.push({
        sheetIdx: sheets.length,
        startSpreadIdx: i,
        spreads: currentBook.spreads.slice(i, i + 4),
      });
    }

    onProgress?.({ pass, maxPasses, totalSheets: sheets.length, doneSheets: 0 });

    const nextConstraints = cloneConstraints(currentConstraints);
    let passScoreSum = 0;
    let mutationsThisPass = 0;
    const reports = [];

    const simSheetDelayMs =
      engineMode === 'simulator'
        ? Math.max(160, Math.min(380, Math.round(1400 / Math.max(1, sheets.length))))
        : 0;

    for (let sIdx = 0; sIdx < sheets.length; sIdx++) {
      const sheet = sheets[sIdx];
      const sig = getSheetSignature(sheet.spreads);
      let answers = sheetCache.get(sig);

      if (!answers) {
        if (engineMode === 'simulator') {
          await new Promise((r) => setTimeout(r, simSheetDelayMs));
        }
        if ((engineMode === 'decisions' || engineMode === 'gemini_vision') && apiKey) {
          try {
            const { base64NoPrefix } = await renderProofSheetDataUrl(sheet.spreads, sheet.startSpreadIdx, spreadRatio);
            const questions = buildProofSheetCriticQuestions(sheet.spreads.length);
            const res = await callCompositeCritic({
              base64NoPrefix,
              questions,
              engineMode,
              apiKey,
              resolution: 'medium',
            });
            if (res) {
              answers = res.answers;
              totalCalls += 1;
              totalInputTokens += res.usage.inputTokens;
              totalOutputTokens += res.usage.outputTokens;
              totalCostUsd += res.usage.costUsd;
            }
          } catch (error) {
            if (['AbortError', 'TimeoutError'].includes(error.name) || error.status === 429) throw error;
            // Fall back to deterministic simulator if API call fails
          }
        }
        if (!answers) {
          answers = simulateProofSheetAudit(sheet.spreads);
        }
        sheetCache.set(sig, answers);
      }

      const sheetScore =
        typeof answers.sheet_coherence_score?.score === 'number'
          ? answers.sheet_coherence_score.score
          : 2.2;
      passScoreSum += sheetScore;

      const dupFlag = answers.duplicate_spread?.choice || 'none';
      const cropFlag = answers.bad_crop_spread?.choice || 'none';
      const moodFlag = answers.mood_clash_spread?.choice || 'none';
      const weakFlag = answers.weakest_spread?.choice || 'none_all_strong';

      reports.push({
        sheetIdx: sIdx,
        startSpreadIdx: sheet.startSpreadIdx,
        score: sheetScore,
        dupFlag,
        cropFlag,
        moodFlag,
        weakFlag,
      });

      const resolveTargets = (flag) => {
        if (!flag || flag === 'none' || flag === 'none_all_strong') return [];
        if (flag === 'multiple') return sheet.spreads;
        const m = String(flag).match(/^S(\d+)$/);
        if (!m) return [];
        const target = sheet.spreads[Number(m[1]) - 1];
        return target ? [target] : [];
      };

      // Mutation 1: Duplicate moment flagged -> suppress weaker twin in that spread
      for (const sp of resolveTargets(dupFlag)) {
        const spPhotos = extractSpreadPhotos(sp);
        if (spPhotos.length >= 2) {
          let bestSim = -1;
          let twinPair = null;
          for (let a = 0; a < spPhotos.length; a++) {
            for (let b = a + 1; b < spPhotos.length; b++) {
              const sim = computeVisualSimilarity(spPhotos[a].fingerprint, spPhotos[b].fingerprint);
              if (sim > bestSim) {
                bestSim = sim;
                twinPair = [spPhotos[a], spPhotos[b]];
              }
            }
          }
          if (twinPair) {
            const [p1, p2] = twinPair;
            const weaker = (p1.meta?.compositeScore ?? 0) >= (p2.meta?.compositeScore ?? 0) ? p2 : p1;
            if (!bookConfig?.pinnedIds?.has(weaker.id) && !nextConstraints.suppressedIds.has(weaker.id)) {
              nextConstraints.suppressedIds.add(weaker.id);
              mutationsThisPass += 1;
              fixesApplied.push(`Pass ${pass}: Removed near-duplicate "${weaker.name}" from Spread ${sp.index + 1}`);
            }
          }
        }
      }

      // Mutation 2: Bad crop / sliced face flagged -> disallow narrow vertical strips on those photos
      for (const sp of resolveTargets(cropFlag)) {
        const spPhotos = extractSpreadPhotos(sp);
        spPhotos.forEach((p) => {
          if (!nextConstraints.disallowNarrowStripIds.has(p.id)) {
            nextConstraints.disallowNarrowStripIds.add(p.id);
            mutationsThisPass += 1;
          }
        });
        fixesApplied.push(`Pass ${pass}: Widened crop layout on Spread ${sp.index + 1}`);
      }

      // Mutation 3: Color/mood clash flagged -> ban pairing those two photos together
      for (const sp of resolveTargets(moodFlag)) {
        const spPhotos = extractSpreadPhotos(sp);
        if (spPhotos.length >= 2) {
          const key = [spPhotos[0].id, spPhotos[1].id].sort().join('::');
          if (!nextConstraints.pairBans.has(key)) {
            nextConstraints.pairBans.add(key);
            mutationsThisPass += 1;
            fixesApplied.push(`Pass ${pass}: Separated clashing mood pair on Spread ${sp.index + 1}`);
          }
        }
      }

      // Mutation 4: Weakest spread on low-scoring sheet -> swap out lowest-scoring photo if unused photos exist
      if (sheetScore < 2.25 && currentBook.unused && currentBook.unused.length > 0) {
        for (const sp of resolveTargets(weakFlag)) {
          const spPhotos = extractSpreadPhotos(sp);
          if (spPhotos.length >= 2) {
            const weakest = [...spPhotos].sort(
              (a, b) => (a.meta?.compositeScore ?? 0) - (b.meta?.compositeScore ?? 0)
            )[0];
            if (weakest && !bookConfig?.pinnedIds?.has(weakest.id) && !nextConstraints.suppressedIds.has(weakest.id)) {
              nextConstraints.suppressedIds.add(weakest.id);
              mutationsThisPass += 1;
              fixesApplied.push(`Pass ${pass}: Replaced low-coherence frame "${weakest.name}" on Spread ${sp.index + 1}`);
            }
          }
        }
      }

      onProgress?.({ pass, maxPasses, totalSheets: sheets.length, doneSheets: sIdx + 1 });
    }

    const avgScore = passScoreSum / Math.max(1, sheets.length);
    lastSheetReports = reports;

    // Monotonic hill-climbing: preserve highest-scoring book state
    if (avgScore >= bestAvgScore) {
      bestAvgScore = avgScore;
      bestConstraints = cloneConstraints(currentConstraints);
      bestBook = currentBook;
    }

    const allClean = reports.every(
      (r) => r.score >= 2.35 && r.dupFlag === 'none' && r.cropFlag === 'none' && r.moodFlag === 'none'
    );
    if (allClean || mutationsThisPass === 0 || pass === maxPasses) {
      // In Offline Demo Simulator, show a brief second composition beat if Pass 1 finished early
      if (engineMode === 'simulator' && pass === 1) {
        onProgress?.({ pass: 2, maxPasses, totalSheets: sheets.length, doneSheets: 0 });
        await new Promise((r) => setTimeout(r, 1200));
      }
      break;
    }

    currentConstraints = nextConstraints;
    currentBook = compileFn(
      photos,
      bookConfig,
      layer2Questions,
      chapterWeights,
      chapterSpreadDeltas,
      currentConstraints,
      bookFormat
    );
  }

  return {
    bestConstraints,
    bestBook,
    bestAvgScore: Number(Math.max(0, bestAvgScore).toFixed(2)),
    passesRun,
    totalCalls,
    totalInputTokens,
    totalOutputTokens,
    totalCostUsd,
    fixesApplied,
    sheetReports: lastSheetReports,
  };
}
