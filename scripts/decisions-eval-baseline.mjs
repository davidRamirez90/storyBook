import { pins } from './fixtures/staged-wedding-eval.mjs';

export const rule =
  'Sort by ascending EXIF time then filename sequence. Reserve both pins. Fill the remaining on-device photo budget with evenly spaced ranks among nonpins including endpoints (round to nearest, midpoint for one). Restore chronological order and fill on-device layout slots in order. Use on-device chapter boundaries for grouping only. No quality filter, deduplication or critic.';

export function chronological(files, layouts) {
  const ordered = [...files].sort((a, b) => a.exifTime - b.exifTime || a.filenameSeq - b.filenameSeq);
  const rest = ordered.filter((p) => !pins.includes(p.name));
  const n = layouts.reduce((sum, p) => sum + p.photos.length, 0) - pins.length;
  const keep = new Set(pins);
  for (let i = 0; i < n; i++)
    keep.add(rest[Math.round((rest.length - 1) * (n === 1 ? 0.5 : i / (n - 1)))].name);
  const names = ordered.map((p) => p.name).filter((name) => keep.has(name));
  return layouts.map(({ design, photos, chapter }) => ({
    chapter,
    design,
    photos: names.splice(0, photos.length),
  }));
}
