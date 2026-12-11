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

function createSeededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildCottonPaperBaseCanvas(w, h, side) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Warm archival cotton cream
  ctx.fillStyle = '#F6F1E7';
  ctx.fillRect(0, 0, w, h);

  // Subtle deterministic cotton-rag paper speckles & fine fibers
  const rand = createSeededRand(side === 'left' ? 3101 : 3107);
  for (let i = 0; i < 1600; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const alpha = 0.015 + rand() * 0.028;
    ctx.fillStyle = rand() > 0.4 ? `rgba(120, 102, 82, ${alpha.toFixed(3)})` : `rgba(255, 253, 248, ${(alpha * 1.4).toFixed(3)})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // Deep sculpted inner-gutter shadow so the book crease feels authentic
  const grad =
    side === 'left'
      ? ctx.createLinearGradient(w * 0.74, 0, w, 0)
      : ctx.createLinearGradient(0, 0, w * 0.26, 0);
  if (side === 'left') {
    grad.addColorStop(0, 'rgba(72, 58, 42, 0)');
    grad.addColorStop(0.68, 'rgba(72, 58, 42, 0.06)');
    grad.addColorStop(0.92, 'rgba(52, 40, 28, 0.16)');
    grad.addColorStop(1, 'rgba(42, 32, 22, 0.28)');
  } else {
    grad.addColorStop(0, 'rgba(42, 32, 22, 0.28)');
    grad.addColorStop(0.08, 'rgba(52, 40, 28, 0.16)');
    grad.addColorStop(0.32, 'rgba(72, 58, 42, 0.06)');
    grad.addColorStop(1, 'rgba(72, 58, 42, 0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Very subtle outer deckle-edge warmth
  const outerGrad =
    side === 'left'
      ? ctx.createLinearGradient(0, 0, w * 0.06, 0)
      : ctx.createLinearGradient(w * 0.94, 0, w, 0);
  if (side === 'left') {
    outerGrad.addColorStop(0, 'rgba(130, 112, 90, 0.09)');
    outerGrad.addColorStop(1, 'rgba(130, 112, 90, 0)');
  } else {
    outerGrad.addColorStop(0, 'rgba(130, 112, 90, 0)');
    outerGrad.addColorStop(1, 'rgba(130, 112, 90, 0.09)');
  }
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, w, h);

  return canvas;
}

/**
 * Creates a reusable CanvasTexture pair for the open book spread.
 * Uses 768x1024 (3:4) to match the physical 0.215 x 0.285m page geometry without horizontal squishing.
 */
export function createOpenBookTexturePair() {
  const width = 768;
  const height = 1024;
  const leftBase = buildCottonPaperBaseCanvas(width, height, 'left');
  const rightBase = buildCottonPaperBaseCanvas(width, height, 'right');

  const leftCanvas = document.createElement('canvas');
  leftCanvas.width = width;
  leftCanvas.height = height;
  const leftCtx = leftCanvas.getContext('2d');

  const rightCanvas = document.createElement('canvas');
  rightCanvas.width = width;
  rightCanvas.height = height;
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
    const w = width;
    const h = height;

    leftCtx.drawImage(leftBase, 0, 0);
    rightCtx.drawImage(rightBase, 0, 0);

    const title = (storyTitle || 'Unser Buch').trim();
    const dedication = (dedicationText || 'In Erinnerung an…').trim();

    if (mode === 'dedication') {
      // LEFT PAGE: Quiet colophon & subtle blind mark
      leftCtx.fillStyle = 'rgba(92, 82, 70, 0.36)';
      leftCtx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      leftCtx.textAlign = 'center';
      leftCtx.fillText('FOLIO · ATELIER-AUSGABE', w * 0.47, h * 0.86);

      leftCtx.strokeStyle = 'rgba(92, 82, 70, 0.2)';
      leftCtx.lineWidth = 1.5;
      leftCtx.beginPath();
      leftCtx.moveTo(w * 0.34, h * 0.82);
      leftCtx.lineTo(w * 0.60, h * 0.82);
      leftCtx.stroke();

      // RIGHT PAGE: Dedication & Book Title (matching reference-1.jpeg)
      rightCtx.textAlign = 'center';
      rightCtx.fillStyle = 'rgba(92, 80, 68, 0.82)';
      rightCtx.font = '500 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      rightCtx.fillText(title.toUpperCase(), w * 0.53, h * 0.31);

      rightCtx.strokeStyle = 'rgba(130, 114, 96, 0.3)';
      rightCtx.lineWidth = 1.5;
      rightCtx.beginPath();
      rightCtx.moveTo(w * 0.41, h * 0.345);
      rightCtx.lineTo(w * 0.65, h * 0.345);
      rightCtx.stroke();

      rightCtx.fillStyle = '#2B2622';
      rightCtx.font = 'italic 36px Georgia, "Times New Roman", serif';
      const dedLines = wrapText(rightCtx, dedication, w * 0.72).slice(0, 5);
      const startY = h * 0.47 - ((dedLines.length - 1) * 50) / 2;
      dedLines.forEach((line, idx) => {
        rightCtx.fillText(line, w * 0.53, startY + idx * 50);
      });

      rightCtx.fillStyle = 'rgba(110, 98, 86, 0.48)';
      rightCtx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      rightCtx.fillText('2026', w * 0.53, h * 0.86);
    } else {
      // STORYTELLING & CHAPTERS SPREAD (Zone 2 — matching reference-2 Panel 02)
      const prose =
        (storyPrompt && storyPrompt.trim()) ||
        presetDescription ||
        'Jeder Augenblick findet seinen ruhigen Platz zwischen den Seiten — vom ersten Licht am Morgen bis zum leisen Ausklang am Abend.';

      // LEFT PAGE: Editorial drop-cap opening prose
      const padL = 76;
      const rightMargin = 88;
      leftCtx.textAlign = 'left';
      leftCtx.fillStyle = 'rgba(122, 108, 94, 0.75)';
      leftCtx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      leftCtx.fillText((presetName || 'GESCHICHTE').toUpperCase(), padL, 118);

      leftCtx.fillStyle = '#25211D';
      leftCtx.font = '400 36px Georgia, "Times New Roman", serif';
      const titleLines = wrapText(leftCtx, title, w - padL - rightMargin).slice(0, 2);
      titleLines.forEach((line, idx) => {
        leftCtx.fillText(line, padL, 176 + idx * 46);
      });

      // Decorative rule
      const ruleY = 176 + titleLines.length * 46 + 10;
      leftCtx.strokeStyle = 'rgba(110, 96, 80, 0.3)';
      leftCtx.lineWidth = 1.5;
      leftCtx.beginPath();
      leftCtx.moveTo(padL, ruleY);
      leftCtx.lineTo(padL + 96, ruleY);
      leftCtx.stroke();

      // Drop cap + body text
      const firstChar = prose.charAt(0).toUpperCase();
      const restText = prose.slice(1);
      const dropY = ruleY + 86;
      leftCtx.fillStyle = '#2A2520';
      leftCtx.font = '400 74px Georgia, "Times New Roman", serif';
      leftCtx.fillText(firstChar, padL - 2, dropY);

      leftCtx.font = '400 22px Georgia, "Times New Roman", serif';
      leftCtx.fillStyle = '#3A342E';
      const dropIndent = 64;
      const firstWrap = wrapText(leftCtx, restText, w - padL - dropIndent - rightMargin);
      firstWrap.slice(0, 3).forEach((line, idx) => {
        leftCtx.fillText(line, padL + dropIndent, dropY - 44 + idx * 32);
      });
      const remainingText = firstWrap.slice(3).join(' ');
      let lowerCount = 0;
      if (remainingText) {
        const lowerLines = wrapText(leftCtx, remainingText, w - padL - rightMargin).slice(0, 9);
        lowerCount = lowerLines.length;
        lowerLines.forEach((line, idx) => {
          leftCtx.fillText(line, padL, dropY + 62 + idx * 34);
        });
      }

      // When the opening prose is concise, balance the lower half with a quiet editorial atelier block
      if (prose.length < 185 && lowerCount <= 4) {
        const noteY = Math.max(dropY + 62 + lowerCount * 34 + 68, h * 0.64);
        leftCtx.strokeStyle = 'rgba(120, 106, 92, 0.22)';
        leftCtx.lineWidth = 1;
        leftCtx.beginPath();
        leftCtx.moveTo(padL, noteY);
        leftCtx.lineTo(w - rightMargin, noteY);
        leftCtx.stroke();

        leftCtx.fillStyle = 'rgba(116, 102, 88, 0.72)';
        leftCtx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        const chCount = chapters.length || 6;
        leftCtx.fillText(`${chCount} KAPITEL · ARCHIVPAPIER 170 G/M²`, padL, noteY + 32);

        leftCtx.fillStyle = 'rgba(72, 62, 52, 0.78)';
        leftCtx.font = 'italic 20px Georgia, "Times New Roman", serif';
        const noteLines = wrapText(
          leftCtx,
          'Gedruckt auf säurefreiem Baumwollpapier und von Hand in Buchleinen gefasst.',
          w - padL - rightMargin
        );
        noteLines.forEach((line, idx) => {
          leftCtx.fillText(line, padL, noteY + 70 + idx * 30);
        });
      }

      // Page number
      leftCtx.textAlign = 'center';
      leftCtx.fillStyle = 'rgba(110, 98, 86, 0.58)';
      leftCtx.font = '400 16px Georgia, serif';
      leftCtx.fillText('— 04 —', w * 0.47, h - 68);

      // RIGHT PAGE: Chapter Index & Narrative Arc
      const padR = 96;
      const rightEdge = w - 72;
      rightCtx.textAlign = 'left';
      rightCtx.fillStyle = 'rgba(122, 108, 94, 0.75)';
      rightCtx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      rightCtx.fillText('KAPITEL & DRAMATURGIE', padR, 118);

      rightCtx.strokeStyle = 'rgba(110, 96, 80, 0.24)';
      rightCtx.lineWidth = 1.5;
      rightCtx.beginPath();
      rightCtx.moveTo(padR, 144);
      rightCtx.lineTo(rightEdge, 144);
      rightCtx.stroke();

      const visibleChapters = chapters.slice(0, 8);
      visibleChapters.forEach((ch, idx) => {
        const y = 216 + idx * 78;
        const weight = chapterWeights[ch.key] ?? 2;

        rightCtx.fillStyle = 'rgba(136, 120, 102, 0.8)';
        rightCtx.font = '500 16px ui-monospace, SFMono-Regular, Menlo, monospace';
        rightCtx.fillText(String(idx + 1).padStart(2, '0'), padR, y);

        rightCtx.fillStyle = '#2A2520';
        rightCtx.font = '400 25px Georgia, "Times New Roman", serif';
        rightCtx.fillText(ch.label || ch.key, padR + 46, y);

        // Dotted leader + weight dots
        rightCtx.strokeStyle = 'rgba(120, 106, 92, 0.2)';
        rightCtx.lineWidth = 1;
        rightCtx.beginPath();
        rightCtx.moveTo(padR + 46, y + 19);
        rightCtx.lineTo(rightEdge, y + 19);
        rightCtx.stroke();

        for (let d = 0; d < 3; d++) {
          rightCtx.beginPath();
          rightCtx.arc(rightEdge - 46 + d * 17, y - 7, 4.5, 0, Math.PI * 2);
          rightCtx.fillStyle =
            d < weight
              ? weight === 3
                ? '#B4563F'
                : '#5C5248'
              : 'rgba(140, 128, 114, 0.24)';
          rightCtx.fill();
        }
      });

      rightCtx.textAlign = 'center';
      rightCtx.fillStyle = 'rgba(110, 98, 86, 0.58)';
      rightCtx.font = '400 16px Georgia, serif';
      rightCtx.fillText('— 05 —', w * 0.53, h - 68);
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
    const padX = 68;
    const padTop = 114;
    const padBot = 104;
    const innerW = w - padX * 2;
    const innerH = h - padTop - padBot;
    const gap = 20;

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
        [padX + 18, padTop, innerW - 36, halfH],
        [padX + 18, padTop + halfH + gap, innerW - 36, halfH],
      ];
    }
    // fullPage editorial matted plate
    return [[padX + 12, padTop + 16, innerW - 24, innerH - 32]];
  }

  /**
   * Renders real photo editorial layouts (fullPage, mattedDiptych, threeUp, stacked)
   * onto the curved 3D open book pages during Stage A/B live composing.
   */
  function renderSpreadPreview(spreadPreview) {
    if (!spreadPreview) return;
    const beat = spreadPreview.beat || 0;
    activeSpreadBeat = beat;
    const w = width;
    const h = height;

    const paintPage = (ctx, tex, side, photosList, layout, pageNum) => {
      ctx.drawImage(side === 'left' ? leftBase : rightBase, 0, 0);

      // Subtle chapter folio header
      ctx.textAlign = side === 'left' ? 'left' : 'right';
      ctx.fillStyle = 'rgba(116, 102, 88, 0.74)';
      ctx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        String(spreadPreview.chapter || 'FOLIO').toUpperCase(),
        side === 'left' ? 68 : w - 68,
        74
      );

      // Page number footer
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(110, 98, 86, 0.58)';
      ctx.font = '400 16px Georgia, serif';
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
