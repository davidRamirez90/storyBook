import { pool } from '../../../scripts/fixtures/staged-wedding-eval.mjs';

// JPEG APP1 with a single big-endian TIFF DateTime entry at offset 26.
function dated(jpeg, minute) {
  const stamp =
    '2024:06:01 ' + (16 + Math.floor(minute / 60)) + ':' + String(minute % 60).padStart(2, '0') + ':00\0';
  return Buffer.concat([
    jpeg.subarray(0, 2),
    Buffer.from('ffe100364578696600004d4d002a00000008000101320002000000140000001a00000000', 'hex'),
    Buffer.from(stamp),
    jpeg.subarray(2),
  ]);
}

export async function weddingFiles(page) {
  const images = await page.evaluate(
    (frames) =>
      frames.map(({ scene }, i) => {
        const canvas = document.createElement('canvas');
        canvas.width = 720;
        canvas.height = 480;
        const c = canvas.getContext('2d');
        const ink = '#232235',
          ivory = '#fff9e6',
          gold = '#ffcb57',
          rose = '#cb4464';
        function path(color, ...points) {
          c.beginPath();
          for (const [x, y] of points) c.lineTo(x, y);
          c.fillStyle = color;
          c.fill();
        }
        function disk(x, y, r, color) {
          c.fillStyle = color;
          c.beginPath();
          c.arc(x, y, r, 0, Math.PI * 2);
          c.fill();
        }
        function line(x, y, a, b, w, color) {
          c.strokeStyle = color;
          c.lineWidth = w;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(a, b);
          c.stroke();
        }
        function flower(x, y, r) {
          for (let k = 0; k < 6; k++) disk(x + r * Math.cos(k * 1.047), y + r * Math.sin(k * 1.047), r, rose);
          disk(x, y, r * 0.7, gold);
        }
        function guest(x, y, dress, lean = 0) {
          c.save();
          c.translate(x, y);
          c.rotate(lean);
          disk(0, -38, 39, ink);
          disk(0, -26, 31, '#cf865c');
          for (const a of [-1, 1]) {
            disk(11 * a, -28, 3, ink);
            line(a * 18, 140, a * 32, 224, 16, ink);
            line(a * 28, 20, a * 71, lean ? -63 : 76, 14, '#cf865c');
          }
          path(
            dress,
            [-33, 6],
            [33, 6],
            [dress === ivory ? 105 : 45, 181],
            [dress === ivory ? -105 : -45, 181],
          );
          if (dress === ink) path(ivory, [-17, 6], [17, 6], [0, 57]);
          else flower(0, 28, 8);
          c.restore();
        }
        const sky = [
          '#eacfa4',
          '#773853',
          '#773853',
          '#8fcfd5',
          '#acc58a',
          '#acc58a',
          '#acc58a',
          '#deb2af',
          '#81b7b0',
          '#d89a54',
          '#864359',
          '#946239',
          '#493254',
          '#ff7640',
          '#22214d',
          '#542353',
          '#142341',
          '#201625',
        ][i];
        c.fillStyle = sky;
        c.fillRect(0, 0, 720, 480);
        if (scene === 'blur') c.filter = 'blur(14px)';
        if (scene === 'rings') {
          for (const x of [295, 425]) {
            disk(x, 240, 111, gold);
            disk(x, 240, 94, sky);
          }
          path(ivory, [360, 117], [401, 83], [449, 83], [490, 117], [425, 160]);
          flower(137, 364, 42);
        } else if (scene === 'bouquet') {
          for (let k = 0; k < 13; k++) {
            const x = 360 + 165 * Math.cos(k * 2.4),
              y = 161 + 104 * Math.sin(k * 2.4);
            line(x, y, 360, 451, 14, '#266548');
            flower(x, y, 38);
          }
          flower(360, 165, 52);
          line(309, 365, 411, 365, 26, ivory);
        } else {
          path(i >= 14 ? '#954668' : '#795344', [0, 330], [720, 330], [720, 480], [0, 480]);
          if (i <= 6) {
            for (const x of [138, 582]) line(x, 72, x, 398, 21, ivory);
            line(138, 72, 582, 72, 24, ivory);
            for (let x = 138; x <= 582; x += 37) flower(x, 72, 14);
          }
          if (i === 8 || i === 13) disk(535, 215, 112, gold);
          if (i >= 9)
            for (let x = 0; x < 720; x += 36) {
              const y = 95 - ((x - 360) / 48) ** 2;
              line(x, y, x + 36, 95 - ((x - 324) / 48) ** 2, 3, ink);
              disk(x, y + 6, 9, ivory);
            }
          if (i >= 9 && i <= 12) {
            for (const x of [104, 250, 476, 611]) guest(x, 216, x === 250 ? ivory : ink);
            if (scene === 'speech') {
              guest(523, 147, rose);
              line(451, 227, 491, 139, 12, ink);
              disk(491, 139, 15, '#92909e');
              path(ivory, [565, 166], [625, 156], [633, 234], [573, 244]);
              for (let y = 185; y < 225; y += 12) line(579, y, 615, y - 6, 3, ink);
            } else if (scene !== 'dinner') {
              guest(334, 139, rose, 0.12);
              line(412, 77, 412, 39, 5, ivory);
              path(gold, [392, 19], [432, 19], [412, 56]);
            }
            path(ivory, [30, 308], [690, 308], [720, 463], [0, 463]);
            for (let x = 82; x < 720; x += 112) {
              disk(x, 385, 36, '#ceb7a6');
              line(x, 337, x, 271, 14, gold);
              disk(x, 261, 8, '#ff7638');
            }
          } else if (i !== 3 && i !== 14) {
            if (i === 7 || i === 17) {
              c.translate(-180, -104);
              c.scale(1.5, 1.5);
            }
            guest(i === 8 ? 189 : 270, 201, ivory, i >= 15 ? (i - 14) * 0.19 : 0);
            guest(431, 201, ink, i >= 15 ? -0.25 : 0);
            if (scene === 'vows') {
              const y = 242 + (i - 4) * 6;
              line(288, 221, 342, y, 15, '#cf865c');
              line(413, 221, 357, y, 15, '#cf865c');
              disk(350, y, 9, gold);
              path(ivory, [319, y - 59], [361, y - 51], [352, y - 6], [310, y - 14]);
              for (let k = 0; k < 3; k++) line(326, y - 47 + k * 9, 349, y - 42 + k * 9, 2, ink);
            }
            if (scene === 'portrait') flower(343, 265, 24);
          }
        }
        return canvas.toDataURL('image/jpeg', 0.91).split(',')[1];
      }),
    pool,
  );
  return pool.map(({ name, minute }, i) => ({
    name,
    mimeType: 'image/jpeg',
    buffer: dated(Buffer.from(images[i], 'base64'), minute),
  }));
}
