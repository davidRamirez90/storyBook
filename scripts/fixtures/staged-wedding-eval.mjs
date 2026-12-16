import { assertNoPersonalData } from './synthetic-wedding.mjs';

export const title = 'Under the Lights';
export const brief =
  'Start with the flowers and rings, give the vows and speeches real space, and close on the dance floor under string lights.';
export const length = 10;
export const pool = [
  'bouquet',
  'rings',
  'rings',
  'arch',
  'vows',
  'vows',
  'vows',
  'portrait',
  'walk',
  'dinner',
  'toast',
  'blur',
  'speech',
  'sunset',
  'lights',
  'dance',
  'spin',
  'finale',
].map((scene, i) => ({
  scene,
  name: 'syn_55_' + String(i * 10).padStart(3, '0') + '.jpg',
  minute: i === 2 ? 10 : i === 5 || i === 6 ? 36 + i : i * 10,
}));
assertNoPersonalData(pool);
export const pins = [pool[4].name, pool[12].name];
