import * as THREE from 'three';

function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function paintCottonPaperBase(ctx, w, h, side) {
  // Warm archival cotton cream
  ctx.fillStyle = '#F6F1E7';
  ctx.fillRect(0, 0, w, h);

  // Subtle warm inner-gutter shadow so the book crease feels deep
  const grad =
    side === 'left'
      ? ctx.createLinearGradient(w * 0.72, 0, w, 0)
      : ctx.createLinearGradient(0, 0, w * 0.28, 0);
  if (side === 'left') {
    grad.addColorStop(0, 'rgba(72, 58, 42, 0)');
    grad.addColorStop(0.75, 'rgba(72, 58, 42, 0.05)');
    grad.addColorStop(1, 'rgba(52, 40, 28, 0.22)');
  } else {
    grad.addColorStop(0, 'rgba(52, 40, 28, 0.22)');
    grad.addColorStop(0.25, 'rgba(72, 58, 42, 0.05)');
    grad.addColorStop(1, 'rgba(72, 58, 42, 0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Very subtle edge warmth
  const outerGrad =
    side === 'left'
      ? ctx.createLinearGradient(0, 0, w * 0.06, 0)
      : ctx.createLinearGradient(w * 0.94, 0, w, 0);
  if (side === 'left') {
    outerGrad.addColorStop(0, 'rgba(130, 112, 90, 0.08)');
    outerGrad.addColorStop(1, 'rgba(130, 112, 90, 0)');
  } else {
    outerGrad.addColorStop(0, 'rgba(130, 112, 90, 0)');
    outerGrad.addColorStop(1, 'rgba(130, 112, 90, 0.08)');
  }
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Creates a reusable CanvasTexture pair for the open book spread.
 * Call `update(state)` whenever title, dedication, story prompt, chapters, or mode changes.
 */
export function createOpenBookTexturePair() {
  const size = 1024;
  const leftCanvas = document.createElement('canvas');
  leftCanvas.width = size;
  leftCanvas.height = size;
  const leftCtx = leftCanvas.getContext('2d');

  const rightCanvas = document.createElement('canvas');
  rightCanvas.width = size;
  rightCanvas.height = size;
  const rightCtx = rightCanvas.getContext('2d');

  const leftTexture = new THREE.CanvasTexture(leftCanvas);
  leftTexture.colorSpace = THREE.SRGBColorSpace;
  leftTexture.anisotropy = 8;

  const rightTexture = new THREE.CanvasTexture(rightCanvas);
  rightTexture.colorSpace = THREE.SRGBColorSpace;
  rightTexture.anisotropy = 8;

  function render({
    mode = 'dedication', // 'dedication' | 'story'
    storyTitle = '',
    dedicationText = '',
    storyPrompt = '',
    presetName = '',
    presetDescription = '',
    chapters = [],
    chapterWeights = {},
  }) {
    const w = size;
    const h = size;

    paintCottonPaperBase(leftCtx, w, h, 'left');
    paintCottonPaperBase(rightCtx, w, h, 'right');

    const title = (storyTitle || 'Unser Buch').trim();
    const dedication = (dedicationText || 'In Erinnerung an…').trim();

    if (mode === 'dedication') {
      // LEFT PAGE: Quiet colophon & subtle blind mark
      leftCtx.fillStyle = 'rgba(92, 82, 70, 0.32)';
      leftCtx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      leftCtx.textAlign = 'center';
      leftCtx.fillText('FOLIO · ATELIER-AUSGABE', w * 0.48, h * 0.86);

      leftCtx.strokeStyle = 'rgba(92, 82, 70, 0.16)';
      leftCtx.lineWidth = 1.5;
      leftCtx.beginPath();
      leftCtx.moveTo(w * 0.36, h * 0.82);
      leftCtx.lineTo(w * 0.60, h * 0.82);
      leftCtx.stroke();

      // RIGHT PAGE: Dedication & Book Title (matching reference-1.jpeg)
      rightCtx.textAlign = 'center';
      rightCtx.fillStyle = 'rgba(116, 104, 92, 0.68)';
      rightCtx.font = '500 20px ui-monospace, SFMono-Regular, Menlo, monospace';
      rightCtx.fillText(title.toUpperCase(), w * 0.53, h * 0.31);

      rightCtx.strokeStyle = 'rgba(130, 114, 96, 0.28)';
      rightCtx.lineWidth = 1.5;
      rightCtx.beginPath();
      rightCtx.moveTo(w * 0.43, h * 0.345);
      rightCtx.lineTo(w * 0.63, h * 0.345);
      rightCtx.stroke();

      rightCtx.fillStyle = '#2B2622';
      rightCtx.font = 'italic 44px Georgia, "Times New Roman", serif';
      const dedLines = wrapText(rightCtx, dedication, w * 0.68).slice(0, 5);
      const startY = h * 0.47 - ((dedLines.length - 1) * 58) / 2;
      dedLines.forEach((line, idx) => {
        rightCtx.fillText(line, w * 0.53, startY + idx * 58);
      });

      rightCtx.fillStyle = 'rgba(110, 98, 86, 0.45)';
      rightCtx.font = '500 17px ui-monospace, SFMono-Regular, Menlo, monospace';
      rightCtx.fillText('2026', w * 0.53, h * 0.86);
    } else {
      // STORYTELLING & CHAPTERS SPREAD (Zone 2 — matching reference-2 Panel 02)
      const prose =
        (storyPrompt && storyPrompt.trim()) ||
        presetDescription ||
        'Jeder Augenblick findet seinen ruhigen Platz zwischen den Seiten — vom ersten Licht am Morgen bis zum leisen Ausklang am Abend.';

      // LEFT PAGE: Editorial drop-cap opening prose
      leftCtx.textAlign = 'left';
      leftCtx.fillStyle = 'rgba(122, 108, 94, 0.72)';
      leftCtx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      leftCtx.fillText((presetName || 'GESCHICHTE').toUpperCase(), 110, 128);

      leftCtx.fillStyle = '#25211D';
      leftCtx.font = '400 42px Georgia, "Times New Roman", serif';
      const titleLines = wrapText(leftCtx, title, w - 240).slice(0, 2);
      titleLines.forEach((line, idx) => {
        leftCtx.fillText(line, 110, 192 + idx * 52);
      });

      // Decorative rule
      const ruleY = 192 + titleLines.length * 52 + 12;
      leftCtx.strokeStyle = 'rgba(110, 96, 80, 0.28)';
      leftCtx.lineWidth = 1.5;
      leftCtx.beginPath();
      leftCtx.moveTo(110, ruleY);
      leftCtx.lineTo(230, ruleY);
      leftCtx.stroke();

      // Drop cap + body text
      const firstChar = prose.charAt(0).toUpperCase();
      const restText = prose.slice(1);
      const dropY = ruleY + 96;
      leftCtx.fillStyle = '#2A2520';
      leftCtx.font = '400 84px Georgia, "Times New Roman", serif';
      leftCtx.fillText(firstChar, 106, dropY);

      leftCtx.font = '400 25px Georgia, "Times New Roman", serif';
      leftCtx.fillStyle = '#3A342E';
      const firstWrap = wrapText(leftCtx, restText, w - 310);
      firstWrap.slice(0, 3).forEach((line, idx) => {
        leftCtx.fillText(line, 182, dropY - 50 + idx * 36);
      });
      const remainingText = firstWrap.slice(3).join(' ');
      if (remainingText) {
        const lowerLines = wrapText(leftCtx, remainingText, w - 240).slice(0, 8);
        lowerLines.forEach((line, idx) => {
          leftCtx.fillText(line, 110, dropY + 72 + idx * 38);
        });
      }

      // Page number
      leftCtx.textAlign = 'center';
      leftCtx.fillStyle = 'rgba(110, 98, 86, 0.55)';
      leftCtx.font = '400 18px Georgia, serif';
      leftCtx.fillText('— 04 —', w * 0.48, h - 74);

      // RIGHT PAGE: Chapter Index & Narrative Arc
      rightCtx.textAlign = 'left';
      rightCtx.fillStyle = 'rgba(122, 108, 94, 0.72)';
      rightCtx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      rightCtx.fillText('KAPITEL & DRAMATURGIE', 128, 128);

      rightCtx.strokeStyle = 'rgba(110, 96, 80, 0.22)';
      rightCtx.lineWidth = 1.5;
      rightCtx.beginPath();
      rightCtx.moveTo(128, 154);
      rightCtx.lineTo(w - 110, 154);
      rightCtx.stroke();

      const visibleChapters = chapters.slice(0, 8);
      visibleChapters.forEach((ch, idx) => {
        const y = 228 + idx * 78;
        const weight = chapterWeights[ch.key] ?? 2;

        rightCtx.fillStyle = 'rgba(136, 120, 102, 0.78)';
        rightCtx.font = '500 19px ui-monospace, SFMono-Regular, Menlo, monospace';
        rightCtx.fillText(String(idx + 1).padStart(2, '0'), 128, y);

        rightCtx.fillStyle = '#2A2520';
        rightCtx.font = '400 30px Georgia, "Times New Roman", serif';
        rightCtx.fillText(ch.label || ch.key, 184, y);

        // Dotted leader + weight dots
        rightCtx.strokeStyle = 'rgba(120, 106, 92, 0.18)';
        rightCtx.lineWidth = 1;
        rightCtx.beginPath();
        rightCtx.moveTo(184, y + 20);
        rightCtx.lineTo(w - 110, y + 20);
        rightCtx.stroke();

        for (let d = 0; d < 3; d++) {
          rightCtx.beginPath();
          rightCtx.arc(w - 166 + d * 20, y - 8, 5, 0, Math.PI * 2);
          rightCtx.fillStyle =
            d < weight
              ? weight === 3
                ? '#B4563F'
                : '#5C5248'
              : 'rgba(140, 128, 114, 0.22)';
          rightCtx.fill();
        }
      });

      rightCtx.textAlign = 'center';
      rightCtx.fillStyle = 'rgba(110, 98, 86, 0.55)';
      rightCtx.font = '400 18px Georgia, serif';
      rightCtx.fillText('— 05 —', w * 0.52, h - 74);
    }

    leftTexture.needsUpdate = true;
    rightTexture.needsUpdate = true;
  }

  let activeSpreadBeat = -1;

  function drawCoverImage(ctx, img, x, y, w, h) {
    const srcAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const dstAspect = w / Math.max(1, h);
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
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    ctx.strokeStyle = 'rgba(65, 54, 42, 0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  function getLayoutSlots(layout, w, h) {
    const padX = 88;
    const padTop = 120;
    const padBot = 108;
    const innerW = w - padX * 2;
    const innerH = h - padTop - padBot;
    const gap = 24;

    if (layout === 'threeUp') {
      const topH = innerH * 0.54;
      const botH = innerH - topH - gap;
      const halfW = (innerW - gap) / 2;
      return [
        [padX, padTop, innerW, topH],
        [padX, padTop + topH + gap, halfW, botH],
        [padX + halfW + gap, padTop + topH + gap, halfW, botH],
      ];
    }
    if (layout === 'mattedDiptych') {
      const halfW = (innerW - gap) / 2;
      const cardH = innerH * 0.72;
      const y0 = padTop + (innerH - cardH) / 2;
      return [
        [padX, y0, halfW, cardH],
        [padX + halfW + gap, y0, halfW, cardH],
      ];
    }
    if (layout === 'stacked') {
      const halfH = (innerH - gap) / 2;
      return [
        [padX + 24, padTop, innerW - 48, halfH],
        [padX + 24, padTop + halfH + gap, innerW - 48, halfH],
      ];
    }
    // fullPage editorial matted plate
    return [[padX + 18, padTop + 16, innerW - 36, innerH - 32]];
  }

  /**
   * Renders real photo editorial layouts (fullPage, mattedDiptych, threeUp, stacked)
   * onto the curved 3D open book pages during Stage A/B live composing.
   */
  function renderSpreadPreview(spreadPreview) {
    if (!spreadPreview) return;
    const beat = spreadPreview.beat || 0;
    activeSpreadBeat = beat;
    const w = size;
    const h = size;

    const paintPage = (ctx, tex, side, photosList, layout, pageNum) => {
      paintCottonPaperBase(ctx, w, h, side);

      // Subtle chapter folio header
      ctx.textAlign = side === 'left' ? 'left' : 'right';
      ctx.fillStyle = 'rgba(116, 102, 88, 0.72)';
      ctx.font = '500 17px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        String(spreadPreview.chapter || 'FOLIO').toUpperCase(),
        side === 'left' ? 88 : w - 88,
        74
      );

      // Page number footer
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(110, 98, 86, 0.55)';
      ctx.font = '400 18px Georgia, serif';
      ctx.fillText(`— ${String(pageNum).padStart(2, '0')} —`, w * 0.5, h - 52);

      const slots = getLayoutSlots(layout, w, h);
      slots.forEach(([sx, sy, sw, sh], idx) => {
        // Warm paper mat placeholder while image decodes
        ctx.fillStyle = '#EAE4D8';
        ctx.fillRect(sx, sy, sw, sh);

        const photo = photosList?.[idx];
        if (!photo?.dataUrl) return;
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          if (activeSpreadBeat !== beat) return;
          drawCoverImage(ctx, img, sx, sy, sw, sh);
          tex.needsUpdate = true;
        };
        img.src = photo.dataUrl;
      });

      tex.needsUpdate = true;
    };

    const basePage = 6 + ((beat - 1) % 12) * 2;
    paintPage(leftCtx, leftTexture, 'left', spreadPreview.leftPhotos, spreadPreview.leftLayout, basePage);
    paintPage(rightCtx, rightTexture, 'right', spreadPreview.rightPhotos, spreadPreview.rightLayout, basePage + 1);
  }

  function dispose() {
    leftTexture.dispose();
    rightTexture.dispose();
  }

  return { leftTexture, rightTexture, render, renderSpreadPreview, dispose };
}
