import { assertNoPersonalData, generateSyntheticWeddingCollection } from '../../../scripts/fixtures/synthetic-wedding.mjs';

export const wedding = generateSyntheticWeddingCollection({ size: 20, seed: 6 });
assertNoPersonalData(wedding);

// Render the seeded 12x12 fingerprints, including LOT-6's duplicate and burst.
export async function weddingFiles(page) {
  const inputs = wedding.photos.map(({ name, width, height, fingerprint }) =>
    ({ name, width: width / 10, height: height / 10, rgb: Array.from(fingerprint.vec) }));
  const files = await page.evaluate(images => images.map(({ name, width, height, rgb }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    for (let i = 0; i < 144; i++) {
      const channels = rgb.slice(i * 3, i * 3 + 3).map(v => Math.round(v * 255));
      ctx.fillStyle = 'rgb(' + channels.join(',') + ')';
      ctx.fillRect(Math.floor(i % 12 * width / 12), Math.floor(i / 12) * 10, Math.ceil(width / 12), 10);
    }
    return { name, jpeg: canvas.toDataURL('image/jpeg', 0.95).split(',')[1] };
  }), inputs);
  return files.map(({ name, jpeg }) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') }));
}
