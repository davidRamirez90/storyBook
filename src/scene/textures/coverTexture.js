import * as THREE from 'three';
import { FOIL_FINISHES } from '../sceneConfig';

function hexToRgb(hex) {
  const clean = String(hex || '#B4563F').replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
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

function wrapTitle(ctx, text, maxWidth) {
  const words = String(text || 'UNSERE GESCHICHTE').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/**
 * Generates synchronized front cover + spine textures with real foil metalness/roughness masks
 * so gold/silver foil glints realistically under the directional window light.
 */
export function createBoundCoverTextureSet() {
  const size = 1024;
  const frontAlbedoCanvas = document.createElement('canvas');
  frontAlbedoCanvas.width = size;
  frontAlbedoCanvas.height = size;
  const fCtx = frontAlbedoCanvas.getContext('2d');

  const frontFoilCanvas = document.createElement('canvas');
  frontFoilCanvas.width = size;
  frontFoilCanvas.height = size;
  const mCtx = frontFoilCanvas.getContext('2d');

  const spineAlbedoCanvas = document.createElement('canvas');
  spineAlbedoCanvas.width = 256;
  spineAlbedoCanvas.height = 1024;
  const sCtx = spineAlbedoCanvas.getContext('2d');

  const frontMap = new THREE.CanvasTexture(frontAlbedoCanvas);
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = 8;

  const frontMetalMap = new THREE.CanvasTexture(frontFoilCanvas);
  frontMetalMap.anisotropy = 8;

  const spineMap = new THREE.CanvasTexture(spineAlbedoCanvas);
  spineMap.colorSpace = THREE.SRGBColorSpace;
  spineMap.anisotropy = 8;

  function render({ binding, foilId = 'gold', storyTitle = 'UNSERE GESCHICHTE', subtitle = '2026' }) {
    const foil = FOIL_FINISHES.find((f) => f.id === foilId) || FOIL_FINISHES[0];
    const baseHex = binding?.coverBg || '#B4563F';
    const spineHex = binding?.spine || darkenHex(baseHex, 0.85);
    const inkColor = foil.isBlind ? darkenHex(baseHex, 0.68) : foil.color || binding?.coverText || '#E0C178';

    // 1. Front albedo base + subtle bookcloth weave shading
    fCtx.fillStyle = baseHex;
    fCtx.fillRect(0, 0, size, size);

    // Subtle hinge groove along left edge of front cover
    const grooveGrad = fCtx.createLinearGradient(0, 0, 74, 0);
    grooveGrad.addColorStop(0, 'rgba(0,0,0,0.16)');
    grooveGrad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    grooveGrad.addColorStop(0.75, 'rgba(255,255,255,0.06)');
    grooveGrad.addColorStop(1, 'rgba(0,0,0,0)');
    fCtx.fillStyle = grooveGrad;
    fCtx.fillRect(0, 0, 74, size);

    // Subtle top-left window highlight gradient
    const sheen = fCtx.createLinearGradient(0, 0, size, size);
    sheen.addColorStop(0, 'rgba(255,248,235,0.07)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.09)');
    fCtx.fillStyle = sheen;
    fCtx.fillRect(0, 0, size, size);

    // 2. Metalness mask base (0 = matte cloth)
    mCtx.fillStyle = '#050505';
    mCtx.fillRect(0, 0, size, size);

    // Draw foil / debossed typography onto both albedo & metalness mask
    const titleUpper = (storyTitle || 'UNSERE GESCHICHTE').trim().toUpperCase();
    const centerX = size * 0.525;

    const drawTypography = (ctx, color, isMask) => {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      ctx.strokeStyle = color;

      // Subtle embossed border for classic editions
      if (binding?.id === 'cobalt' || binding?.id === 'ivory') {
        ctx.lineWidth = isMask ? 3 : 2;
        ctx.globalAlpha = isMask ? 0.55 : 0.45;
        ctx.strokeRect(112, 92, size - 196, size - 184);
        ctx.globalAlpha = 1;
      }

      // Main Title
      ctx.font = '400 66px Georgia, "Times New Roman", serif';
      const lines = wrapTitle(ctx, titleUpper, size * 0.72);
      const startY = size * 0.36;
      lines.forEach((line, idx) => {
        if (!isMask && foil.isBlind) {
          ctx.shadowColor = 'rgba(255,255,255,0.16)';
          ctx.shadowOffsetY = 2;
          ctx.shadowBlur = 1;
        } else if (!isMask) {
          ctx.shadowColor = 'rgba(0,0,0,0.28)';
          ctx.shadowOffsetY = 2;
          ctx.shadowBlur = 2;
        }
        ctx.fillText(line, centerX, startY + idx * 78);
      });

      // Year / Subtitle
      ctx.shadowColor = 'transparent';
      ctx.font = '400 34px Georgia, "Times New Roman", serif';
      ctx.fillText(subtitle, centerX, startY + lines.length * 78 + 18);

      // Subtle bottom colophon dot/rule
      ctx.globalAlpha = isMask ? 0.65 : 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centerX - 36, size * 0.84);
      ctx.lineTo(centerX + 36, size * 0.84);
      ctx.stroke();
      ctx.restore();
    };

    drawTypography(fCtx, inkColor, false);
    if (!foil.isBlind) {
      drawTypography(mCtx, '#EAEAEA', true);
    }

    // 3. Spine texture
    sCtx.fillStyle = spineHex;
    sCtx.fillRect(0, 0, 256, 1024);

    // Subtle rounded spine shading
    const sGrad = sCtx.createLinearGradient(0, 0, 256, 0);
    sGrad.addColorStop(0, 'rgba(0,0,0,0.18)');
    sGrad.addColorStop(0.35, 'rgba(255,255,255,0.06)');
    sGrad.addColorStop(1, 'rgba(0,0,0,0.22)');
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 256, 1024);

    sCtx.save();
    sCtx.translate(128, 512);
    sCtx.rotate(-Math.PI / 2);
    sCtx.textAlign = 'center';
    sCtx.fillStyle = inkColor;
    sCtx.font = '400 44px Georgia, "Times New Roman", serif';
    sCtx.fillText(`${titleUpper.slice(0, 24)}   ${subtitle}`, 0, 14);
    sCtx.restore();

    frontMap.needsUpdate = true;
    frontMetalMap.needsUpdate = true;
    spineMap.needsUpdate = true;
  }

  function dispose() {
    frontMap.dispose();
    frontMetalMap.dispose();
    spineMap.dispose();
  }

  return { frontMap, frontMetalMap, spineMap, render, dispose };
}
