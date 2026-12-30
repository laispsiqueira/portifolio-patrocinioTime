import type { CameraPreset, CameraPresetId, SponsorSlot } from '../types/jersey';

/**
 * 20 sponsor cutout spaces accurately mapped from the São José Futsal
 * "Atleta de Linha" uniform reference (9 front/sleeves + 11 back).
 *
 * Canvas convention:
 *  - x: 0 (left edge from viewer looking straight at the surface) -> 1 (right edge)
 *  - y: 0 (top edge near collar/shoulder) -> 1 (bottom edge near hem/cuff)
 */
export const SPONSOR_SLOTS: SponsorSlot[] = [
  // ── FRENTE & MANGAS (9 cotas) ─────────────────────────────────────────────
  {
    id: 'front-shoulder-right',
    label: 'Ombro Direito (Clavícula)',
    shortLabel: 'Ombro Dir.',
    surface: 'front',
    tab: 'front',
    cameraPreset: 'front',
    rect: { x: 0.215, y: 0.145, width: 0.20, height: 0.068 },
    tier: 'compact',
    sizeHint: 'Horizontal · Clavícula direita',
    price: 15000,
    defaultTint: 'original',
  },
  {
    id: 'front-shoulder-left',
    label: 'Ombro Esquerdo (Clavícula)',
    shortLabel: 'Ombro Esq.',
    surface: 'front',
    tab: 'front',
    cameraPreset: 'front',
    rect: { x: 0.585, y: 0.145, width: 0.20, height: 0.068 },
    tier: 'compact',
    sizeHint: 'Horizontal · Clavícula esquerda',
    price: 15000,
    defaultTint: 'original',
  },
  {
    id: 'front-chest-right',
    label: 'Peito Direito',
    shortLabel: 'Peito Dir.',
    surface: 'front',
    tab: 'front',
    cameraPreset: 'front',
    rect: { x: 0.215, y: 0.252, width: 0.215, height: 0.092 },
    tier: 'secondary',
    sizeHint: 'Médio · Acima do Master',
    price: 28000,
    defaultTint: 'original',
  },
  {
    id: 'sleeve-right',
    label: 'Manga Direita',
    shortLabel: 'Manga Dir.',
    surface: 'sleeveRight',
    tab: 'front',
    cameraPreset: 'sleeveRight',
    rect: { x: 0.22, y: 0.42, width: 0.56, height: 0.24 },
    tier: 'secondary',
    sizeHint: 'Lateral · Braço direito',
    price: 24000,
    defaultTint: 'original',
  },
  {
    id: 'sleeve-left',
    label: 'Manga Esquerda',
    shortLabel: 'Manga Esq.',
    surface: 'sleeveLeft',
    tab: 'front',
    cameraPreset: 'sleeveLeft',
    rect: { x: 0.22, y: 0.42, width: 0.56, height: 0.24 },
    tier: 'secondary',
    sizeHint: 'Lateral · Braço esquerdo',
    price: 24000,
    defaultTint: 'original',
  },
  {
    id: 'front-master',
    label: 'Peito Master (Central)',
    shortLabel: 'Master',
    surface: 'front',
    tab: 'front',
    cameraPreset: 'front',
    rect: { x: 0.17, y: 0.405, width: 0.66, height: 0.125 },
    tier: 'master',
    sizeHint: 'Cota nobre · Destaque principal',
    price: 120000,
    defaultTint: 'original',
  },
  {
    id: 'front-belly-1',
    label: 'Faixa Frontal 1',
    shortLabel: 'Frontal 1',
    surface: 'front',
    tab: 'front',
    cameraPreset: 'front',
    rect: { x: 0.21, y: 0.556, width: 0.58, height: 0.072 },
    tier: 'primary',
    sizeHint: 'Horizontal · Abaixo do Master',
    price: 45000,
    defaultTint: 'original',
  },
  {
    id: 'front-belly-2',
    label: 'Faixa Frontal 2',
    shortLabel: 'Frontal 2',
    surface: 'front',
    tab: 'front',
    cameraPreset: 'front',
    rect: { x: 0.22, y: 0.652, width: 0.56, height: 0.078 },
    tier: 'primary',
    sizeHint: 'Horizontal · Centro inferior',
    price: 38000,
    defaultTint: 'original',
  },
  {
    id: 'front-hem',
    label: 'Barra Frontal Inferior',
    shortLabel: 'Barra Frente',
    surface: 'front',
    tab: 'front',
    cameraPreset: 'front',
    rect: { x: 0.30, y: 0.758, width: 0.46, height: 0.088 },
    tier: 'secondary',
    sizeHint: 'Inferior · Ao lado do número',
    price: 18000,
    defaultTint: 'original',
  },

  // ── COSTAS (11 cotas verticais, topo até a barra) ─────────────────────────
  {
    id: 'back-1',
    label: 'Costas Superior (Trapézio)',
    shortLabel: 'Costas 1',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.20, y: 0.118, width: 0.60, height: 0.070 },
    tier: 'primary',
    sizeHint: 'Topo · Abaixo da gola',
    price: 32000,
    defaultTint: 'original',
  },
  {
    id: 'back-2',
    label: 'Costas 2',
    shortLabel: 'Costas 2',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.28, y: 0.202, width: 0.44, height: 0.056 },
    tier: 'secondary',
    sizeHint: 'Horizontal · Costas alta',
    price: 20000,
    defaultTint: 'original',
  },
  {
    id: 'back-3',
    label: 'Costas 3',
    shortLabel: 'Costas 3',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.33, y: 0.272, width: 0.34, height: 0.086 },
    tier: 'primary',
    sizeHint: 'Destaque · Região dos ombros',
    price: 26000,
    defaultTint: 'original',
  },
  {
    id: 'back-4',
    label: 'Costas 4',
    shortLabel: 'Costas 4',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.32, y: 0.372, width: 0.36, height: 0.062 },
    tier: 'secondary',
    sizeHint: 'Central · Costas média-alta',
    price: 16000,
    defaultTint: 'original',
  },
  {
    id: 'back-5',
    label: 'Costas 5',
    shortLabel: 'Costas 5',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.33, y: 0.448, width: 0.34, height: 0.056 },
    tier: 'compact',
    sizeHint: 'Central · Costas média',
    price: 12000,
    defaultTint: 'original',
  },
  {
    id: 'back-6',
    label: 'Costas 6',
    shortLabel: 'Costas 6',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.33, y: 0.518, width: 0.34, height: 0.062 },
    tier: 'compact',
    sizeHint: 'Central · Costas média',
    price: 12000,
    defaultTint: 'original',
  },
  {
    id: 'back-7',
    label: 'Costas 7',
    shortLabel: 'Costas 7',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.30, y: 0.594, width: 0.40, height: 0.050 },
    tier: 'compact',
    sizeHint: 'Horizontal · Faixa inferior',
    price: 10000,
    defaultTint: 'original',
  },
  {
    id: 'back-8',
    label: 'Costas 8',
    shortLabel: 'Costas 8',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.30, y: 0.656, width: 0.40, height: 0.044 },
    tier: 'compact',
    sizeHint: 'Horizontal · Faixa inferior',
    price: 10000,
    defaultTint: 'original',
  },
  {
    id: 'back-9',
    label: 'Costas 9',
    shortLabel: 'Costas 9',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.31, y: 0.713, width: 0.38, height: 0.056 },
    tier: 'compact',
    sizeHint: 'Central · Lombar superior',
    price: 10000,
    defaultTint: 'original',
  },
  {
    id: 'back-10',
    label: 'Costas 10',
    shortLabel: 'Costas 10',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.32, y: 0.782, width: 0.36, height: 0.046 },
    tier: 'compact',
    sizeHint: 'Horizontal · Lombar',
    price: 8000,
    defaultTint: 'original',
  },
  {
    id: 'back-11',
    label: 'Barra Traseira',
    shortLabel: 'Barra Costas',
    surface: 'back',
    tab: 'back',
    cameraPreset: 'back',
    rect: { x: 0.30, y: 0.842, width: 0.40, height: 0.068 },
    tier: 'secondary',
    sizeHint: 'Base · Institucional / Apoio',
    price: 14000,
    defaultTint: 'original',
  },
];

export const FRONT_SLOTS = SPONSOR_SLOTS.filter((s) => s.tab === 'front');
export const BACK_SLOTS = SPONSOR_SLOTS.filter((s) => s.tab === 'back');

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

export function formatBRL(value: number): string {
  return brlFormatter.format(Math.max(0, Math.round(value)));
}

/** Compact price label for tight dashed cutouts on the 3D/2D jersey canvas. */
export function formatBRLShort(value: number): string {
  const safe = Math.max(0, value);
  if (safe >= 1000) {
    const thousands = safe / 1000;
    const formatted = Number.isInteger(thousands)
      ? thousands.toString()
      : thousands.toFixed(1).replace('.', ',');
    return `R$ ${formatted} mil`;
  }
  return formatBRL(safe);
}

export function getSlotPrice(
  slot: SponsorSlot,
  overrides?: Record<string, number>
): number {
  const override = overrides?.[slot.id];
  return typeof override === 'number' && Number.isFinite(override) && override >= 0
    ? override
    : slot.price;
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  front: {
    id: 'front',
    label: 'Frente',
    position: [0, 0.10, 4.75],
    target: [0, -0.26, 0],
  },
  back: {
    id: 'back',
    label: 'Costas',
    position: [0, 0.10, -4.75],
    target: [0, -0.26, 0],
  },
  sleeveRight: {
    id: 'sleeveRight',
    label: 'Manga Dir.',
    position: [-2.65, 0.78, 0.72],
    target: [-0.62, 0.38, 0],
  },
  sleeveLeft: {
    id: 'sleeveLeft',
    label: 'Manga Esq.',
    position: [2.65, 0.78, 0.72],
    target: [0.62, 0.38, 0],
  },
  orbit: {
    id: 'orbit',
    label: '360°',
    position: [2.95, 0.42, 3.85],
    target: [0, -0.24, 0],
  },
};

export function findSlotAtNormalizedUV(
  surface: SponsorSlot['surface'],
  nx: number,
  ny: number
): SponsorSlot | null {
  const candidates = SPONSOR_SLOTS.filter((s) => s.surface === surface);
  for (const slot of candidates) {
    const { x, y, width, height } = slot.rect;
    // Slight padding (+0.006) makes clicking compact back slots effortless in 3D.
    const pad = 0.006;
    if (
      nx >= x - pad &&
      nx <= x + width + pad &&
      ny >= y - pad &&
      ny <= y + height + pad
    ) {
      return slot;
    }
  }
  return null;
}
