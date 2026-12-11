import * as THREE from 'three';
import { FOIL_FINISHES } from '../sceneConfig';
import { deriveSimpleNormalMap } from './deriveMaps';

const SIZE = 1024;

const DEFAULT_PLAQUES = {
  'pebbled-cream': { x: 492, y: 390, w: 456, h: 350, shadowPx: 8, shadowAlpha: 0.35 },
  'ivory-linen': { x: 320, y: 350, w: 384, h: 310, shadowPx: 6, shadowAlpha: 0.28 },
  'espresso-index': { x: 196, y: 535, w: 310, h: 275, shadowPx: 6, shadowAlpha: 0.32 },
  'cobalt-passepartout': {
    x: 316,
    y: 320,
    w: 392,
    h: 380,
    borderPx: 16,
    borderColor: '#F2EFE6',
    shadowPx: 5,
    shadowAlpha: 0.25,
  },
  'blush-aperture': { x: 530, y: 475, w: 380, h: 180, shadowPx: 14, shadowAlpha: 0.56 },
  'vermilion-portrait': {
    x: 460,
    y: 175,
    w: 405,
    h: 395,
    shadowPx: 12,
    shadowAlpha: 0.48,
    monochrome: true,
  },
  'coastal-blue': { x: 590, y: 135, w: 320, h: 280, shadowPx: 6, shadowAlpha: 0.28 },
};

const DEFAULT_ESPRESSO_CHAPTERS = [
  '(1) Vorbereitung',
  '(2) Details & Ort',
  '(3) Trauung',
  '(4) Porträts',
  '(5) Empfang',
  '(6) Reden',
  '(7) Abendlicht',
  '(8) Feier',
  '(9) Ausklang',
];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function hexToRgb(hex) {
  const clean = String(hex || '#2A1E18').replace('#', '');
  const full = clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function darkenHex(hex, factor = 0.72) {
  const { r, g, b } = hexToRgb(hex);
  return `rgb(${Math.round(r * factor)}, ${Math.round(g * factor)}, ${Math.round(b * factor)})`;
}

function getImagePixels(image) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, SIZE, SIZE);
  return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

function renderCoverPhotoPixels(image, rect, overrides = {}) {
  const borderPx = overrides.passepartoutColor ? rect.borderPx || 16 : rect.borderPx || 0;
  const borderColor = overrides.passepartoutColor || rect.borderColor || '#F2EFE6';
  const monochrome = Boolean(overrides.photoMonochrome ?? rect.monochrome);
  const shadowPx = rect.shadowPx ?? 8;
  const shadowAlpha = rect.shadowAlpha ?? 0.35;

  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, SIZE, SIZE);

  if (borderPx > 0) {
    ctx.fillStyle = borderColor;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }

  const ix = rect.x + borderPx;
  const iy = rect.y + borderPx;
  const iwBox = rect.w - borderPx * 2;
  const ihBox = rect.h - borderPx * 2;

  const iw = image.naturalWidth || image.width;
  const ih = image.naturalHeight || image.height;
  const targetRatio = iwBox / ihBox;
  const srcRatio = iw / Math.max(1, ih);

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (srcRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) / 2;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iwBox, ihBox);
  ctx.clip();
  ctx.drawImage(image, sx, sy, sw, sh, ix, iy, iwBox, ihBox);

  if (monochrome) {
    const imgData = ctx.getImageData(ix, iy, iwBox, ihBox);
    const d = imgData.data;
    for (let k = 0; k < d.length; k += 4) {
      const gray = Math.round(
        clamp((0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2] - 128) * 1.12 + 128, 0, 255)
      );
      d[k] = gray;
      d[k + 1] = gray;
      d[k + 2] = gray;
    }
    ctx.putImageData(imgData, ix, iy);
  }

  const topGrad = ctx.createLinearGradient(0, rect.y, 0, rect.y + shadowPx);
  topGrad.addColorStop(0, `rgba(18, 12, 8, ${shadowAlpha})`);
  topGrad.addColorStop(1, 'rgba(18, 12, 8, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(rect.x, rect.y, rect.w, shadowPx);

  const leftGrad = ctx.createLinearGradient(rect.x, 0, rect.x + shadowPx, 0);
  leftGrad.addColorStop(0, `rgba(18, 12, 8, ${shadowAlpha * 0.8})`);
  leftGrad.addColorStop(1, 'rgba(18, 12, 8, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(rect.x, rect.y, shadowPx, rect.h);
  ctx.restore();

  return {
    bytes: ctx.getImageData(0, 0, SIZE, SIZE).data,
    borderPx,
  };
}

function makeReusableCanvasTexture(colorSpace = THREE.NoColorSpace) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.anisotropy = 8;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return { canvas, ctx, tex };
}

function computeScharrNormals(heightField, strength) {
  const out = new Float32Array(SIZE * SIZE * 3);
  const sample = (x, y) => {
    const cx = clamp(x, 0, SIZE - 1);
    const cy = clamp(y, 0, SIZE - 1);
    return heightField[cy * SIZE + cx];
  };

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (3 * tr + 10 * r + 3 * br - (3 * tl + 10 * l + 3 * bl)) / 32;
      const dy = (3 * tl + 10 * t + 3 * tr - (3 * bl + 10 * b + 3 * br)) / 32;

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const o = (y * SIZE + x) * 3;
      out[o] = nx / len;
      out[o + 1] = ny / len;
      out[o + 2] = nz / len;
    }
  }
  return out;
}

function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fitTitleLayout(ctx, rawTitle, maxWidth, fontFamily, startSize, minSize, weight = 400, uppercase = true) {
  const raw = String(rawTitle || '').trim();
  const text = uppercase ? raw.toUpperCase() : raw;
  if (!text) return { lines: [], fontSize: startSize, lineHeight: Math.round(startSize * 1.2) };

  for (let fontSize = startSize; fontSize >= minSize; fontSize -= 4) {
    ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
    const lines = wrapLines(ctx, text, maxWidth);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width), 0);
    if (lines.length <= 3 && widest <= maxWidth) {
      return { lines, fontSize, lineHeight: Math.round(fontSize * 1.18) };
    }
  }

  ctx.font = `${weight} ${minSize}px ${fontFamily}`;
  return {
    lines: wrapLines(ctx, text, maxWidth).slice(0, 3),
    fontSize: minSize,
    lineHeight: Math.round(minSize * 1.18),
  };
}

function drawAspectScaled(ctx, anchorX, anchorY, aspect, drawFn) {
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.scale(1 / aspect, 1);
  ctx.translate(-anchorX, -anchorY);
  drawFn();
  ctx.restore();
}

/**
 * Pre-caches blank cover pixels & normals once, then procedurally stamps any
 * user title/subtitle/foil finish (and optional tipped-in photo) in ~15-40ms.
 */
export function createDynamicCoverCompositor({
  blankAlbedoImage,
  blankAiDepthImage,
  blankAiNormalImage,
  normalizeContrast = false,
}) {
  const total = SIZE * SIZE;

  const blankAlbedoBytes = getImagePixels(blankAlbedoImage);
  const blankAiDepthBytes = getImagePixels(blankAiDepthImage);
  const blankAiNormalBytes = getImagePixels(blankAiNormalImage);

  const blankAiDepth = new Float32Array(total);
  const derivedBlankHeight = new Float32Array(total);
  const blankAiNormals = new Float32Array(total * 3);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    blankAiDepth[i] =
      (0.2126 * blankAiDepthBytes[p] +
        0.7152 * blankAiDepthBytes[p + 1] +
        0.0722 * blankAiDepthBytes[p + 2]) /
      255;

    derivedBlankHeight[i] =
      (0.2126 * blankAlbedoBytes[p] +
        0.7152 * blankAlbedoBytes[p + 1] +
        0.0722 * blankAlbedoBytes[p + 2]) /
      255;

    const nx = (blankAiNormalBytes[p] / 255) * 2 - 1;
    const ny = (blankAiNormalBytes[p + 1] / 255) * 2 - 1;
    const nz = (blankAiNormalBytes[p + 2] / 255) * 2 - 1;
    const len = Math.hypot(nx, ny, nz) || 1;
    const nIdx = i * 3;
    blankAiNormals[nIdx] = nx / len;
    blankAiNormals[nIdx + 1] = ny / len;
    blankAiNormals[nIdx + 2] = nz / len;
  }

  if (normalizeContrast) {
    derivedBlankHeight.set(blankAiDepth);
  }

  const derivedBlankNormals = computeScharrNormals(derivedBlankHeight, normalizeContrast ? 3.2 : 2.6);

  const crispCanvas = document.createElement('canvas');
  crispCanvas.width = SIZE;
  crispCanvas.height = SIZE;
  const crispCtx = crispCanvas.getContext('2d', { willReadFrequently: true });

  const shoulderCanvas = document.createElement('canvas');
  shoulderCanvas.width = SIZE;
  shoulderCanvas.height = SIZE;
  const shoulderCtx = shoulderCanvas.getContext('2d', { willReadFrequently: true });

  const albedoTarget = makeReusableCanvasTexture(THREE.SRGBColorSpace);
  const aiDepthTarget = makeReusableCanvasTexture(THREE.NoColorSpace);
  const aiNormalTarget = makeReusableCanvasTexture(THREE.NoColorSpace);
  const derivedBumpTarget = makeReusableCanvasTexture(THREE.NoColorSpace);
  const derivedNormalTarget = makeReusableCanvasTexture(THREE.NoColorSpace);
  const metalnessTarget = makeReusableCanvasTexture(THREE.NoColorSpace);
  const roughnessTarget = makeReusableCanvasTexture(THREE.NoColorSpace);

  const albedoImgData = albedoTarget.ctx.createImageData(SIZE, SIZE);
  const aiDepthImgData = aiDepthTarget.ctx.createImageData(SIZE, SIZE);
  const aiNormalImgData = aiNormalTarget.ctx.createImageData(SIZE, SIZE);
  const derivedBumpImgData = derivedBumpTarget.ctx.createImageData(SIZE, SIZE);
  const derivedNormalImgData = derivedNormalTarget.ctx.createImageData(SIZE, SIZE);
  const metalImgData = metalnessTarget.ctx.createImageData(SIZE, SIZE);
  const roughImgData = roughnessTarget.ctx.createImageData(SIZE, SIZE);

  const debossHeight = new Float32Array(total);
  let cachedPhotoKey = '';
  let cachedPhotoResult = null;

  function renderTextMasks(title, subtitle, layout, aspect, chapters) {
    crispCtx.fillStyle = '#000000';
    crispCtx.fillRect(0, 0, SIZE, SIZE);

    const rawTitle = String(title || '').trim();
    const rawSub = String(subtitle || '').trim();
    const sansFont = '"Helvetica Neue", Inter, Arial, sans-serif';
    const serifFont = 'Georgia, "Times New Roman", serif';

    crispCtx.fillStyle = '#ffffff';
    crispCtx.textBaseline = 'alphabetic';

    if (layout === 'pebbled-cream') {
      const { lines, fontSize, lineHeight } = fitTitleLayout(
        crispCtx,
        rawTitle,
        440,
        sansFont,
        44,
        30,
        700
      );
      drawAspectScaled(crispCtx, 128, 162, aspect, () => {
        crispCtx.textAlign = 'left';
        crispCtx.font = `700 ${fontSize}px ${sansFont}`;
        lines.forEach((line, idx) => crispCtx.fillText(line, 128, 162 + idx * lineHeight));
      });
      if (rawSub) {
        drawAspectScaled(crispCtx, 128, 875, aspect, () => {
          crispCtx.textAlign = 'left';
          crispCtx.font = `700 32px ${sansFont}`;
          crispCtx.fillText(rawSub.toUpperCase(), 128, 875, 440 * aspect);
        });
      }
    } else if (layout === 'ivory-linen') {
      const { lines, fontSize, lineHeight } = fitTitleLayout(
        crispCtx,
        rawTitle,
        390 * aspect,
        serifFont,
        40,
        26,
        400
      );
      drawAspectScaled(crispCtx, 512, 322, aspect, () => {
        crispCtx.textAlign = 'center';
        crispCtx.font = `400 ${fontSize}px ${serifFont}`;
        const startY = 325 - (lines.length - 1) * lineHeight;
        lines.forEach((line, idx) => crispCtx.fillText(line, 512, startY + idx * lineHeight));
      });
      if (rawSub) {
        const parts = rawSub.split('|').map((p) => p.trim());
        const leftTxt = parts.length > 1 ? parts[0] : 'Folio Atelier';
        const rightTxt = parts.length > 1 ? parts[1] : parts[0];
        drawAspectScaled(crispCtx, 320, 698, aspect, () => {
          crispCtx.textAlign = 'left';
          crispCtx.font = `italic 400 22px ${serifFont}`;
          crispCtx.fillText(leftTxt, 320, 698);
        });
        drawAspectScaled(crispCtx, 704, 698, aspect, () => {
          crispCtx.textAlign = 'right';
          crispCtx.font = `400 22px ${serifFont}`;
          crispCtx.fillText(rightTxt, 704, 698);
        });
      }
    } else if (layout === 'espresso-index') {
      drawAspectScaled(crispCtx, 145, 135, aspect, () => {
        crispCtx.textAlign = 'left';
        crispCtx.font = `500 28px ${sansFont}`;
        crispCtx.fillText(rawTitle, 145, 135, 360 * aspect);
      });
      const chapterList =
        Array.isArray(chapters) && chapters.length > 0
          ? chapters.slice(0, 9).map((c, idx) => `(${idx + 1}) ${c.label || c}`)
          : DEFAULT_ESPRESSO_CHAPTERS;
      drawAspectScaled(crispCtx, 645, 135, aspect, () => {
        crispCtx.textAlign = 'left';
        crispCtx.font = `400 21px ${sansFont}`;
        chapterList.forEach((ch, idx) => {
          crispCtx.fillText(String(ch).slice(0, 22), 645, 135 + idx * 34);
        });
      });
      if (rawSub) {
        drawAspectScaled(crispCtx, 196, 848, aspect, () => {
          crispCtx.textAlign = 'left';
          crispCtx.font = `400 20px ${serifFont}`;
          crispCtx.fillText(rawSub, 196, 848, 340 * aspect);
        });
      }
    } else if (layout === 'cobalt-passepartout') {
      const { lines, fontSize, lineHeight } = fitTitleLayout(
        crispCtx,
        rawTitle,
        360 * aspect,
        sansFont,
        24,
        18,
        600
      );
      drawAspectScaled(crispCtx, 512, 120, aspect, () => {
        crispCtx.textAlign = 'center';
        crispCtx.font = `600 ${fontSize}px ${sansFont}`;
        lines.forEach((line, idx) => crispCtx.fillText(line, 512, 118 + idx * lineHeight));
      });
      if (rawSub) {
        drawAspectScaled(crispCtx, 512, 885, aspect, () => {
          crispCtx.textAlign = 'center';
          crispCtx.font = `600 22px ${sansFont}`;
          crispCtx.fillText(rawSub.toUpperCase(), 512, 885);
        });
      }
    } else if (layout === 'blush-aperture') {
      drawAspectScaled(crispCtx, 135, 895, aspect, () => {
        crispCtx.textAlign = 'left';
        crispCtx.font = `500 21px ${sansFont}`;
        crispCtx.fillText(rawTitle.toLowerCase(), 135, 895, 340 * aspect);
      });
      if (rawSub) {
        const parts = rawSub.split('|').map((p) => p.trim()).filter(Boolean);
        drawAspectScaled(crispCtx, 910, 865, aspect, () => {
          crispCtx.textAlign = 'right';
          crispCtx.font = `500 21px ${sansFont}`;
          if (parts.length > 1) {
            crispCtx.fillText(parts[0], 910, 845);
            crispCtx.fillText(parts[1], 910, 895);
          } else {
            crispCtx.fillText(rawSub, 910, 895);
          }
        });
      }
    } else if (layout === 'vermilion-portrait') {
      const words = rawTitle.split(/\s+/).filter(Boolean);
      const topWord = words[0] || 'unsere';
      const leftPhrase = words.slice(1, 3).join(' ') || 'ruhigen';
      const bottomPhrase = words.slice(3).join(' ') || 'momente';

      drawAspectScaled(crispCtx, 460, 132, aspect, () => {
        crispCtx.textAlign = 'left';
        crispCtx.font = `400 24px ${serifFont}`;
        crispCtx.fillText(topWord, 460, 132);
      });
      drawAspectScaled(crispCtx, 155, 290, aspect, () => {
        crispCtx.textAlign = 'left';
        crispCtx.font = `400 24px ${serifFont}`;
        crispCtx.fillText(leftPhrase, 155, 290);
      });
      drawAspectScaled(crispCtx, 460, 635, aspect, () => {
        crispCtx.textAlign = 'left';
        crispCtx.font = `400 24px ${serifFont}`;
        crispCtx.fillText(bottomPhrase, 460, 635);
      });
      if (rawSub) {
        drawAspectScaled(crispCtx, 895, 915, aspect, () => {
          crispCtx.textAlign = 'right';
          crispCtx.font = `400 24px ${serifFont}`;
          crispCtx.fillText(rawSub, 895, 915);
        });
      }
    } else if (layout === 'coastal-blue') {
      if (rawSub) {
        drawAspectScaled(crispCtx, 140, 145, aspect, () => {
          crispCtx.textAlign = 'left';
          crispCtx.font = `500 24px ${sansFont}`;
          crispCtx.fillText(rawSub, 140, 145, 380 * aspect);
        });
      }
      const { lines, fontSize, lineHeight } = fitTitleLayout(
        crispCtx,
        rawTitle,
        740 * aspect,
        serifFont,
        76,
        46,
        400,
        false
      );
      drawAspectScaled(crispCtx, 524, 895, aspect, () => {
        crispCtx.textAlign = 'center';
        crispCtx.font = `italic 400 ${fontSize}px ${serifFont}`;
        const startY = 895 - (lines.length - 1) * lineHeight;
        lines.forEach((line, idx) => crispCtx.fillText(line, 524, startY + idx * lineHeight));
      });
    } else {
      // 'vermilion' default 1:1 centered editorial serif
      const centerX = 528;
      const { lines, fontSize, lineHeight } = fitTitleLayout(
        crispCtx,
        rawTitle,
        710,
        serifFont,
        72,
        38,
        400
      );
      const subHeight = rawSub ? 52 : 0;
      const totalBlockH = lines.length * lineHeight + subHeight;
      const blockTop = Math.round(295 - totalBlockH / 2 + fontSize * 0.72);

      crispCtx.save();
      crispCtx.textAlign = 'center';
      crispCtx.font = `400 ${fontSize}px ${serifFont}`;
      lines.forEach((line, idx) => crispCtx.fillText(line, centerX, blockTop + idx * lineHeight));
      if (rawSub) {
        crispCtx.font = `400 38px ${serifFont}`;
        crispCtx.fillText(rawSub.toUpperCase(), centerX, blockTop + lines.length * lineHeight + 16);
      }
      crispCtx.fillRect(centerX - 82, 913, 164, 5);
      crispCtx.restore();
    }

    shoulderCtx.fillStyle = '#000000';
    shoulderCtx.fillRect(0, 0, SIZE, SIZE);
    shoulderCtx.save();
    shoulderCtx.filter = layout === 'vermilion' ? 'blur(2.5px)' : 'blur(1.7px)';
    shoulderCtx.drawImage(crispCanvas, 0, 0);
    shoulderCtx.restore();

    return {
      crispBytes: crispCtx.getImageData(0, 0, SIZE, SIZE).data,
      shoulderBytes: shoulderCtx.getImageData(0, 0, SIZE, SIZE).data,
    };
  }

  function writeNormalPixel(outData, pixelOffset, nx, ny, nz) {
    outData[pixelOffset] = Math.round(clamp((nx * 0.5 + 0.5) * 255, 0, 255));
    outData[pixelOffset + 1] = Math.round(clamp((ny * 0.5 + 0.5) * 255, 0, 255));
    outData[pixelOffset + 2] = Math.round(clamp((nz * 0.5 + 0.5) * 255, 0, 255));
    outData[pixelOffset + 3] = 255;
  }

  function stamp({
    title = 'UNSERE GESCHICHTE',
    subtitle = '2026',
    foilFinish = 'gold',
    inkColor = '#2A1E18',
    clothRoughness = 0.88,
    layout = 'vermilion',
    aspect = 1.0,
    insetPhotoImage = null,
    showInsetPhoto = false,
    photoMonochrome = false,
    passepartoutColor = null,
    plaqueRect = null,
    chapters = null,
  } = {}) {
    const t0 = performance.now();
    const { crispBytes, shoulderBytes } = renderTextMasks(title, subtitle, layout, aspect, chapters);

    const activeRect = plaqueRect || DEFAULT_PLAQUES[layout] || null;
    const usePhoto = Boolean(activeRect && showInsetPhoto && insetPhotoImage);
    if (usePhoto) {
      const nextKey = `${layout}|${insetPhotoImage.src}|${Boolean(photoMonochrome)}|${passepartoutColor || ''}`;
      if (nextKey !== cachedPhotoKey) {
        cachedPhotoKey = nextKey;
        cachedPhotoResult = renderCoverPhotoPixels(insetPhotoImage, activeRect, {
          photoMonochrome,
          passepartoutColor,
        });
      }
    }

    for (let i = 0; i < total; i++) {
      const c = crispBytes[i * 4] / 255;
      const s = shoulderBytes[i * 4] / 255;
      const depth = clamp(s * 0.72 + c * 0.45, 0, 1);
      debossHeight[i] = -depth;
    }
    const stampNormals = computeScharrNormals(debossHeight, foilFinish === 'ink' ? 1.8 : 3.2);

    const isBlind = foilFinish === 'blind';
    const isInk = foilFinish === 'ink';
    const isSilver = foilFinish === 'silver';
    const isMetallic = !isBlind && !isInk;
    const foilRough = isBlind ? 0.62 : isInk ? 0.44 : 0.18;
    const inkRgb = hexToRgb(inkColor);

    const aOut = albedoImgData.data;
    const dAiOut = aiDepthImgData.data;
    const nAiOut = aiNormalImgData.data;
    const dDerOut = derivedBumpImgData.data;
    const nDerOut = derivedNormalImgData.data;
    const mOut = metalImgData.data;
    const rOut = roughImgData.data;

    const borderPx = cachedPhotoResult ? cachedPhotoResult.borderPx : 0;
    const photoBytes = cachedPhotoResult ? cachedPhotoResult.bytes : null;

    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const nIdx = i * 3;
      const xPos = i % SIZE;
      const yPos = Math.floor(i / SIZE);
      const yNorm = yPos / SIZE;

      const inPhoto =
        usePhoto &&
        photoBytes &&
        xPos >= activeRect.x &&
        xPos < activeRect.x + activeRect.w &&
        yPos >= activeRect.y &&
        yPos < activeRect.y + activeRect.h;

      if (inPhoto) {
        aOut[p] = photoBytes[p];
        aOut[p + 1] = photoBytes[p + 1];
        aOut[p + 2] = photoBytes[p + 2];
        aOut[p + 3] = 255;

        const aiD = Math.round(clamp(blankAiDepth[i], 0, 1) * 255);
        dAiOut[p] = aiD;
        dAiOut[p + 1] = aiD;
        dAiOut[p + 2] = aiD;
        dAiOut[p + 3] = 255;

        const derD = Math.round(clamp(derivedBlankHeight[i], 0, 1) * 255);
        dDerOut[p] = derD;
        dDerOut[p + 1] = derD;
        dDerOut[p + 2] = derD;
        dDerOut[p + 3] = 255;

        const inPassepartout =
          borderPx > 0 &&
          (xPos < activeRect.x + borderPx ||
            xPos >= activeRect.x + activeRect.w - borderPx ||
            yPos < activeRect.y + borderPx ||
            yPos >= activeRect.y + activeRect.h - borderPx);

        const damp = inPassepartout ? 0.16 : 0.08;
        const ax = blankAiNormals[nIdx] * damp;
        const ay = blankAiNormals[nIdx + 1] * damp;
        const aLen = Math.hypot(ax, ay, 1.0) || 1;
        writeNormalPixel(nAiOut, p, ax / aLen, ay / aLen, 1.0 / aLen);

        const dx = derivedBlankNormals[nIdx] * damp;
        const dy = derivedBlankNormals[nIdx + 1] * damp;
        const dLen = Math.hypot(dx, dy, 1.0) || 1;
        writeNormalPixel(nDerOut, p, dx / dLen, dy / dLen, 1.0 / dLen);

        mOut[p] = 0;
        mOut[p + 1] = 0;
        mOut[p + 2] = 0;
        mOut[p + 3] = 255;

        const rByte = Math.round((inPassepartout ? 0.68 : 0.36) * 255);
        rOut[p] = rByte;
        rOut[p + 1] = rByte;
        rOut[p + 2] = rByte;
        rOut[p + 3] = 255;
        continue;
      }

      const c = crispBytes[p] / 255;
      const s = shoulderBytes[p] / 255;
      const depth = -debossHeight[i];

      const baseR = blankAlbedoBytes[p];
      const baseG = blankAlbedoBytes[p + 1];
      const baseB = blankAlbedoBytes[p + 2];

      const rimShade = 1 - s * (isInk ? 0.12 : 0.28);
      let outR = baseR * rimShade;
      let outG = baseG * rimShade;
      let outB = baseB * rimShade;

      if (c > 0.004) {
        if (isBlind) {
          const blindFactor = 1 - c * 0.36;
          outR *= blindFactor;
          outG *= blindFactor * 0.94;
          outB *= blindFactor * 0.92;
        } else if (isInk) {
          const micro = 0.94 + (derivedBlankHeight[i] - 0.5) * 0.12;
          outR = outR * (1 - c) + inkRgb.r * micro * c;
          outG = outG * (1 - c) + inkRgb.g * micro * c;
          outB = outB * (1 - c) + inkRgb.b * micro * c;
        } else {
          const micro = 0.94 + (derivedBlankHeight[i] - 0.45) * 0.14;
          const foilR = (isSilver ? 236 - yNorm * 28 : 244 - yNorm * 24) * micro;
          const foilG = (isSilver ? 240 - yNorm * 26 : 212 - yNorm * 28) * micro;
          const foilB = (isSilver ? 245 - yNorm * 22 : 126 - yNorm * 24) * micro;
          outR = outR * (1 - c) + foilR * c;
          outG = outG * (1 - c) + foilG * c;
          outB = outB * (1 - c) + foilB * c;
        }
      }

      aOut[p] = Math.round(clamp(outR, 0, 255));
      aOut[p + 1] = Math.round(clamp(outG, 0, 255));
      aOut[p + 2] = Math.round(clamp(outB, 0, 255));
      aOut[p + 3] = 255;

      const carve = depth * (isBlind ? 0.36 : isInk ? 0.14 : 0.28);
      const aiD = Math.round(clamp(blankAiDepth[i] - carve, 0, 1) * 255);
      dAiOut[p] = aiD;
      dAiOut[p + 1] = aiD;
      dAiOut[p + 2] = aiD;
      dAiOut[p + 3] = 255;

      const derD = Math.round(clamp(derivedBlankHeight[i] - carve * 0.85, 0, 1) * 255);
      dDerOut[p] = derD;
      dDerOut[p + 1] = derD;
      dDerOut[p + 2] = derD;
      dDerOut[p + 3] = 255;

      if (s > 0.004 || c > 0.004) {
        const damp = 1 - c * (isInk ? 0.5 : 0.78);
        const sx = stampNormals[nIdx];
        const sy = stampNormals[nIdx + 1];
        const sz = stampNormals[nIdx + 2];

        const ax = blankAiNormals[nIdx] * damp + sx;
        const ay = blankAiNormals[nIdx + 1] * damp + sy;
        const az = blankAiNormals[nIdx + 2] * sz;
        const aLen = Math.hypot(ax, ay, az) || 1;
        writeNormalPixel(nAiOut, p, ax / aLen, ay / aLen, az / aLen);

        const dx = derivedBlankNormals[nIdx] * damp + sx;
        const dy = derivedBlankNormals[nIdx + 1] * damp + sy;
        const dz = derivedBlankNormals[nIdx + 2] * sz;
        const dLen = Math.hypot(dx, dy, dz) || 1;
        writeNormalPixel(nDerOut, p, dx / dLen, dy / dLen, dz / dLen);
      } else {
        nAiOut[p] = blankAiNormalBytes[p];
        nAiOut[p + 1] = blankAiNormalBytes[p + 1];
        nAiOut[p + 2] = blankAiNormalBytes[p + 2];
        nAiOut[p + 3] = 255;

        writeNormalPixel(
          nDerOut,
          p,
          derivedBlankNormals[nIdx],
          derivedBlankNormals[nIdx + 1],
          derivedBlankNormals[nIdx + 2]
        );
      }

      const metalByte = isMetallic ? Math.round(c * 255) : 0;
      mOut[p] = metalByte;
      mOut[p + 1] = metalByte;
      mOut[p + 2] = metalByte;
      mOut[p + 3] = 255;

      const weaveMod = (derivedBlankHeight[i] - 0.45) * 0.14;
      const clothR = clamp(clothRoughness + weaveMod, 0.35, 1.0);
      const roughVal = clothR * (1 - c) + foilRough * c;
      const rByte = Math.round(clamp(roughVal * 255, 0, 255));
      rOut[p] = rByte;
      rOut[p + 1] = rByte;
      rOut[p + 2] = rByte;
      rOut[p + 3] = 255;
    }

    albedoTarget.ctx.putImageData(albedoImgData, 0, 0);
    aiDepthTarget.ctx.putImageData(aiDepthImgData, 0, 0);
    aiNormalTarget.ctx.putImageData(aiNormalImgData, 0, 0);
    derivedBumpTarget.ctx.putImageData(derivedBumpImgData, 0, 0);
    derivedNormalTarget.ctx.putImageData(derivedNormalImgData, 0, 0);
    metalnessTarget.ctx.putImageData(metalImgData, 0, 0);
    roughnessTarget.ctx.putImageData(roughImgData, 0, 0);

    albedoTarget.tex.needsUpdate = true;
    aiDepthTarget.tex.needsUpdate = true;
    aiNormalTarget.tex.needsUpdate = true;
    derivedBumpTarget.tex.needsUpdate = true;
    derivedNormalTarget.tex.needsUpdate = true;
    metalnessTarget.tex.needsUpdate = true;
    roughnessTarget.tex.needsUpdate = true;

    const elapsedMs = Math.round(performance.now() - t0);

    return {
      albedoMap: albedoTarget.tex,
      aiDepthMap: aiDepthTarget.tex,
      aiNormalMap: aiNormalTarget.tex,
      derivedBumpMap: derivedBumpTarget.tex,
      derivedNormalMap: derivedNormalTarget.tex,
      metalnessMap: metalnessTarget.tex,
      roughnessMap: roughnessTarget.tex,
      elapsedMs,
    };
  }

  function dispose() {
    albedoTarget.tex.dispose();
    aiDepthTarget.tex.dispose();
    aiNormalTarget.tex.dispose();
    derivedBumpTarget.tex.dispose();
    derivedNormalTarget.tex.dispose();
    metalnessTarget.tex.dispose();
    roughnessTarget.tex.dispose();
  }

  return {
    albedoMap: albedoTarget.tex,
    aiDepthMap: aiDepthTarget.tex,
    aiNormalMap: aiNormalTarget.tex,
    derivedBumpMap: derivedBumpTarget.tex,
    derivedNormalMap: derivedNormalTarget.tex,
    metalnessMap: metalnessTarget.tex,
    roughnessMap: roughnessTarget.tex,
    stamp,
    dispose,
  };
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load texture ${url}`));
    img.src = url;
  });
}

const pbrPackCache = new Map();

/**
 * Lazy-loads and caches a binding's blank PBR texture pack + reusable compositor on demand.
 */
export function loadBindingPbrPack(binding) {
  if (!binding?.pbrLayout) return Promise.reject(new Error('Invalid binding config'));
  const key = binding.pbrLayout;
  if (pbrPackCache.has(key)) return pbrPackCache.get(key);

  const promise = Promise.all([
    loadImage(binding.albedoUrl),
    loadImage(binding.depthUrl),
    loadImage(binding.normalUrl),
  ]).then(([blankAlbedoImage, blankAiDepthImage, blankAiNormalImage]) => {
    const compositor = createDynamicCoverCompositor({
      blankAlbedoImage,
      blankAiDepthImage,
      blankAiNormalImage,
      normalizeContrast: Boolean(binding.normalizeContrast),
    });
    return {
      layout: key,
      blankAlbedoImage,
      blankAiDepthImage,
      blankAiNormalImage,
      compositor,
    };
  });

  pbrPackCache.set(key, promise);
  return promise;
}

let pageEdgesPromise = null;

/**
 * Lazy-loads page-edges-albedo.png once and derives its tangent-space normalMap.
 */
export function loadPageEdgesPbr() {
  if (pageEdgesPromise) return pageEdgesPromise;
  pageEdgesPromise = loadImage('/textures/books/page-edges-albedo.png').then((img) => {
    const map = new THREE.Texture(img);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;
    map.needsUpdate = true;

    const normalMap = deriveSimpleNormalMap(img, 1.8, 512);
    return { map, normalMap };
  });
  return pageEdgesPromise;
}

/**
 * Lightweight rounded cloth spine texture tinted by binding.spineColor & stamped with title.
 */
export function createSpineTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  const spineMap = new THREE.CanvasTexture(canvas);
  spineMap.colorSpace = THREE.SRGBColorSpace;
  spineMap.anisotropy = 8;

  function render({ binding, foilId = 'gold', storyTitle = 'UNSERE GESCHICHTE', subtitle = '2026' }) {
    const foil = FOIL_FINISHES.find((f) => f.id === foilId) || FOIL_FINISHES[0];
    const baseHex = binding?.sideColor || binding?.coverBg || '#c8573b';
    const spineHex = binding?.spineColor || binding?.spine || darkenHex(baseHex, 0.85);

    let inkColor = binding?.inkColor || '#2A1E18';
    if (foil.isBlind) inkColor = darkenHex(spineHex, 0.68);
    else if (foil.id === 'gold' || foil.id === 'silver') inkColor = foil.color;

    ctx.fillStyle = spineHex;
    ctx.fillRect(0, 0, 256, 1024);

    const sGrad = ctx.createLinearGradient(0, 0, 256, 0);
    sGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
    sGrad.addColorStop(0.35, 'rgba(255,255,255,0.06)');
    sGrad.addColorStop(1, 'rgba(0,0,0,0.24)');
    ctx.fillStyle = sGrad;
    ctx.fillRect(0, 0, 256, 1024);

    const titleUpper = String(storyTitle || 'UNSERE GESCHICHTE').trim().toUpperCase();
    ctx.save();
    ctx.translate(128, 512);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = inkColor;
    ctx.font = '400 40px Georgia, "Times New Roman", serif';
    ctx.fillText(`${titleUpper.slice(0, 24)}   ${subtitle}`, 0, 14);
    ctx.restore();

    spineMap.needsUpdate = true;
  }

  function dispose() {
    spineMap.dispose();
  }

  return { spineMap, render, dispose };
}
