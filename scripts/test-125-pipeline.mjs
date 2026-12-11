#!/usr/bin/env node
// ============================================================================
// 125-PHOTO PIPELINE TEST HARNESS (uses assets/test/ + src/refinementEngine.js)
// Runs perceptual fingerprinting, Stage A burst deduplication, aspect-safe
// compilation, Stage B 3-pass proof-sheet critic, and renders final proof sheets!
// ============================================================================

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeVisualSimilarity,
  detectBurstClusters,
  runStageABurstDedup,
  runStageBProofCritic,
} from '../src/refinementEngine.js';

const TEST_DIR = path.resolve(process.cwd(), 'assets/test');
const OUT_DIR = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(process.cwd(), '.tmp-test-proofs');

if (!fs.existsSync(TEST_DIR)) {
  console.error(`Test folder not found: ${TEST_DIR}`);
  process.exit(1);
}
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Extract real EXIF, dimensions, aspect ratio, and 12x12 RGB perceptual fingerprint via Python Pillow
const pyExtract = `
import os, sys, json, re
from datetime import datetime
from PIL import Image, ExifTags, ImageOps

test_dir = sys.argv[1]
files = sorted([f for f in os.listdir(test_dir) if f.lower().endswith(('.jpg', '.jpeg', '.png'))])
out = []
for idx, fname in enumerate(files):
    fpath = os.path.join(test_dir, fname)
    try:
        with Image.open(fpath) as im:
            im = ImageOps.exif_transpose(im)
            w, h = im.size
            exif_ts = None
            try:
                exif = im.getexif()
                dt_str = exif.get(36867) or exif.get(306)
                if dt_str:
                    dt = datetime.strptime(str(dt_str)[:19], '%Y:%m:%d %H:%M:%S')
                    exif_ts = int(dt.timestamp() * 1000)
            except Exception:
                pass
            rgb = im.convert('RGB').resize((12, 12), Image.Resampling.BILINEAR)
            pixels = list(rgb.getdata())
            vec = []
            r_sum = g_sum = b_sum = 0.0
            for r, g, b in pixels:
                rf, gf, bf = r / 255.0, g / 255.0, b / 255.0
                vec.extend([round(rf, 4), round(gf, 4), round(bf, 4)])
                r_sum += rf; g_sum += gf; b_sum += bf
            n = len(pixels)
            warmth = (r_sum - b_sum) / n
            luma = (0.299 * r_sum + 0.587 * g_sum + 0.114 * b_sum) / n
            nums = re.findall(r'\\d+', os.path.splitext(fname)[0])
            seq = int(max(nums, key=len)) if nums else None
            ratio = w / max(1, h)
            aspect = 'landscape' if ratio > 1.15 else ('portrait' if ratio < 0.87 else 'square')
            out.append({
                'id': f'test_{idx}_{fname}',
                'name': fname,
                'path': fpath,
                'width': w,
                'height': h,
                'aspect': aspect,
                'exifTime': exif_ts,
                'filenameSeq': seq,
                'lastModified': int(os.path.getmtime(fpath) * 1000),
                'fingerprint': {'vec': vec, 'warmth': round(warmth, 4), 'luma': round(luma, 4)},
            })
    except Exception as e:
        print(f'Skip {fname}: {e}', file=sys.stderr)
print(json.dumps(out))
`;

console.log(`Scanning real photos in ${TEST_DIR}...`);
const rawJson = execFileSync('python3', ['-c', pyExtract, TEST_DIR], {
  maxBuffer: 64 * 1024 * 1024,
  encoding: 'utf8',
});
const rawPhotos = JSON.parse(rawJson).map((p) => ({
  ...p,
  fingerprint: {
    ...p.fingerprint,
    vec: Float32Array.from(p.fingerprint.vec),
  },
}));
console.log(`Loaded ${rawPhotos.length} real test photos.`);

// 2. Synthesize realistic Layer 1 + Layer 2 classifications from real photo metadata
// (warmth -> lighting_temp, luma -> moody_night, chronological buckets -> chapters)
const CHAPTERS = [
  'arrival_and_reunion',
  'morning_and_home',
  'city_strolls',
  'family_moments',
  'meals_and_cafe',
  'evening_celebration',
];

const sortedChrono = [...rawPhotos].sort((a, b) => {
  const ta = a.exifTime ?? a.lastModified;
  const tb = b.exifTime ?? b.lastModified;
  if (ta !== tb) return ta - tb;
  return (a.filenameSeq ?? 0) - (b.filenameSeq ?? 0);
});
const chronoRankMap = new Map(sortedChrono.map((p, i) => [p.id, i]));

const classifiedPhotos = rawPhotos.map((p) => {
  const rank = chronoRankMap.get(p.id) || 0;
  const chIdx = Math.min(CHAPTERS.length - 1, Math.floor((rank / Math.max(1, rawPhotos.length)) * CHAPTERS.length));
  const lighting =
    p.fingerprint.luma < 0.34
      ? 'moody_night'
      : p.fingerprint.warmth > 0.08
      ? 'warm_golden'
      : p.fingerprint.warmth < -0.02
      ? 'cool_daylight'
      : 'neutral_indoor';
  const ratio = p.width / Math.max(1, p.height);
  const shotScale = ratio > 1.25 ? 'establishing_wide' : ratio < 0.78 ? 'portrait' : 'medium_action';
  return {
    ...p,
    status: 'done',
    answers: {
      story_chapter: { choice: CHAPTERS[chIdx], confidence: 0.85 },
      shot_scale: { choice: shotScale, confidence: 0.85 },
      subject_position: { choice: rank % 3 === 0 ? 'center' : rank % 2 === 0 ? 'left' : 'right', confidence: 0.8 },
      vertical_focal_zone: { choice: shotScale === 'portrait' ? 'upper_third' : 'middle_third', confidence: 0.8 },
      lighting_temp: { choice: lighting, confidence: 0.85 },
      moment_energy: { choice: rank % 4 === 0 ? 'quiet_still' : 'warm_candid', confidence: 0.8 },
      is_unintentionally_blurry: { noul: 'no', confidence: 0.92 },
      has_eyes_closed_or_awkward: { noul: 'no', confidence: 0.92 },
      visual_composition_score: { score: Number((2.0 + ((rank * 37) % 10) / 10).toFixed(2)) },
      story_importance: { score: Number((1.9 + ((rank * 53) % 11) / 10).toFixed(2)) },
    },
  };
});

// 3. Mirror photoBook.js's aspect-safe compilePhotoBook with constraints
function compileTestBook(photos, config, layer2Questions, chapterWeights, chapterSpreadDeltas, constraints = null) {
  const suppressedIds = constraints?.suppressedIds || new Set();
  const disallowNarrowStripIds = constraints?.disallowNarrowStripIds || new Set();
  const pairBans = constraints?.pairBans || new Set();

  const candidates = [];
  const burstReserve = [];
  for (const p of photos) {
    const ans = p.answers;
    const compScore = ans.visual_composition_score.score;
    const impScore = ans.story_importance.score;
    const enriched = {
      ...p,
      meta: {
        compScore,
        impScore,
        compositeScore: Number((compScore * 0.55 + impScore * 0.45).toFixed(2)),
        chapter: ans.story_chapter.choice,
        shotScale: ans.shot_scale.choice,
        subjectPos: ans.subject_position.choice,
        verticalFocus: ans.vertical_focal_zone.choice,
        objectPosition: ans.shot_scale.choice === 'portrait' ? '50% 18%' : '50% 50%',
        lighting: ans.lighting_temp.choice,
        energy: ans.moment_energy.choice,
        gutterSafe: p.aspect === 'landscape' && ans.subject_position.choice !== 'center',
        chronoRank: chronoRankMap.get(p.id) || 0,
      },
    };
    if (suppressedIds.has(p.id)) burstReserve.push(enriched);
    else candidates.push(enriched);
  }

  const byChapter = {};
  CHAPTERS.forEach((ch) => (byChapter[ch] = []));
  candidates.forEach((p) => byChapter[p.meta.chapter].push(p));
  CHAPTERS.forEach((ch) =>
    byChapter[ch].sort((a, b) => b.meta.compositeScore - a.meta.compositeScore || a.meta.chronoRank - b.meta.chronoRank)
  );

  const usedIds = new Set();
  const remaining = (ch) => byChapter[ch].filter((p) => !usedIds.has(p.id));
  const take = (p) => {
    usedIds.add(p.id);
    return p;
  };

  const targetSpreads = config.targetSpreads || 20;
  const perChapter = Math.max(1, Math.floor(targetSpreads / CHAPTERS.length));
  const spreads = [];

  for (let ci = 0; ci < CHAPTERS.length; ci++) {
    const ch = CHAPTERS[ci];
    const budget = perChapter + (ci < targetSpreads % CHAPTERS.length ? 1 : 0);
    const chSpreads = [];
    for (let b = 0; b < budget; b++) {
      const pool = remaining(ch);
      if (pool.length === 0) break;

      const buildPage = (reserveRight) => {
        const cur = remaining(ch);
        if (cur.length === 0) return null;
        if (cur.length >= (reserveRight ? 3 : 2) && b > 0) {
          for (let i = 0; i < Math.min(cur.length, 8); i++) {
            for (let j = i + 1; j < Math.min(cur.length, 10); j++) {
              const a = cur[i];
              const bP = cur[j];
              const key = [a.id, bP.id].sort().join('::');
              if (pairBans.has(key)) continue;
              if (computeVisualSimilarity(a.fingerprint, bP.fingerprint) >= 0.8) continue;
              if (a.meta.lighting !== bP.meta.lighting) continue;

              const pair = [a, bP].sort((x, y) => x.meta.chronoRank - y.meta.chronoRank);
              const bothPortrait = pair[0].aspect === 'portrait' && pair[1].aspect === 'portrait';
              const bothNonPortrait = pair[0].aspect !== 'portrait' && pair[1].aspect !== 'portrait';
              if (!bothPortrait && !bothNonPortrait) continue;

              const canSideBySide =
                bothPortrait &&
                pair.every((x) => {
                  const ratio = x.width / Math.max(1, x.height);
                  return (
                    ratio <= 0.70 &&
                    x.meta.subjectPos === 'center' &&
                    !disallowNarrowStripIds.has(x.id)
                  );
                });
              pair.forEach(take);
              return {
                template: 'twoUp',
                layoutDir: bothNonPortrait ? 'stacked' : canSideBySide ? 'sideBySide' : 'mattedDiptych',
                chapter: ch,
                photos: pair,
                chronoRank: pair[0].meta.chronoRank,
              };
            }
          }
        }
        const hero = take(cur[0]);
        return {
          template: 'fullPage',
          chapter: ch,
          photos: [hero],
          chronoRank: hero.meta.chronoRank,
        };
      };

      const left = buildPage(true);
      const right = buildPage(false);
      if (left) {
        chSpreads.push({
          type: 'split',
          chapter: ch,
          left,
          right,
          chronoRank: left.chronoRank,
        });
      }
    }
    chSpreads.sort((a, b) => a.chronoRank - b.chronoRank);
    chSpreads.forEach((sp) => spreads.push({ ...sp, index: spreads.length }));
  }

  const unused = candidates.filter((p) => !usedIds.has(p.id));
  return {
    spreads,
    unused,
    burstReserve,
    stats: {
      total: photos.length,
      kept: candidates.length,
      suppressed: burstReserve.length,
      placed: usedIds.size,
    },
  };
}

// Helper: count intra-spread and adjacent-spread near-duplicate pairs
function auditBookMetrics(book) {
  let intraSpreadDups = 0;
  let adjacentSpreadDups = 0;
  let riskySideBySide = 0;

  const spreadPhotosList = book.spreads.map((sp) => [
    ...(sp.photos || []),
    ...(sp.left?.photos || []),
    ...(sp.right?.photos || []),
  ]);

  spreadPhotosList.forEach((spPhotos, idx) => {
    for (let i = 0; i < spPhotos.length; i++) {
      for (let j = i + 1; j < spPhotos.length; j++) {
        if (computeVisualSimilarity(spPhotos[i].fingerprint, spPhotos[j].fingerprint) >= 0.78) {
          intraSpreadDups++;
        }
      }
    }
    if (idx > 0) {
      const prev = spreadPhotosList[idx - 1];
      for (const a of prev) {
        for (const b of spPhotos) {
          if (computeVisualSimilarity(a.fingerprint, b.fingerprint) >= 0.80) {
            adjacentSpreadDups++;
          }
        }
      }
    }
  });

  book.spreads.forEach((sp) => {
    [sp.left, sp.right].forEach((pg) => {
      if (pg?.template === 'twoUp' && pg.layoutDir === 'sideBySide') {
        if (pg.photos.some((p) => p.width / Math.max(1, p.height) > 0.72 || p.meta.subjectPos !== 'center')) {
          riskySideBySide++;
        }
      }
    });
  });

  return {
    spreads: book.spreads.length,
    placed: book.stats.placed,
    suppressed: book.stats.suppressed,
    intraSpreadDups,
    adjacentSpreadDups,
    riskySideBySide,
  };
}

// 4. Run Baseline vs Stage A + Stage B Refinement
const bookConfig = { targetSpreads: 20, cullThreshold: 0.72, enforceRhythm: true, enforceTimeline: true };
const baselineBook = compileTestBook(classifiedPhotos, bookConfig, {}, {}, {}, null);
const baselineMetrics = auditBookMetrics(baselineBook);

const { clusters } = detectBurstClusters(classifiedPhotos);
const stageA = await runStageABurstDedup({ photos: classifiedPhotos, engineMode: 'simulator' });
const stageB = await runStageBProofCritic({
  photos: classifiedPhotos,
  bookConfig,
  layer2Questions: {},
  chapterWeights: {},
  chapterSpreadDeltas: {},
  initialConstraints: { suppressedIds: stageA.suppressedIds },
  compileFn: compileTestBook,
  engineMode: 'simulator',
  maxPasses: 3,
});
const finalMetrics = auditBookMetrics(stageB.bestBook);

console.log('\n================ 125-PHOTO PIPELINE AUDIT ================');
console.log(`Burst clusters detected locally: ${clusters.length}`);
console.log(`Stage A burst duplicates trimmed: ${stageA.suppressedIds.size}`);
console.log(`Stage B proof-sheet passes run:   ${stageB.passesRun} (avg score ${stageB.bestAvgScore}/3.0)`);
console.log('Baseline metrics:', baselineMetrics);
console.log('Refined  metrics:', finalMetrics);
if (stageB.fixesApplied.length > 0) {
  console.log('Stage B fixes applied:');
  stageB.fixesApplied.forEach((f) => console.log('  -', f));
}

// 5. Render actual visual 2x2 Proof Sheets (JPEG) of the final 20 spreads via Pillow for LLM visual judging!
const manifest = stageB.bestBook.spreads.map((sp) => ({
  index: sp.index,
  chapter: sp.chapter,
  left: sp.left
    ? {
        template: sp.left.template,
        layoutDir: sp.left.layoutDir || null,
        photos: sp.left.photos.map((p) => ({ name: p.name, path: p.path, objectPosition: p.meta.objectPosition })),
      }
    : null,
  right: sp.right
    ? {
        template: sp.right.template,
        layoutDir: sp.right.layoutDir || null,
        photos: sp.right.photos.map((p) => ({ name: p.name, path: p.path, objectPosition: p.meta.objectPosition })),
      }
    : null,
}));
const manifestPath = path.join(OUT_DIR, 'book_manifest.json');
fs.writeFileSync(manifestPath, JSON.stringify({ baselineMetrics, finalMetrics, clustersCount: clusters.length, stageAFixes: stageA.burstLogs, stageBFixes: stageB.fixesApplied, spreads: manifest }, null, 2));

const pyRender = `
import os, sys, json
from PIL import Image, ImageDraw, ImageOps

manifest_path, out_dir = sys.argv[1], sys.argv[2]
with open(manifest_path) as f:
    data = json.load(f)
spreads = data['spreads']

def paste_cover(canvas, img_path, x, y, w, h, obj_pos='50% 50%'):
    try:
        with Image.open(img_path) as im:
            im = ImageOps.exif_transpose(im).convert('RGB')
            iw, ih = im.size
            tr = w / max(1, h)
            sr = iw / max(1, ih)
            parts = obj_pos.split()
            px = float(parts[0].replace('%',''))/100.0 if len(parts)>0 else 0.5
            py = float(parts[1].replace('%',''))/100.0 if len(parts)>1 else 0.5
            if sr > tr:
                sw = int(ih * tr)
                sx = int((iw - sw) * px)
                crop = im.crop((sx, 0, sx + sw, ih))
            else:
                sh = int(iw / tr)
                sy = int((ih - sh) * py)
                crop = im.crop((0, sy, iw, sy + sh))
            crop = crop.resize((int(w), int(h)), Image.Resampling.LANCZOS)
            canvas.paste(crop, (int(x), int(y)))
    except Exception as e:
        pass

def draw_page(canvas, draw, page, x, y, w, h, pnum):
    draw.rectangle([x, y, x+w, y+h], fill='#FCFBF8', outline='#E2DDD4')
    m = int(w * 0.08)
    ix, iy, iw, ih = x + m, y + m + 16, w - 2*m, h - 2*m - 30
    if not page or not page['photos']:
        return
    draw.text((ix, y + m), f"{page['template'].upper()} {page.get('layoutDir') or ''}", fill='#8A847C')
    gap = 8
    if page['template'] == 'fullPage':
        p = page['photos'][0]
        paste_cover(canvas, p['path'], ix, iy, iw, ih, p['objectPosition'])
    elif page['template'] == 'twoUp':
        ps = page['photos'][:2]
        if page.get('layoutDir') == 'mattedDiptych':
            cw = (iw - gap) / 2
            ch = min(ih, cw * 4.0 / 3.0)
            sy = iy + (ih - ch) / 2
            for i, p in enumerate(ps):
                paste_cover(canvas, p['path'], ix + i*(cw+gap), sy, cw, ch, p['objectPosition'])
        else:
            for i, p in enumerate(ps):
                if page.get('layoutDir') == 'sideBySide':
                    cw = (iw - gap) / 2
                    paste_cover(canvas, p['path'], ix + i*(cw+gap), iy, cw, ih, p['objectPosition'])
                else:
                    ch = (ih - gap) / 2
                    paste_cover(canvas, p['path'], ix, iy + i*(ch+gap), iw, ch, p['objectPosition'])
    draw.text((x + w - m - 16, y + h - m - 8), str(pnum), fill='#57534E')

sheet_paths = []
for s_start in range(0, len(spreads), 4):
    chunk = spreads[s_start:s_start+4]
    sw, sh, pad, lh = 560, 350, 24, 24
    rows = 1 if len(chunk) <= 2 else 2
    sheet = Image.new('RGB', (2*sw + 3*pad, rows*(sh+lh) + (rows+1)*pad), '#181614')
    draw = ImageDraw.Draw(sheet)
    for i, sp in enumerate(chunk):
        col, row = i % 2, i // 2
        x = pad + col * (sw + pad)
        y = pad + row * (sh + lh + pad)
        p1, p2 = sp['index']*2 + 1, sp['index']*2 + 2
        draw.text((x, y + 4), f"S{i+1} | Spread {sp['index']+1} (Pages {p1}-{p2}) | {sp['chapter']}", fill='#FAF8F4')
        sy = y + lh
        draw_page(sheet, draw, sp['left'], x, sy, sw//2, sh, p1)
        draw_page(sheet, draw, sp['right'], x + sw//2, sy, sw//2, sh, p2)
        draw.line([(x + sw//2, sy), (x + sw//2, sy + sh)], fill='#C9C3B8', width=2)
    out_p = os.path.join(out_dir, f'proof_sheet_{s_start//4 + 1}.jpg')
    sheet.save(out_p, quality=86)
    sheet_paths.append(out_p)
print(json.dumps(sheet_paths))
`;

const rendered = JSON.parse(execFileSync('python3', ['-c', pyRender, manifestPath, OUT_DIR], { encoding: 'utf8' }));
console.log('\nRendered Proof Sheets for Visual Judging:');
rendered.forEach((p) => console.log('  -', p));
