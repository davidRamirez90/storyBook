import * as THREE from 'three';

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates high-resolution (2048x2048) warm European honey-oak tabletop albedo,
 * roughness, and dedicated bump maps with organic multi-frequency grain and plank seams.
 */
export function createOakTableTextures() {
  const width = 2048;
  const height = 2048;
  const rand = seededRandom(4207);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const ctx = albedoCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#AE8960';
  ctx.fillRect(0, 0, width, height);

  rCtx.fillStyle = '#B8B8B8';
  rCtx.fillRect(0, 0, width, height);

  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, width, height);

  const plankCount = 8;
  const plankH = height / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const toneShift = (rand() - 0.5) * 26;
    const warmShift = (rand() - 0.5) * 8;
    const r = Math.round(174 + toneShift + warmShift);
    const g = Math.round(139 + toneShift * 0.84 + warmShift * 0.4);
    const b = Math.round(99 + toneShift * 0.62);

    const plankGrad = ctx.createLinearGradient(0, y0, width, y0 + plankH);
    plankGrad.addColorStop(0, `rgb(${r - 6},${g - 5},${b - 4})`);
    plankGrad.addColorStop(0.38, `rgb(${r + 5},${g + 4},${b + 2})`);
    plankGrad.addColorStop(0.72, `rgb(${r + 1},${g + 1},${b})`);
    plankGrad.addColorStop(1, `rgb(${r - 7},${g - 6},${b - 4})`);
    ctx.fillStyle = plankGrad;
    ctx.fillRect(0, y0, width, plankH);

    // Soft organic oak grain bands (multi-frequency curves, no uniform sine striping)
    for (let i = 0; i < 130; i++) {
      const gy = y0 + 6 + rand() * (plankH - 12);
      const alpha = 0.035 + rand() * 0.09;
      const dark = rand() > 0.36;
      ctx.strokeStyle = dark
        ? `rgba(88, 56, 28, ${alpha.toFixed(3)})`
        : `rgba(242, 218, 184, ${(alpha * 0.52).toFixed(3)})`;
      ctx.lineWidth = 1.0 + rand() * 3.4;
      const amp1 = 2.5 + rand() * 9.0;
      const freq1 = 0.0012 + rand() * 0.0028;
      const phase1 = rand() * Math.PI * 2;
      const amp2 = 0.8 + rand() * 3.2;
      const freq2 = 0.0045 + rand() * 0.007;
      const phase2 = rand() * Math.PI * 2;
      const drift = (rand() - 0.5) * 14;
      const xStart = rand() > 0.25 ? 0 : rand() * width * 0.3;
      const xEnd = rand() > 0.25 ? width : width * (0.65 + rand() * 0.35);

      ctx.beginPath();
      ctx.moveTo(xStart, gy);
      for (let x = xStart + 40; x <= xEnd; x += 40) {
        const dy =
          Math.sin(x * freq1 + phase1) * amp1 +
          Math.sin(x * freq2 + phase2) * amp2 +
          ((x - xStart) / width) * drift;
        ctx.lineTo(x, gy + dy);
      }
      ctx.stroke();

      rCtx.strokeStyle = dark ? 'rgba(155,155,155,0.16)' : 'rgba(202,202,202,0.12)';
      rCtx.lineWidth = ctx.lineWidth;
      rCtx.beginPath();
      rCtx.moveTo(xStart, gy);
      for (let x = xStart + 80; x <= xEnd; x += 80) {
        const dy =
          Math.sin(x * freq1 + phase1) * amp1 +
          Math.sin(x * freq2 + phase2) * amp2 +
          ((x - xStart) / width) * drift;
        rCtx.lineTo(x, gy + dy);
      }
      rCtx.stroke();

      bCtx.strokeStyle = dark ? 'rgba(112,112,112,0.14)' : 'rgba(150,150,150,0.12)';
      bCtx.lineWidth = Math.max(1, ctx.lineWidth * 0.7);
      bCtx.beginPath();
      bCtx.moveTo(xStart, gy);
      for (let x = xStart + 80; x <= xEnd; x += 80) {
        const dy =
          Math.sin(x * freq1 + phase1) * amp1 +
          Math.sin(x * freq2 + phase2) * amp2 +
          ((x - xStart) / width) * drift;
        bCtx.lineTo(x, gy + dy);
      }
      bCtx.stroke();
    }

    // Soft cathedral grain swirls & medullary rays
    const cathedralCount = 1 + (rand() > 0.4 ? 1 : 0);
    for (let c = 0; c < cathedralCount; c++) {
      const kx = 180 + rand() * (width - 360);
      const ky = y0 + plankH * (0.28 + rand() * 0.44);
      const tilt = (rand() - 0.5) * 0.05;
      for (let ring = 1; ring <= 8; ring++) {
        ctx.strokeStyle = `rgba(92, 58, 30, ${(0.075 - ring * 0.0075).toFixed(3)})`;
        ctx.lineWidth = 1.4 + rand() * 0.9;
        ctx.beginPath();
        ctx.ellipse(kx, ky, ring * 34, ring * 6.2, tilt, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Subtle vertical plank butt-joint (staggered per plank)
    if (p % 2 === 1 || rand() > 0.4) {
      const jx = Math.round(width * (0.22 + rand() * 0.56));
      ctx.fillStyle = 'rgba(56, 35, 18, 0.28)';
      ctx.fillRect(jx, y0, 2, plankH);
      ctx.fillStyle = 'rgba(246, 224, 194, 0.14)';
      ctx.fillRect(jx + 2, y0, 1.5, plankH);
      bCtx.fillStyle = 'rgba(42, 42, 42, 0.8)';
      bCtx.fillRect(jx, y0, 3, plankH);
      rCtx.fillStyle = 'rgba(235, 235, 235, 0.65)';
      rCtx.fillRect(jx, y0, 3, plankH);
    }

    // Subtle beveled horizontal plank seam
    ctx.fillStyle = 'rgba(54, 34, 17, 0.34)';
    ctx.fillRect(0, y0, width, 2);
    ctx.fillStyle = 'rgba(245, 224, 195, 0.14)';
    ctx.fillRect(0, y0 + 2, width, 1.5);
    rCtx.fillStyle = 'rgba(238, 238, 238, 0.72)';
    rCtx.fillRect(0, y0, width, 3);
    bCtx.fillStyle = 'rgba(34, 34, 34, 0.85)';
    bCtx.fillRect(0, y0, width, 3);
    bCtx.fillStyle = 'rgba(176, 176, 176, 0.35)';
    bCtx.fillRect(0, y0 + 3, width, 2);
  }

  // Fine natural oak vessel pores & warm medullary flecks
  for (let i = 0; i < 2200; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const len = 8 + rand() * 28;
    const isLight = rand() > 0.84;
    if (isLight) {
      ctx.fillStyle = `rgba(244, 222, 190, ${(0.04 + rand() * 0.05).toFixed(3)})`;
      ctx.fillRect(x, y, len * 0.65, 1.4);
    } else {
      const a = 0.04 + rand() * 0.075;
      ctx.fillStyle = `rgba(68, 43, 20, ${a.toFixed(3)})`;
      ctx.fillRect(x, y, len, 1.1);
      bCtx.fillStyle = `rgba(74, 74, 74, ${(a * 3.2).toFixed(3)})`;
      bCtx.fillRect(x, y, len, 1.2);
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 16;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 8;

  return { map, roughnessMap, bumpMap };
}

/**
 * Generates crisp tileable bookbinding linen weave bump & roughness maps.
 */
export function createLinenClothTextures() {
  const size = 512;
  const rand = seededRandom(9913);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const ctx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const step = 4;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const over = ((x / step) + (y / step)) % 2 === 0;
      const jitter = Math.round((rand() - 0.5) * 14);
      const val = Math.max(96, Math.min(160, (over ? 142 : 112) + jitter));
      ctx.fillStyle = `rgb(${val},${val},${val})`;
      if (over) {
        ctx.fillRect(x, y, step, step - 1);
      } else {
        ctx.fillRect(x, y, step - 1, step);
      }
    }
  }

  // Subtle slub threads across the bookcloth weave
  for (let i = 0; i < 42; i++) {
    const yy = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, yy, size, 1.5);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 7);
  bumpMap.anisotropy = 8;

  return { bumpMap, roughnessMap: bumpMap };
}

/**
 * Generates fine cream page-edge striations for the side edges of closed & open book blocks.
 */
export function createPageEdgeTexture() {
  const w = 512;
  const h = 256;
  const rand = seededRandom(5512);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#F4EFE4';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    const shade = 0.035 + rand() * 0.085;
    ctx.fillStyle = `rgba(115, 98, 78, ${shade.toFixed(3)})`;
    ctx.fillRect(0, y, w, 1);
  }

  // Subtle top/bottom ambient shading from overhanging hardcover boards
  const edgeShade = ctx.createLinearGradient(0, 0, 0, h);
  edgeShade.addColorStop(0, 'rgba(72, 56, 40, 0.16)');
  edgeShade.addColorStop(0.14, 'rgba(72, 56, 40, 0)');
  edgeShade.addColorStop(0.86, 'rgba(72, 56, 40, 0)');
  edgeShade.addColorStop(1, 'rgba(72, 56, 40, 0.16)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates a crisp 2048x1536 self-healing cutting mat texture with metric grid & markings.
 */
export function createCuttingMatTexture() {
  const w = 2048;
  const h = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#A69E92';
  ctx.fillRect(0, 0, w, h);

  const rand = seededRandom(1337);
  for (let i = 0; i < 8000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(30,25,20,0.035)';
    ctx.fillRect(x, y, 2, 2);
  }

  const pad = 104;
  const gridW = w - pad * 2;
  const gridH = h - pad * 2;
  const cols = 30;
  const rows = 20;
  const cellW = gridW / cols;
  const cellH = gridH / rows;

  ctx.strokeStyle = 'rgba(248, 244, 236, 0.58)';
  ctx.lineWidth = 3;
  ctx.strokeRect(pad, pad, gridW, gridH);

  for (let c = 0; c <= cols; c++) {
    const x = pad + c * cellW;
    ctx.strokeStyle = c % 5 === 0 ? 'rgba(248, 244, 236, 0.50)' : 'rgba(248, 244, 236, 0.22)';
    ctx.lineWidth = c % 5 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x, pad);
    ctx.lineTo(x, pad + gridH);
    ctx.stroke();
  }

  for (let r = 0; r <= rows; r++) {
    const y = pad + r * cellH;
    ctx.strokeStyle = r % 5 === 0 ? 'rgba(248, 244, 236, 0.50)' : 'rgba(248, 244, 236, 0.22)';
    ctx.lineWidth = r % 5 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(pad + gridW, y);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(250, 246, 238, 0.72)';
  ctx.font = '500 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  for (let c = 1; c < cols; c++) {
    if (c % 2 === 0 || c === 1) {
      ctx.fillText(String(c), pad + c * cellW, pad + gridH + 40);
      ctx.fillText(String(c), pad + c * cellW, pad - 22);
    }
  }
  ctx.textAlign = 'right';
  for (let r = 1; r < rows; r++) {
    if (r % 2 === 0 || r === 1) {
      ctx.fillText(String(rows - r), pad - 20, pad + r * cellH + 8);
    }
  }

  // 45-degree angle guide
  ctx.strokeStyle = 'rgba(248, 244, 236, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(pad, pad + gridH);
  ctx.lineTo(pad + gridH * 0.45, pad + gridH * 0.55);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Generates crisp brass ruler metric markings.
 */
export function createBrassRulerTexture() {
  const w = 1024;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#C7A459';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(48, 34, 12, 0.72)';
  ctx.fillStyle = 'rgba(48, 34, 12, 0.76)';
  ctx.font = '600 24px ui-monospace, monospace';
  ctx.textAlign = 'center';

  const ticks = 60;
  for (let i = 2; i <= ticks - 2; i++) {
    const x = (i / ticks) * w;
    const isCm = i % 5 === 0;
    ctx.lineWidth = isCm ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, isCm ? 48 : 26);
    ctx.stroke();
    if (isCm) {
      ctx.fillText(String(i / 5), x, 78);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
