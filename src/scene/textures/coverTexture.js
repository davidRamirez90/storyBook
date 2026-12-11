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

  // Roughness mask: matte bookcloth (white) vs. burnished foil (dark) so foil glints crisply
  const frontRoughCanvas = document.createElement('canvas');
  frontRoughCanvas.width = size;
  frontRoughCanvas.height = size;
  const rCtx = frontRoughCanvas.getContext('2d');
  const frontRoughMap = new THREE.CanvasTexture(frontRoughCanvas);
  frontRoughMap.anisotropy = 8;

  // Bump: woven bookcloth + debossed (pressed-in) typography for real blind / foil stamping relief
  const frontBumpCanvas = document.createElement('canvas');
  frontBumpCanvas.width = size;
  frontBumpCanvas.height = size;
  const bCtx = frontBumpCanvas.getContext('2d');
  const frontBumpMap = new THREE.CanvasTexture(frontBumpCanvas);
  frontBumpMap.anisotropy = 8;

  // Pre-baked linen weave (built once; re-used on every title keystroke)
  const weaveCanvas = document.createElement('canvas');
  weaveCanvas.width = size;
  weaveCanvas.height = size;
  {
    const wCtx = weaveCanvas.getContext('2d');
    wCtx.fillStyle = '#808080';
    wCtx.fillRect(0, 0, size, size);
    let seed = 7741;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const step = 3;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const over = ((x / step) + (y / step)) % 2 === 0;
        const v = Math.max(96, Math.min(160, (over ? 142 : 114) + Math.round((rnd() - 0.5) * 18)));
        wCtx.fillStyle = `rgb(${v},${v},${v})`;
        if (over) wCtx.fillRect(x, y, step, step - 1);
        else wCtx.fillRect(x, y, step - 1, step);
      }
    }
    // Occasional slub threads typical of hand-woven bookcloth
    for (let i = 0; i < 65; i++) {
      const yy = rnd() * size;
      wCtx.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},0.05)`;
      wCtx.fillRect(0, yy, size, 1 + rnd() * 1.4);
    }
  }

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
    const aspect = (binding?.bookWidth3D || 0.23) / (binding?.bookHeight3D || 0.29);

    const drawTypography = (ctx, color, isMask, { onlyBorder = false } = {}) => {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      ctx.strokeStyle = color;

      // Subtle embossed border / ornament per binding style
      if (binding?.id === 'cobalt' || binding?.id === 'ivory') {
        ctx.lineWidth = isMask ? 3 : 2;
        ctx.globalAlpha = isMask ? 0.55 : 0.45;
        ctx.strokeRect(112, 92, size - 196, size - 184);
        ctx.globalAlpha = 1;
      } else if (binding?.id === 'vermilion') {
        // Recessed blind-debossed exhibition window panel (only on albedo & bump, not bright foil)
        if (!isMask) {
          ctx.fillStyle = 'rgba(42, 16, 10, 0.09)';
          ctx.fillRect(centerX - 245, size * 0.53, 490, 250);
          ctx.strokeStyle = 'rgba(42, 16, 10, 0.22)';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(centerX - 245, size * 0.53, 490, 250);
        }
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
      } else if (binding?.id === 'terracotta' || binding?.id === 'forest') {
        // Fine blind fillet hairline perimeter
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = isMask ? 0.36 : 0.18;
        ctx.strokeRect(98, 72, size - 166, size - 144);
        ctx.globalAlpha = 1;
      }

      if (onlyBorder) {
        ctx.restore();
        return;
      }

      // Compensate horizontal aspect so serif letterforms render at true 1:1 proportions across 4:5, 1:1, and 3:4
      ctx.translate(centerX, 0);
      ctx.scale(1 / aspect, 1);
      ctx.translate(-centerX, 0);

      // Main Title
      ctx.font = '400 62px Georgia, "Times New Roman", serif';
      const lines = wrapTitle(ctx, titleUpper, size * 0.68 * aspect);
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
        ctx.fillText(line, centerX, startY + idx * 74);
      });

      // Year / Subtitle
      ctx.shadowColor = 'transparent';
      ctx.font = '400 32px Georgia, "Times New Roman", serif';
      ctx.fillText(subtitle, centerX, startY + lines.length * 74 + 16);

      // Subtle bottom colophon rule
      ctx.globalAlpha = isMask ? 0.65 : 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centerX - 34, size * 0.84);
      ctx.lineTo(centerX + 34, size * 0.84);
      ctx.stroke();
      ctx.restore();
    };

    drawTypography(fCtx, inkColor, false);
    if (!foil.isBlind) {
      drawTypography(mCtx, '#EAEAEA', true);
    }

    // Roughness: cloth stays fully matte; foil ~0.22 effective, blind deboss slightly burnished
    rCtx.fillStyle = '#FFFFFF';
    rCtx.fillRect(0, 0, size, size);
    drawTypography(rCtx, foil.isBlind ? '#C4C4C4' : '#3C3C3C', true);

    // Bump: weave everywhere, letterforms pressed into the board (soft shoulder via blur)
    bCtx.drawImage(weaveCanvas, 0, 0);
    bCtx.save();
    bCtx.filter = 'blur(2px)';
    drawTypography(bCtx, foil.isBlind ? '#161616' : '#323232', true);
    bCtx.restore();
    // Flat smooth floor inside the deboss (foil/blind die crushes the weave flat)
    drawTypography(bCtx, foil.isBlind ? '#242424' : '#444444', true);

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
    frontRoughMap.needsUpdate = true;
    frontBumpMap.needsUpdate = true;
    spineMap.needsUpdate = true;
  }

  function dispose() {
    frontMap.dispose();
    frontMetalMap.dispose();
    frontRoughMap.dispose();
    frontBumpMap.dispose();
    spineMap.dispose();
  }

  return { frontMap, frontMetalMap, frontRoughMap, frontBumpMap, spineMap, render, dispose };
}
