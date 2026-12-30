export type SurfaceId = 'front' | 'back' | 'sleeveRight' | 'sleeveLeft';

export type SlotTab = 'front' | 'back';

export type CameraPresetId = 'front' | 'back' | 'sleeveRight' | 'sleeveLeft' | 'orbit';

export type LogoTintMode = 'original' | 'white' | 'dark';

export type ExportMode = 'current' | 'front' | 'back' | 'board';

export type UniformCategory = 'treino' | 'jogo';

export type UniformRole = 'atleta' | 'goleiro' | 'ct';

export type UniformId =
  | 'treino-atleta'
  | 'treino-goleiro'
  | 'treino-ct'
  | 'jogo-atleta'
  | 'jogo-goleiro'
  | 'jogo-ct';

export interface UniformDefinition {
  id: UniformId;
  category: UniformCategory;
  role: UniformRole;
  name: string;
  shortRole: string;
  categoryLabel: string;
  subtitle: string;
  hasNumber: boolean;
  /** True if upper chest is bright/light so marks & cutouts use dark ink there. */
  lightUpper: boolean;
  /** True if lower torso is bright/light so marks & cutouts use dark ink there. */
  lightLower: boolean;
  /** Base design pattern style. */
  pattern: 'brush' | 'match-home' | 'match-gk' | 'match-ct';
  /** Swatch preview color for UI selectors. */
  swatchPrimary: string;
  swatchSecondary: string;
  swatchAccent: string;
  colors: {
    upperTop: string;
    upperBottom: string;
    lowerTop: string;
    lowerBottom: string;
    accent: string;
    accentSecondary: string;
    collarBase: string;
    collarTrim: string;
    cuffBase: string;
    cuffStripe: string;
    hemColor: string;
    innerColor: string;
    shoulderBridge: string;
    upperInk: string;
    lowerInk: string;
    upperGuide: string;
    lowerGuide: string;
  };
}

export interface SponsorSlot {
  id: string;
  label: string;
  shortLabel: string;
  surface: SurfaceId;
  tab: SlotTab;
  cameraPreset: CameraPresetId;
  /** Normalized coordinates (0..1) on the target surface canvas (top-left origin). */
  rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  /** Relative visual prominence hint for the cutout frame & placeholder label. */
  tier: 'master' | 'primary' | 'secondary' | 'compact';
  /** Approximate reference size label shown subtly inside the editor. */
  sizeHint: string;
  /** Default reference sponsorship value in BRL (R$). */
  price: number;
  /** Recommended default tint when an image is uploaded. */
  defaultTint?: LogoTintMode;
}

export interface UploadedLogo {
  id: string;
  name: string;
  imageDataUrl: string;
  createdAt: number;
}

export interface SlotCustomization {
  /** Reference to an item in `logoLibrary` (preferred for deduplicated storage). */
  logoId?: string;
  /** Legacy or inline image data URL (kept optional for backward compatibility). */
  imageDataUrl: string;
  fileName: string;
  scale: number; // 0.5 to 1.8
  offsetX: number; // -0.35 to 0.35
  offsetY: number; // -0.35 to 0.35
  tintMode: LogoTintMode;
}

export type CustomizationsMap = Record<string, SlotCustomization>;
export type PriceOverridesMap = Record<string, number>;

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}
