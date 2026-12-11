import * as THREE from 'three';

export const ATLAS_GRID = 8; // 8x8 = 64 photo slots in a single 2048x2048 texture
export const ATLAS_MAX_SLOTS = ATLAS_GRID * ATLAS_GRID;
export const ATLAS_SIZE = 2048;
export const CELL_SIZE = ATLAS_SIZE / ATLAS_GRID; // 256px per print

const PLACEHOLDER_PALETTES = [
  ['#D9C5AD', '#9F8064', '#EEDDC7'],
  ['#C8D0C5', '#768875', '#E8ECE6'],
  ['#D8C3B8', '#9A6E5C', '#EFE2DA'],
  ['#C7CED6', '#697B91', '#E4E9EF'],
  ['#DFC9A6', '#AD834E', '#F3E5CE'],
  ['#D2C7BC', '#887B6E', '#EAE4DD'],
];

/**
 * Single-texture 64-slot dynamic photo atlas.
 * Prevents WebGL texture exhaustion and frame stalls when users upload 50-300+ images.
 */
export class PhotoAtlasManager {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = ATLAS_SIZE;
    this.canvas.height = ATLAS_SIZE;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.anisotropy = 4;

    this.slotPhotoIds = new Array(ATLAS_MAX_SLOTS).fill(null);
    this.pendingQueue = [];
    this.dirty = false;
    this.disposed = false;

    this.paintAllPlaceholders();
  }

  paintPlaceholderCell(slotIdx) {
    const col = slotIdx % ATLAS_GRID;
    const row = Math.floor(slotIdx / ATLAS_GRID);
    const x = col * CELL_SIZE;
    const y = row * CELL_SIZE;
    const pad = 16;
    const ctx = this.ctx;

    // Archival white print border
    ctx.fillStyle = '#F7F4EE';
    ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);

    const [sky, ground, sun] = PLACEHOLDER_PALETTES[slotIdx % PLACEHOLDER_PALETTES.length];
    const innerW = CELL_SIZE - pad * 2;
    const innerH = CELL_SIZE - pad * 2 - 12;

    const grad = ctx.createLinearGradient(x + pad, y + pad, x + pad, y + pad + innerH);
    grad.addColorStop(0, sun);
    grad.addColorStop(0.55, sky);
    grad.addColorStop(1, ground);
    ctx.fillStyle = grad;
    ctx.fillRect(x + pad, y + pad, innerW, innerH);

    // Subtle soft horizon silhouette
    ctx.fillStyle = 'rgba(42, 34, 28, 0.14)';
    ctx.beginPath();
    ctx.moveTo(x + pad, y + pad + innerH);
    ctx.lineTo(x + pad, y + pad + innerH * 0.68);
    ctx.quadraticCurveTo(
      x + pad + innerW * 0.38,
      y + pad + innerH * 0.54,
      x + pad + innerW,
      y + pad + innerH * 0.72
    );
    ctx.lineTo(x + pad + innerW, y + pad + innerH);
    ctx.closePath();
    ctx.fill();

    // Fine print edge line
    ctx.strokeStyle = 'rgba(80, 68, 56, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, CELL_SIZE - 2, CELL_SIZE - 2);
  }

  paintAllPlaceholders() {
    for (let i = 0; i < ATLAS_MAX_SLOTS; i++) {
      this.paintPlaceholderCell(i);
    }
    this.texture.needsUpdate = true;
  }

  /**
   * Syncs visible photos into the 64 atlas slots.
   * Only enqueues slots whose photo ID changed, decoding incrementally off-burst.
   */
  syncPhotos(photos) {
    if (this.disposed) return;
    const list = Array.isArray(photos) ? photos : [];

    if (list.length === 0) {
      let hadReal = false;
      for (let i = 0; i < ATLAS_MAX_SLOTS; i++) {
        if (this.slotPhotoIds[i] !== null) {
          this.slotPhotoIds[i] = null;
          this.paintPlaceholderCell(i);
          hadReal = true;
        }
      }
      this.pendingQueue = [];
      if (hadReal) this.dirty = true;
      return;
    }

    const nextQueue = [];
    for (let i = 0; i < ATLAS_MAX_SLOTS; i++) {
      const photo = list[i % list.length];
      const key = `${photo.id}:${photo.dataUrl?.slice(0, 32) || ''}`;
      if (this.slotPhotoIds[i] !== key) {
        this.slotPhotoIds[i] = key;
        nextQueue.push({ slotIdx: i, dataUrl: photo.dataUrl, key });
      }
    }
    if (nextQueue.length > 0) {
      this.pendingQueue = nextQueue;
    }
  }

  /**
   * Processes up to `maxPerFrame` image blits per animation frame to avoid jank.
   */
  tick(maxPerFrame = 3) {
    if (this.disposed) return;
    let processed = 0;
    while (processed < maxPerFrame && this.pendingQueue.length > 0) {
      const item = this.pendingQueue.shift();
      processed++;
      if (!item.dataUrl) continue;
      this.blitDataUrl(item.slotIdx, item.dataUrl, item.key);
    }
    if (this.dirty) {
      this.texture.needsUpdate = true;
      this.dirty = false;
    }
  }

  /**
   * Targets a single atlas slot without disturbing any other slots, and invokes
   * `onReady` once the image has been decoded and drawn into the atlas canvas.
   */
  setSlotPhoto(slotIdx, key, dataUrl, onReady) {
    if (this.disposed || slotIdx < 0 || slotIdx >= ATLAS_MAX_SLOTS) return;
    if (this.slotPhotoIds[slotIdx] === key) {
      onReady?.();
      return;
    }
    this.slotPhotoIds[slotIdx] = key;
    if (!dataUrl) {
      this.paintPlaceholderCell(slotIdx);
      this.dirty = true;
      onReady?.();
      return;
    }
    this.blitDataUrl(slotIdx, dataUrl, key, onReady);
  }

  blitDataUrl(slotIdx, dataUrl, expectedKey, onReady) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (this.disposed || this.slotPhotoIds[slotIdx] !== expectedKey) return;
      const col = slotIdx % ATLAS_GRID;
      const row = Math.floor(slotIdx / ATLAS_GRID);
      const x = col * CELL_SIZE;
      const y = row * CELL_SIZE;
      const pad = 14;
      const innerW = CELL_SIZE - pad * 2;
      const innerH = CELL_SIZE - pad * 2 - 8;

      const ctx = this.ctx;
      ctx.fillStyle = '#F8F5EF';
      ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);

      // Center-crop cover into cell
      const srcAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const dstAspect = innerW / innerH;
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (srcAspect > dstAspect) {
        sw = img.naturalHeight * dstAspect;
        sx = (img.naturalWidth - sw) * 0.5;
      } else {
        sh = img.naturalWidth / dstAspect;
        sy = (img.naturalHeight - sh) * 0.5;
      }
      ctx.drawImage(img, sx, sy, sw, sh, x + pad, y + pad, innerW, innerH);

      ctx.strokeStyle = 'rgba(70, 58, 46, 0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, CELL_SIZE - 2, CELL_SIZE - 2);

      this.dirty = true;
      onReady?.();
    };
    img.src = dataUrl;
  }

  /**
   * Returns UV offset & scale [uOffset, vOffset, uScale, vScale] for a given slot.
   * Note: Three.js CanvasTexture has flipY=true, so row 0 is at the top (v = 1 - 1/grid).
   */
  static getSlotUvRect(slotIdx) {
    const col = slotIdx % ATLAS_GRID;
    const row = Math.floor(slotIdx / ATLAS_GRID);
    const scale = 1 / ATLAS_GRID;
    const uOffset = col * scale;
    const vOffset = 1 - (row + 1) * scale;
    return [uOffset, vOffset, scale, scale];
  }

  dispose() {
    this.disposed = true;
    this.pendingQueue = [];
    this.texture.dispose();
  }
}
