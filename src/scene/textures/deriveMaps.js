import * as THREE from 'three';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function imageToCanvasData(image, maxSize = 1024) {
  const w = Math.min(maxSize, image.naturalWidth || image.width || maxSize);
  const h = Math.min(maxSize, image.naturalHeight || image.height || maxSize);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, w, h);
  return { canvas, ctx, width: w, height: h, imageData: ctx.getImageData(0, 0, w, h) };
}

function buildNormalCanvasFromHeight(heightField, width, height, strength = 2.0) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(width, height);
  const data = out.data;

  const sample = (x, y) => {
    const cx = clamp(x, 0, width - 1);
    const cy = clamp(y, 0, height - 1);
    return heightField[cy * width + cx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      // 3x3 Scharr gradient (normalized by 32)
      const dx = (3 * tr + 10 * r + 3 * br - (3 * tl + 10 * l + 3 * bl)) / 32;
      // Image Y points down, OpenGL tangent +Y points up
      const dy = (3 * tl + 10 * t + 3 * tr - (3 * bl + 10 * b + 3 * br)) / 32;

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * width + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(out, 0, 0);
  return canvas;
}

/**
 * Derives a tangent-space OpenGL normal map from a texture image (used for page edges).
 */
export function deriveSimpleNormalMap(image, strength = 1.8, maxSize = 512) {
  const { width, height, imageData } = imageToCanvasData(image, maxSize);
  const src = imageData.data;
  const total = width * height;
  const heightField = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    heightField[i] = (0.2126 * src[idx] + 0.7152 * src[idx + 1] + 0.0722 * src[idx + 2]) / 255;
  }
  const normalCanvas = buildNormalCanvasFromHeight(heightField, width, height, strength);
  const tex = new THREE.CanvasTexture(normalCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
