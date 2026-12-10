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
 * Generates high-resolution (2048x2048) warm European oak tabletop albedo, roughness, and bump maps.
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

  ctx.fillStyle = '#B8956D';
  ctx.fillRect(0, 0, width, height);

  rCtx.fillStyle = '#B4B4B4';
  rCtx.fillRect(0, 0, width, height);

  const plankCount = 8;
  const plankH = height / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const toneShift = (rand() - 0.5) * 18;
    const r = Math.round(182 + toneShift);
    const g = Math.round(147 + toneShift * 0.85);
    const b = Math.round(108 + toneShift * 0.65);

    const plankGrad = ctx.createLinearGradient(0, y0, 0, y0 + plankH);
    plankGrad.addColorStop(0, `rgb(${r - 5},${g - 4},${b - 3})`);
    plankGrad.addColorStop(0.5, `rgb(${r + 3},${g + 2},${b + 1})`);
    plankGrad.addColorStop(1, `rgb(${r - 6},${g - 5},${b - 4})`);
    ctx.fillStyle = plankGrad;
    ctx.fillRect(0, y0, width, plankH);

    // Rich lengthwise oak fibers
    for (let i = 0; i < 220; i++) {
      const gy = y0 + rand() * plankH;
      const alpha = 0.035 + rand() * 0.11;
      const dark = rand() > 0.34;
      ctx.strokeStyle = dark
        ? `rgba(82, 54, 28, ${alpha.toFixed(3)})`
        : `rgba(235, 211, 178, ${(alpha * 0.55).toFixed(3)})`;
      ctx.lineWidth = 0.8 + rand() * 2.6;
      ctx.beginPath();
      const waveAmp = 2.0 + rand() * 7.0;
      const waveFreq = 0.002 + rand() * 0.005;
      const phase = rand() * Math.PI * 2;
      ctx.moveTo(0, gy);
      for (let x = 48; x <= width; x += 48) {
        ctx.lineTo(x, gy + Math.sin(x * waveFreq + phase) * waveAmp);
      }
      ctx.stroke();

      rCtx.strokeStyle = dark ? 'rgba(142,142,142,0.22)' : 'rgba(205,205,205,0.16)';
      rCtx.lineWidth = ctx.lineWidth;
      rCtx.beginPath();
      rCtx.moveTo(0, gy);
      for (let x = 96; x <= width; x += 96) {
        rCtx.lineTo(x, gy + Math.sin(x * waveFreq + phase) * waveAmp);
      }
      rCtx.stroke();
    }

    // Occasional subtle cathedral grain / knot swirl
    if (rand() > 0.45) {
      const kx = 220 + rand() * (width - 440);
      const ky = y0 + plankH * (0.25 + rand() * 0.5);
      for (let ring = 1; ring <= 6; ring++) {
        ctx.strokeStyle = `rgba(82, 54, 28, ${(0.09 - ring * 0.011).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(kx, ky, ring * 28, ring * 5.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Subtle beveled plank seam
    ctx.fillStyle = 'rgba(58, 36, 18, 0.34)';
    ctx.fillRect(0, y0, width, 2);
    ctx.fillStyle = 'rgba(242, 222, 196, 0.14)';
    ctx.fillRect(0, y0 + 2, width, 1.5);
    rCtx.fillStyle = 'rgba(240, 240, 240, 0.7)';
    rCtx.fillRect(0, y0, width, 3);
  }

  // Fine oak pores
  for (let i = 0; i < 1600; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const len = 10 + rand() * 34;
    ctx.fillStyle = `rgba(68, 44, 22, ${(0.045 + rand() * 0.085).toFixed(3)})`;
    ctx.fillRect(x, y, len, 1.2);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 16;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = 8;

  return { map, roughnessMap, bumpMap: roughnessMap };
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
      const jitter = Math.round((rand() - 0.5) * 28);
      const val = Math.max(40, Math.min(225, (over ? 164 : 96) + jitter));
      ctx.fillStyle = `rgb(${val},${val},${val})`;
      if (over) {
        ctx.fillRect(x, y, step, step - 1);
      } else {
        ctx.fillRect(x, y, step - 1, step);
      }
    }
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

  ctx.fillStyle = '#F2ECE0';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 3) {
    const shade = 0.04 + rand() * 0.08;
    ctx.fillStyle = `rgba(115, 98, 78, ${shade.toFixed(3)})`;
    ctx.fillRect(0, y, w, 1);
  }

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
