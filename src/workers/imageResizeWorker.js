import { computeVisualFingerprintFromCanvas } from '../refinementEngine.js';

function extractExifTimestamp(buffer) {
  try {
    const view = new DataView(buffer);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) return null;
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        const segLen = view.getUint16(offset, false);
        const start = offset + 2;
        if (
          start + 14 < view.byteLength &&
          view.getUint32(start, false) === 0x45786966 &&
          view.getUint16(start + 4, false) === 0x0000
        ) {
          const tiff = start + 6;
          const little = view.getUint16(tiff, false) === 0x4949;
          const firstIfd = view.getUint32(tiff + 4, little);

          const readAscii = (ifdOffset, targetTags) => {
            if (!ifdOffset || tiff + ifdOffset + 2 > view.byteLength) return null;
            const entries = view.getUint16(tiff + ifdOffset, little);
            for (let i = 0; i < entries; i++) {
              const entry = tiff + ifdOffset + 2 + i * 12;
              if (entry + 12 > view.byteLength) break;
              const tag = view.getUint16(entry, little);
              if (targetTags.includes(tag)) {
                const count = view.getUint32(entry + 4, little);
                const valOffset = count > 4 ? tiff + view.getUint32(entry + 8, little) : entry + 8;
                if (valOffset + count <= view.byteLength) {
                  let str = '';
                  for (let c = 0; c < count - 1; c++) {
                    const ch = view.getUint8(valOffset + c);
                    if (ch === 0) break;
                    str += String.fromCharCode(ch);
                  }
                  const m = str.match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
                  if (m) {
                    const ts = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
                    if (Number.isFinite(ts) && ts > 0) return ts;
                  }
                }
              }
            }
            return null;
          };

          const findExifIfd = (ifdOffset) => {
            if (!ifdOffset || tiff + ifdOffset + 2 > view.byteLength) return null;
            const entries = view.getUint16(tiff + ifdOffset, little);
            for (let i = 0; i < entries; i++) {
              const entry = tiff + ifdOffset + 2 + i * 12;
              if (entry + 12 > view.byteLength) break;
              if (view.getUint16(entry, little) === 0x8769) {
                return view.getUint32(entry + 8, little);
              }
            }
            return null;
          };

          const exifIfd = findExifIfd(firstIfd);
          const original = readAscii(exifIfd, [0x9003, 0x9004]);
          if (original) return original;
          const fallback = readAscii(firstIfd, [0x0132]);
          if (fallback) return fallback;
        }
        offset += segLen;
      } else if ((marker & 0xff00) !== 0xff00) {
        break;
      } else if (marker === 0xffda || marker === 0xffd9) {
        break;
      } else {
        offset += view.getUint16(offset, false);
      }
    }
  } catch {
    return null;
  }
  return null;
}

function extractFilenameSequence(filename) {
  const name = String(filename || '');
  const matches = name.match(/\d+/g);
  if (!matches || matches.length === 0) return null;
  const lastNum = parseInt(matches[matches.length - 1], 10);
  return Number.isFinite(lastNum) ? lastNum : null;
}

async function blobToDataUrl(blob) {
  if (typeof FileReaderSync !== 'undefined') {
    const reader = new FileReaderSync();
    return reader.readAsDataURL(blob);
  }
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return `data:${blob.type || 'image/jpeg'};base64,${btoa(binary)}`;
}

self.onmessage = async (event) => {
  const { id, file, maxEdge = 768, quality = 0.8 } = event.data;
  try {
    let exifTime = null;
    try {
      const headerBuf = await file.slice(0, 131072).arrayBuffer();
      exifTime = extractExifTimestamp(headerBuf);
    } catch {
      exifTime = null;
    }
    const filenameSeq = extractFilenameSequence(file.name);

    const bitmap = await createImageBitmap(file);
    const origW = bitmap.width;
    const origH = bitmap.height;
    let targetW = origW;
    let targetH = origH;

    if (Math.max(origW, origH) > maxEdge) {
      if (origW >= origH) {
        targetW = maxEdge;
        targetH = Math.max(1, Math.round((origH / origW) * maxEdge));
      } else {
        targetH = maxEdge;
        targetW = Math.max(1, Math.round((origW / origH) * maxEdge));
      }
    }

    const canvas = new OffscreenCanvas(targetW, targetH);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const fingerprint = computeVisualFingerprintFromCanvas(canvas);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
    const dataUrl = await blobToDataUrl(blob);
    const base64NoPrefix = dataUrl.split(',')[1] || '';
    const resizedBytes = Math.round((base64NoPrefix.length * 3) / 4);
    const ratio = origW / Math.max(1, origH);
    const aspect = ratio > 1.15 ? 'landscape' : ratio < 0.87 ? 'portrait' : 'square';

    const photo = {
      id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      dataUrl,
      base64NoPrefix,
      originalBytes: file.size,
      resizedBytes,
      width: targetW,
      height: targetH,
      aspect,
      fingerprint,
      exifTime,
      filenameSeq,
      lastModified: file.lastModified || Date.now(),
      status: 'pending',
      latencyMs: null,
      answers: null,
      error: null,
    };

    self.postMessage({ id, ok: true, photo });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || 'Resize failed' });
  }
};
