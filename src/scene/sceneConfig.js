import * as THREE from 'three';

export const ZONE_COUNT = 6;

export const ZONE_T = [0.0, 0.2, 0.4, 0.6, 0.8, 1.0];

export const ZONE_LABELS = [
  '01 Widmung',
  '02 Geschichte',
  '03 Fotos',
  '04 Auswahl',
  '05 Einband',
  '06 Buch',
];

/**
 * Spacious 3.8m x 2.1m artisan workbench island coordinates.
 * Camera zones are tuned for iPad Mini landscape (1133x744, ~3:2 aspect) as well as desktop 16:9:
 * because the compact frosted-glass card sits at bottom-left (~28% width), each camera target
 * is shifted slightly LEFT of the hero object so the active prop sits dead-center in the
 * unobstructed right 72% of the viewport — never hidden behind the card and never off-edge.
 */
export const TABLE_LAYOUT = {
  openBookPos: [-1.08, 0.002, 0.14],
  openBookRotY: 0.08,
  photoStackPos: [0.08, 0.003, -0.34],
  triageCenter: [0.08, 0.004, -0.14],
  boundBookPos: [1.18, 0.002, 0.22],
  boundBookRotY: -0.20,
};

export const CAMERA_ZONES = [
  {
    id: 0,
    key: 'dedication',
    label: '01 Widmung',
    // Focuses on open book right dedication page, shifted right of bottom-left UI card
    position: [-1.14, 0.56, 0.68],
    target: [-1.16, 0.02, 0.13],
    fov: 35,
    bokehScale: 0.65,
  },
  {
    id: 1,
    key: 'story',
    label: '02 Geschichte',
    // Frames BOTH open pages cleanly to the right of the bottom-left card on iPad Mini 3:2
    position: [-1.26, 0.68, 0.64],
    target: [-1.24, 0.02, 0.14],
    fov: 38,
    bokehScale: 0.55,
  },
  {
    id: 2,
    key: 'upload',
    label: '03 Fotos',
    // Frames the thick fanned photo stack dead-center between the bottom-left card & right nav rail
    position: [0.08, 0.56, 0.22],
    target: [0.05, 0.03, -0.34],
    fov: 38,
    bokehScale: 0.65,
  },
  {
    id: 3,
    key: 'triage',
    label: '04 Auswahl',
    // Overhead crane framing the entire 5x4 triage grid cleanly right of the bottom-left card
    position: [-0.14, 1.38, 0.54],
    target: [-0.12, 0.01, -0.12],
    fov: 40,
    bokehScale: 0.3,
  },
  {
    id: 4,
    key: 'cover',
    label: '05 Einband',
    // Frames BOTH the full bound hardcover book (aspect ratio + foil) AND tactile swatches together!
    position: [0.96, 0.56, 0.84],
    target: [1.02, 0.03, 0.22],
    fov: 38,
    bokehScale: 0.5,
  },
  {
    id: 5,
    key: 'final',
    label: '06 Buch',
    // Serene 3/4 hero view with full bound book cleanly inside viewport & clear of right nav rail
    position: [1.14, 0.48, 0.88],
    target: [1.11, 0.03, 0.22],
    fov: 34,
    bokehScale: 0.75,
  },
];

export const FOIL_FINISHES = [
  {
    id: 'gold',
    label: 'Goldprägung',
    color: '#F0CF7A',
    emissiveTint: '#594212',
    swatchBg: 'linear-gradient(135deg, #F6E0A2 0%, #C59B48 55%, #E7CA7E 100%)',
    metalness: 0.9,
    roughness: 0.18,
    isBlind: false,
  },
  {
    id: 'silver',
    label: 'Silberprägung',
    color: '#E8EEF5',
    emissiveTint: '#363E47',
    swatchBg: 'linear-gradient(135deg, #F6F8FB 0%, #AEB6C0 55%, #E4E8EE 100%)',
    metalness: 0.92,
    roughness: 0.16,
    isBlind: false,
  },
  {
    id: 'blind',
    label: 'Blindprägung',
    color: null,
    emissiveTint: '#000000',
    swatchBg: 'linear-gradient(135deg, #CFC9BE 0%, #A9A196 100%)',
    metalness: 0.02,
    roughness: 0.96,
    isBlind: true,
  },
];

export const BOOK_BINDINGS = [
  {
    id: 'terracotta',
    name: 'Terrakotta-Leinen',
    subtitle: 'Handgewebtes Buchleinen & warme Prägung',
    format: 'portrait',
    formatLabel: 'Klassisch 4:5',
    closedW: 340,
    closedH: 425,
    spreadRatio: 1.6,
    coverBg: '#B4563F',
    coverText: '#F5E4C8',
    spine: '#96422E',
    trim: '#E8CFA2',
    muted: '#E8C5B8',
    buttonBg: '#9E4732',
    buttonText: '#FAF6F0',
    clothOpacity: 0.42,
    roughness: 0.86,
    bookWidth3D: 0.23,
    bookHeight3D: 0.29,
  },
  {
    id: 'forest',
    name: 'Waldgrün-Leinen',
    subtitle: 'Tiefes Ateliergrün & klassische Serifen',
    format: 'portrait',
    formatLabel: 'Klassisch 4:5',
    closedW: 340,
    closedH: 425,
    spreadRatio: 1.6,
    coverBg: '#3D5647',
    coverText: '#F1E6D2',
    spine: '#2E4337',
    trim: '#DFCFAF',
    muted: '#C0CFC6',
    buttonBg: '#31473A',
    buttonText: '#F8F5EE',
    clothOpacity: 0.4,
    roughness: 0.88,
    bookWidth3D: 0.23,
    bookHeight3D: 0.29,
  },
  {
    id: 'ivory',
    name: 'Elfenbein-Tafel',
    subtitle: 'Zentrierte Serifen & matte Bildtafel',
    format: 'portrait',
    formatLabel: 'Klassisch 4:5',
    closedW: 340,
    closedH: 425,
    spreadRatio: 1.6,
    coverBg: '#E6E1D6',
    coverText: '#23201D',
    spine: '#D5CEC0',
    trim: '#8A837A',
    muted: '#6E685F',
    buttonBg: '#23201D',
    buttonText: '#FAF8F4',
    clothOpacity: 0.28,
    roughness: 0.84,
    bookWidth3D: 0.23,
    bookHeight3D: 0.29,
  },
  {
    id: 'vermilion',
    name: 'Zinnober-Fenster',
    subtitle: 'Geprägtes Sichtfenster & poetische Serifen',
    format: 'square',
    formatLabel: 'Quadrat 1:1',
    closedW: 380,
    closedH: 380,
    spreadRatio: 2.0,
    coverBg: '#D85E3E',
    coverText: '#FAF4EA',
    spine: '#B9482C',
    trim: '#F5DEC9',
    muted: '#F3D2C4',
    buttonBg: '#C44E30',
    buttonText: '#FAF4EA',
    clothOpacity: 0.44,
    roughness: 0.85,
    bookWidth3D: 0.28,
    bookHeight3D: 0.28,
  },
  {
    id: 'index',
    name: 'Espresso-Index',
    subtitle: 'Kapitelverzeichnis & Bildtafel unten links',
    format: 'tall',
    formatLabel: 'Hochformat 3:4',
    closedW: 318,
    closedH: 424,
    spreadRatio: 1.5,
    coverBg: '#4A4440',
    coverText: '#E2D8C8',
    spine: '#393430',
    trim: '#DCE7F1',
    muted: '#9FB2C4',
    buttonBg: '#4A4440',
    buttonText: '#EDF3F8',
    clothOpacity: 0.34,
    roughness: 0.87,
    bookWidth3D: 0.20,
    bookHeight3D: 0.30,
  },
  {
    id: 'cobalt',
    name: 'Archivblau',
    subtitle: 'Passepartout-Rahmen & feine Grotesk',
    format: 'portrait',
    formatLabel: 'Klassisch 4:5',
    closedW: 340,
    closedH: 425,
    spreadRatio: 1.6,
    coverBg: '#4A72B8',
    coverText: '#F5F3EC',
    spine: '#395C9B',
    trim: '#F2EFE6',
    muted: '#D5E1F5',
    buttonBg: '#3E64A8',
    buttonText: '#F5F3EC',
    clothOpacity: 0.32,
    roughness: 0.85,
    bookWidth3D: 0.23,
    bookHeight3D: 0.29,
  },
  {
    id: 'coastal',
    name: 'Himmels-Atelier',
    subtitle: 'Kalligrafie & obere Bildtafel',
    format: 'tall',
    formatLabel: 'Hochformat 3:4',
    closedW: 318,
    closedH: 424,
    spreadRatio: 1.5,
    coverBg: '#B7CFE0',
    coverText: '#2A4A7A',
    spine: '#9EB9CE',
    trim: '#2A4A7A',
    muted: '#4C6D9B',
    buttonBg: '#2A4A7A',
    buttonText: '#F4F8FC',
    clothOpacity: 0.30,
    roughness: 0.83,
    bookWidth3D: 0.20,
    bookHeight3D: 0.30,
  },
];

export function buildCameraSplines() {
  const posPoints = CAMERA_ZONES.map((z) => new THREE.Vector3(...z.position));
  const targetPoints = CAMERA_ZONES.map((z) => new THREE.Vector3(...z.target));
  return {
    posCurve: new THREE.CatmullRomCurve3(posPoints, false, 'centripetal', 0.45),
    targetCurve: new THREE.CatmullRomCurve3(targetPoints, false, 'centripetal', 0.45),
  };
}

export function sampleZoneScalar(u, key) {
  const scaled = Math.max(0, Math.min(1, u)) * (CAMERA_ZONES.length - 1);
  const idx0 = Math.floor(scaled);
  const idx1 = Math.min(CAMERA_ZONES.length - 1, idx0 + 1);
  const frac = scaled - idx0;
  const smooth = frac * frac * (3 - 2 * frac);
  return CAMERA_ZONES[idx0][key] + (CAMERA_ZONES[idx1][key] - CAMERA_ZONES[idx0][key]) * smooth;
}
