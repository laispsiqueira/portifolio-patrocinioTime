import { SPONSOR_SLOTS, formatBRL, formatBRLShort, getSlotPrice } from '../data/sponsorSlots';
import type {
  CustomizationsMap,
  LogoTintMode,
  PriceOverridesMap,
  SponsorSlot,
  SurfaceId,
  UniformDefinition,
} from '../types/jersey';

export const TORSO_TEX_WIDTH = 1024;
export const TORSO_TEX_HEIGHT = 1280;
export const SLEEVE_TEX_WIDTH = 640;
export const SLEEVE_TEX_HEIGHT = 512;

/** Deterministic pseudo-random helper so brush spikes look identical every redraw. */
function seededRandom(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Draws the classic curved athletic flank stripes along the left & right edges of the torso.
 */
function drawCurvedFlankStripes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  primaryColor: string,
  edgeShadow: string,
  slim = false
) {
  const drawSide = (mirror: boolean) => {
    ctx.save();
    if (mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    const outer = slim ? 0.048 : 0.082;
    const topStart = slim ? 0.24 : 0.28;

    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(w * 0.018, h * topStart);
    ctx.bezierCurveTo(w * 0.082, h * 0.46, w * 0.095, h * 0.72, w * 0.032, h * 0.995);
    ctx.lineTo(w * outer, h * 0.995);
    ctx.bezierCurveTo(
      w * (outer + 0.05),
      h * 0.72,
      w * (outer + 0.03),
      h * 0.45,
      w * 0.034,
      h * topStart
    );
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = edgeShadow;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(w * outer, h * 0.995);
    ctx.bezierCurveTo(
      w * (outer + 0.05),
      h * 0.72,
      w * (outer + 0.03),
      h * 0.45,
      w * 0.034,
      h * topStart
    );
    ctx.stroke();
    ctx.restore();
  };

  drawSide(false);
  drawSide(true);
}

/**
 * Draws subtle shading depth and bottom stitched hem line across any jersey canvas.
 */
function drawFabricFinishOverlays(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isLightBase: boolean
) {
  const depthGrad = ctx.createLinearGradient(0, 0, w, 0);
  const edgeShade = isLightBase ? 'rgba(15, 23, 42, 0.09)' : 'rgba(0, 0, 18, 0.16)';
  const centerGlow = isLightBase ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.03)';
  depthGrad.addColorStop(0, edgeShade);
  depthGrad.addColorStop(0.15, 'rgba(0,0,0,0)');
  depthGrad.addColorStop(0.5, centerGlow);
  depthGrad.addColorStop(0.85, 'rgba(0,0,0,0)');
  depthGrad.addColorStop(1, edgeShade);
  ctx.fillStyle = depthGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle stitched hem seam near bottom
  ctx.strokeStyle = isLightBase ? 'rgba(15, 23, 42, 0.10)' : 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.955);
  ctx.lineTo(w, h * 0.955);
  ctx.stroke();
  ctx.setLineDash([]);
}

/**
 * PATTERN 1: Signature spiky vertical brush / soundwave gradient (Treino: Atleta, Goleiro, C.T.)
 */
function drawBrushUniformBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  side: 'front' | 'back',
  uniform: UniformDefinition
) {
  const { colors } = uniform;

  // Lower base gradient
  const lowerGrad = ctx.createLinearGradient(0, h * 0.3, 0, h);
  lowerGrad.addColorStop(0, colors.lowerTop);
  lowerGrad.addColorStop(1, colors.lowerBottom);
  ctx.fillStyle = lowerGrad;
  ctx.fillRect(0, 0, w, h);

  // Upper block
  const splitY = side === 'front' ? h * 0.415 : h * 0.395;
  const upperGrad = ctx.createLinearGradient(0, 0, 0, splitY + h * 0.06);
  upperGrad.addColorStop(0, colors.upperTop);
  upperGrad.addColorStop(0.75, colors.upperBottom);
  upperGrad.addColorStop(1, colors.upperBottom);
  ctx.fillStyle = upperGrad;
  ctx.fillRect(0, 0, w, splitY);

  // Spiky soundwave brush streaks crossing the split line
  const seedBase = side === 'front' ? 11.4 : 73.9;
  const spikeCount = 260;
  const stepX = w / spikeCount;

  ctx.fillStyle = colors.upperBottom;
  for (let i = 0; i < spikeCount; i++) {
    const r1 = seededRandom(i * 1.37 + seedBase);
    const r2 = seededRandom(i * 2.91 + seedBase + 5.2);
    const r3 = seededRandom(i * 4.13 + seedBase + 19.7);
    const spikeWidth = Math.max(1.5, stepX * (0.45 + r2 * 1.15));
    const waveMod = 0.65 + 0.35 * Math.sin((i / spikeCount) * Math.PI * 5.0 + seedBase);
    const spikeHeight = h * (0.025 + Math.pow(r1, 1.45) * 0.135) * waveMod;
    const x = i * stepX - spikeWidth * 0.25;
    ctx.globalAlpha = 0.55 + r3 * 0.45;
    ctx.beginPath();
    ctx.moveTo(x, splitY - 2);
    ctx.lineTo(x + spikeWidth, splitY - 2);
    ctx.lineTo(x + spikeWidth * 0.5, splitY + spikeHeight);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = colors.lowerTop;
  for (let i = 0; i < spikeCount; i++) {
    const r1 = seededRandom(i * 1.93 + seedBase + 41.3);
    const r2 = seededRandom(i * 3.17 + seedBase + 8.1);
    const spikeWidth = Math.max(1.2, stepX * (0.35 + r2 * 0.85));
    const spikeHeight = h * (0.01 + Math.pow(r1, 2.0) * 0.085);
    const x = i * stepX;
    ctx.globalAlpha = 0.45 + r1 * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, splitY + 3);
    ctx.lineTo(x + spikeWidth, splitY + 3);
    ctx.lineTo(x + spikeWidth * 0.5, splitY - spikeHeight);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Tonal upper vertical streaks
  ctx.fillStyle = uniform.lightUpper ? 'rgba(14, 32, 54, 0.03)' : 'rgba(255, 255, 255, 0.03)';
  for (let i = 0; i < 64; i++) {
    const r = seededRandom(i * 5.1 + seedBase);
    if (r > 0.55) {
      ctx.fillRect((i / 64) * w, 0, 2 + r * 5, splitY + h * 0.05);
    }
  }

  if (side === 'front') {
    drawCurvedFlankStripes(ctx, w, h, colors.accent, 'rgba(10, 14, 48, 0.25)');
  }

  drawFabricFinishOverlays(ctx, w, h, uniform.lightLower);
}

/**
 * PATTERN 2: Official Match Home Jersey (Jogo — Atleta de Linha)
 * Royal blue body with dark navy shoulder yoke, tonal diamond jacquard pattern & crisp gold/white piping.
 */
function drawMatchHomeBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  side: 'front' | 'back',
  uniform: UniformDefinition
) {
  const { colors } = uniform;

  // Deep royal body gradient
  const bodyGrad = ctx.createLinearGradient(0, 0, 0, h);
  bodyGrad.addColorStop(0, colors.upperBottom);
  bodyGrad.addColorStop(0.55, colors.lowerTop);
  bodyGrad.addColorStop(1, colors.lowerBottom);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle tonal geometric diamond jacquard (inspired by São José Futsal crest geometry)
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.042)';
  ctx.lineWidth = 1.5;
  const dw = 64;
  const dh = 88;
  for (let y = -dh; y < h + dh; y += dh) {
    for (let x = -dw; x < w + dw; x += dw) {
      const offsetX = ((y / dh) % 2 === 0 ? 0 : dw * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + offsetX, y);
      ctx.lineTo(x + offsetX + dw * 0.5, y + dh * 0.5);
      ctx.lineTo(x + offsetX, y + dh);
      ctx.lineTo(x + offsetX - dw * 0.5, y + dh * 0.5);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();

  // Dynamic diagonal chevron sheen across upper chest/back
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.032)';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.24);
  ctx.lineTo(w * 0.5, h * 0.36);
  ctx.lineTo(w, h * 0.24);
  ctx.lineTo(w, h * 0.34);
  ctx.lineTo(w * 0.5, h * 0.46);
  ctx.lineTo(0, h * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp dark navy shoulder yoke with thin gold trim
  const yokeY = side === 'front' ? h * 0.145 : h * 0.11;
  ctx.fillStyle = colors.upperTop;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, yokeY + h * 0.03);
  ctx.quadraticCurveTo(w * 0.5, yokeY - h * 0.025, 0, yokeY + h * 0.03);
  ctx.closePath();
  ctx.fill();

  // Golden piping beneath shoulder yoke
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, yokeY + h * 0.03);
  ctx.quadraticCurveTo(w * 0.5, yokeY - h * 0.025, w, yokeY + h * 0.03);
  ctx.stroke();

  if (side === 'front') {
    drawCurvedFlankStripes(ctx, w, h, colors.accent, 'rgba(255, 255, 255, 0.45)', true);
  }

  // Subtle gold bottom hem accent bar
  ctx.fillStyle = colors.accent;
  ctx.fillRect(0, h * 0.968, w, h * 0.012);

  drawFabricFinishOverlays(ctx, w, h, false);
}

/**
 * PATTERN 3: Official Match Goalkeeper Jersey (Jogo — Goleiro)
 * Vibrant golden yellow upper transitioning via angular speed stripes into deep navy lower body.
 */
function drawMatchGkBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  side: 'front' | 'back',
  uniform: UniformDefinition
) {
  const { colors } = uniform;

  // Lower navy body
  const navyGrad = ctx.createLinearGradient(0, h * 0.35, 0, h);
  navyGrad.addColorStop(0, colors.lowerTop);
  navyGrad.addColorStop(1, colors.lowerBottom);
  ctx.fillStyle = navyGrad;
  ctx.fillRect(0, 0, w, h);

  // Upper golden yellow panel with bold athletic chevron cut
  const cutMid = side === 'front' ? h * 0.42 : h * 0.39;
  const goldGrad = ctx.createLinearGradient(0, 0, 0, cutMid + h * 0.05);
  goldGrad.addColorStop(0, colors.upperTop);
  goldGrad.addColorStop(1, colors.upperBottom);
  ctx.fillStyle = goldGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, cutMid - h * 0.06);
  ctx.lineTo(w * 0.5, cutMid + h * 0.045);
  ctx.lineTo(0, cutMid - h * 0.06);
  ctx.closePath();
  ctx.fill();

  // Secondary crisp white & navy speed slash below the gold chevron
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(0, cutMid - h * 0.03);
  ctx.lineTo(w * 0.5, cutMid + h * 0.075);
  ctx.lineTo(w, cutMid - h * 0.03);
  ctx.lineTo(w, cutMid - h * 0.01);
  ctx.lineTo(w * 0.5, cutMid + h * 0.095);
  ctx.lineTo(0, cutMid - h * 0.01);
  ctx.closePath();
  ctx.fill();

  // Subtle tonal angular stripes on upper gold torso
  ctx.fillStyle = 'rgba(14, 21, 56, 0.04)';
  for (let i = 0; i < 6; i++) {
    const sy = i * 68;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(w, sy - 60);
    ctx.lineTo(w, sy - 32);
    ctx.lineTo(0, sy + 28);
    ctx.closePath();
    ctx.fill();
  }

  if (side === 'front') {
    drawCurvedFlankStripes(ctx, w, h, colors.upperBottom, 'rgba(255,255,255,0.2)', true);
  }

  // Gold bottom trim bar
  ctx.fillStyle = colors.upperBottom;
  ctx.fillRect(0, h * 0.968, w, h * 0.012);

  drawFabricFinishOverlays(ctx, w, h, false);
}

/**
 * PATTERN 4: Official Match Coaching Staff Shirt (Jogo — C. Técnica)
 * Crisp off-white institutional polo/shirt with royal blue shoulder yoke and golden piping.
 */
function drawMatchCtBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  side: 'front' | 'back',
  uniform: UniformDefinition
) {
  const { colors } = uniform;

  // Clean crisp white / light slate base
  const bodyGrad = ctx.createLinearGradient(0, 0, 0, h);
  bodyGrad.addColorStop(0, colors.upperTop);
  bodyGrad.addColorStop(0.55, colors.upperBottom);
  bodyGrad.addColorStop(1, colors.lowerBottom);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle pinstripe texture for executive coaching-staff feel
  ctx.fillStyle = 'rgba(16, 32, 160, 0.028)';
  for (let x = 0; x < w; x += 28) {
    ctx.fillRect(x, 0, 2, h);
  }

  // Refined royal blue upper shoulder yoke
  const yokeY = side === 'front' ? h * 0.13 : h * 0.10;
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, yokeY + h * 0.025);
  ctx.quadraticCurveTo(w * 0.5, yokeY - h * 0.015, 0, yokeY + h * 0.025);
  ctx.closePath();
  ctx.fill();

  // Sharp golden stripe border directly below royal yoke
  ctx.strokeStyle = colors.accentSecondary;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, yokeY + h * 0.025);
  ctx.quadraticCurveTo(w * 0.5, yokeY - h * 0.015, w, yokeY + h * 0.025);
  ctx.stroke();

  if (side === 'front') {
    drawCurvedFlankStripes(ctx, w, h, colors.accent, 'rgba(242, 176, 30, 0.85)', true);
  }

  // Clean royal blue bottom hem accent stripe
  ctx.fillStyle = colors.accent;
  ctx.fillRect(0, h * 0.962, w, h * 0.016);
  ctx.fillStyle = colors.accentSecondary;
  ctx.fillRect(0, h * 0.954, w, h * 0.008);

  drawFabricFinishOverlays(ctx, w, h, true);
}

/**
 * Draws the São José Futsal crest with adaptive ink color (white, navy, royal, or full color).
 */
function drawClubCrest(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  uniform: UniformDefinition
) {
  ctx.save();
  ctx.translate(cx, cy);

  const isFullColor = uniform.pattern === 'match-ct';
  const ink = isFullColor ? '#1020A0' : uniform.colors.upperInk;
  const cutout = isFullColor
    ? '#FFFFFF'
    : uniform.pattern === 'match-home'
    ? uniform.colors.upperBottom
    : uniform.colors.upperTop;
  const diamondFill = isFullColor ? '#F2B01E' : ink;
  const gearFill = isFullColor ? '#1020A0' : ink;

  // Top arc text: "SÃO JOSÉ"
  ctx.fillStyle = ink;
  ctx.font = `800 ${Math.round(radius * 0.42)}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const topText = 'SÃO JOSÉ';
  const startAngle = -Math.PI * 0.78;
  const endAngle = -Math.PI * 0.22;
  const arcR = radius * 1.18;
  for (let i = 0; i < topText.length; i++) {
    const t = i / (topText.length - 1);
    const angle = startAngle + (endAngle - startAngle) * t;
    ctx.save();
    ctx.rotate(angle + Math.PI / 2);
    ctx.translate(0, -arcR);
    ctx.fillText(topText[i], 0, 0);
    ctx.restore();
  }

  // Stylized diamond wings behind gear
  ctx.fillStyle = diamondFill;
  ctx.beginPath();
  ctx.moveTo(0, -radius * 0.72);
  ctx.lineTo(radius * 0.96, 0);
  ctx.lineTo(0, radius * 0.72);
  ctx.lineTo(-radius * 0.96, 0);
  ctx.closePath();
  ctx.fill();

  // Inner cutout ring
  ctx.fillStyle = cutout;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.76, 0, Math.PI * 2);
  ctx.fill();

  // Gear teeth circle
  const teeth = 10;
  ctx.fillStyle = gearFill;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? radius * 0.74 : radius * 0.56;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Inner circle
  ctx.fillStyle = isFullColor ? '#009EE0' : cutout;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // Horizon arc inside crest
  ctx.strokeStyle = isFullColor ? '#FFFFFF' : ink;
  ctx.lineWidth = radius * 0.08;
  ctx.beginPath();
  ctx.arc(0, radius * 0.25, radius * 0.42, -Math.PI * 0.85, -Math.PI * 0.15);
  ctx.stroke();

  // 3 mini stars
  const drawMiniStar = (sx: number, sy: number, sr: number) => {
    ctx.fillStyle = isFullColor ? '#F2B01E' : ink;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const rr = i % 2 === 0 ? sr : sr * 0.42;
      const px = sx + Math.cos(a) * rr;
      const py = sy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };
  drawMiniStar(0, -radius * 0.18, radius * 0.11);
  drawMiniStar(-radius * 0.21, -radius * 0.02, radius * 0.08);
  drawMiniStar(radius * 0.21, -radius * 0.02, radius * 0.08);

  // Small futsal ball
  ctx.fillStyle = isFullColor ? '#FFFFFF' : ink;
  ctx.beginPath();
  ctx.arc(0, radius * 0.22, radius * 0.13, 0, Math.PI * 2);
  ctx.fill();

  // Bottom text: "FUTSAL"
  ctx.fillStyle = ink;
  ctx.font = `800 ${Math.round(radius * 0.45)}px "Barlow Condensed", sans-serif`;
  ctx.fillText('FUTSAL', 0, radius * 1.12);

  // Subtle "NOME" label for Coaching Staff kits matching Image 1
  if (!uniform.hasNumber) {
    ctx.font = `700 ${Math.round(radius * 0.30)}px "Plus Jakarta Sans", sans-serif`;
    ctx.globalAlpha = 0.85;
    ctx.fillText('NOME', 0, radius * 1.50);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

/**
 * Draws the stylized "RT SPORTS" supplier mark centered below the collar on the front.
 */
function drawRTSportsMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  ctx.fillStyle = color;
  ctx.font = 'italic 800 38px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RT', 0, -8);

  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.letterSpacing = '2.5px';
  ctx.fillText('SPORTS', 0, 15);

  ctx.restore();
}

/**
 * Draws the front shirt number (default "27") in bold condensed athletic style.
 */
function drawShirtNumber(
  ctx: CanvasRenderingContext2D,
  number: string,
  cx: number,
  cy: number,
  color: string
) {
  const cleanNum = number.trim().slice(0, 2);
  if (!cleanNum) return;

  ctx.save();
  ctx.fillStyle = color;
  ctx.font = '800 116px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cleanNum, cx, cy);
  ctx.restore();
}

/**
 * Draws a crisp sleeve canvas matching the active uniform's upper color and cuff trim stripes.
 */
function drawSleeveBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  uniform: UniformDefinition
) {
  const { colors } = uniform;
  const sleeveTop = uniform.pattern === 'match-ct' ? colors.accent : colors.upperTop;
  const sleeveBottom = uniform.pattern === 'match-ct' ? colors.upperBottom : colors.upperBottom;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (uniform.pattern === 'match-ct') {
    grad.addColorStop(0, sleeveTop);
    grad.addColorStop(0.24, sleeveTop);
    grad.addColorStop(0.25, sleeveBottom);
    grad.addColorStop(0.84, sleeveBottom);
  } else {
    grad.addColorStop(0, sleeveTop);
    grad.addColorStop(0.84, sleeveBottom);
  }
  grad.addColorStop(0.845, colors.cuffBase);
  grad.addColorStop(1, colors.cuffBase);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle tubular lighting shade
  const shade = ctx.createLinearGradient(0, 0, w, 0);
  shade.addColorStop(0, 'rgba(0, 0, 16, 0.16)');
  shade.addColorStop(0.28, 'rgba(0, 0, 16, 0.02)');
  shade.addColorStop(0.5, 'rgba(255, 255, 255, 0.05)');
  shade.addColorStop(0.72, 'rgba(0, 0, 16, 0.02)');
  shade.addColorStop(1, 'rgba(0, 0, 16, 0.16)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  // Ribbed cuff band + double contrast cuff stripes matching the attached photos
  ctx.fillStyle = colors.cuffBase;
  ctx.fillRect(0, h * 0.845, w, h * 0.155);

  ctx.fillStyle = colors.cuffStripe;
  ctx.fillRect(0, h * 0.86, w, h * 0.036);
  ctx.fillRect(0, h * 0.922, w, h * 0.036);
}

/** Helper to draw a rounded rectangle path cleanly. */
function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Reusable offscreen canvas for monochrome tinting of user logos (white or dark navy). */
let tintCanvas: HTMLCanvasElement | null = null;
function getTintedLogoCanvas(
  img: HTMLImageElement,
  tintMode: Exclude<LogoTintMode, 'original'>
): HTMLCanvasElement {
  if (!tintCanvas) {
    tintCanvas = document.createElement('canvas');
  }
  const w = Math.max(1, img.naturalWidth || img.width);
  const h = Math.max(1, img.naturalHeight || img.height);
  tintCanvas.width = w;
  tintCanvas.height = h;
  const tctx = tintCanvas.getContext('2d');
  if (tctx) {
    tctx.clearRect(0, 0, w, h);
    tctx.drawImage(img, 0, 0, w, h);
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = tintMode === 'white' ? '#FFFFFF' : '#151738';
    tctx.fillRect(0, 0, w, h);
    tctx.globalCompositeOperation = 'source-over';
  }
  return tintCanvas;
}

/**
 * Determines whether a specific sponsor slot sits on a light or dark region of the active uniform.
 */
function isSlotOnLightBackground(slot: SponsorSlot, uniform: UniformDefinition): boolean {
  if (slot.surface === 'sleeveRight' || slot.surface === 'sleeveLeft') {
    return uniform.pattern === 'match-ct' || uniform.id === 'treino-goleiro' || uniform.id === 'jogo-goleiro';
  }
  const centerY = slot.rect.y + slot.rect.height * 0.5;
  return centerY < 0.42 ? uniform.lightUpper : uniform.lightLower;
}

/**
 * Draws either a dashed empty sponsor cutout OR the uploaded user logo inside the slot rect.
 */
function drawSponsorSlot(
  ctx: CanvasRenderingContext2D,
  slot: SponsorSlot,
  canvasW: number,
  canvasH: number,
  imageMap: Record<string, HTMLImageElement>,
  customizations: CustomizationsMap,
  uniform: UniformDefinition,
  options: {
    showGuides: boolean;
    selectedSlotId: string | null;
    hoveredSlotId: string | null;
    priceOverrides?: PriceOverridesMap;
  }
) {
  const x = slot.rect.x * canvasW;
  const y = slot.rect.y * canvasH;
  const w = slot.rect.width * canvasW;
  const h = slot.rect.height * canvasH;
  const r = Math.min(w, h) * 0.14;

  const custom = customizations[slot.id];
  const img = imageMap[slot.id];
  const isSelected = options.selectedSlotId === slot.id;
  const isHovered = options.hoveredSlotId === slot.id;
  const onLight = isSlotOnLightBackground(slot, uniform);

  // Adaptive border & hint colors so cutouts pop cleanly on every single one of the 6 kits!
  const baseStroke = onLight
    ? uniform.id === 'jogo-ct'
      ? 'rgba(16, 32, 160, 0.52)'
      : 'rgba(14, 21, 56, 0.55)'
    : 'rgba(255, 255, 255, 0.64)';
  const baseFill = onLight
    ? 'rgba(14, 21, 56, 0.055)'
    : 'rgba(255, 255, 255, 0.075)';
  const baseInk = onLight
    ? uniform.id === 'jogo-ct'
      ? 'rgba(16, 32, 160, 0.85)'
      : 'rgba(14, 21, 56, 0.82)'
    : 'rgba(255, 255, 255, 0.85)';

  if (options.showGuides || isSelected || isHovered) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);

    if (isSelected) {
      ctx.fillStyle = img ? 'rgba(242, 176, 30, 0.12)' : 'rgba(242, 176, 30, 0.24)';
    } else if (isHovered) {
      ctx.fillStyle = img ? 'rgba(242, 176, 30, 0.08)' : 'rgba(242, 176, 30, 0.18)';
    } else if (!img) {
      ctx.fillStyle = baseFill;
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
    }
    ctx.fill();

    ctx.setLineDash(isSelected || isHovered ? [10, 6] : [8, 7]);
    ctx.lineWidth = isSelected ? 4 : isHovered ? 3.5 : 2.3;
    ctx.strokeStyle = isSelected
      ? '#F2B01E'
      : isHovered
      ? onLight
        ? '#1020A0'
        : '#FFD05B'
      : img
      ? onLight
        ? 'rgba(14, 21, 56, 0.28)'
        : 'rgba(255, 255, 255, 0.35)'
      : baseStroke;
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp corner crop ticks
    const tickLen = Math.min(14, Math.min(w, h) * 0.2);
    ctx.strokeStyle =
      isSelected ? '#F2B01E' : isHovered ? (onLight ? '#1020A0' : '#FFD05B') : baseStroke;
    ctx.lineWidth = isSelected || isHovered ? 3 : 2.2;
    const drawCorner = (cx: number, cy: number, dx: number, dy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx * tickLen, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * tickLen);
      ctx.stroke();
    };
    drawCorner(x, y, 1, 1);
    drawCorner(x + w, y, -1, 1);
    drawCorner(x, y + h, 1, -1);
    drawCorner(x + w, y + h, -1, -1);

    ctx.restore();
  }

  // Render uploaded logo inside cutout bounds
  if (img && custom) {
    ctx.save();
    roundRectPath(ctx, x + 2, y + 2, Math.max(2, w - 4), Math.max(2, h - 4), Math.max(2, r - 2));
    ctx.clip();

    const padX = w * 0.08;
    const padY = h * 0.1;
    const availW = Math.max(4, w - padX * 2);
    const availH = Math.max(4, h - padY * 2);

    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const fitScale = Math.min(availW / iw, availH / ih);
    const drawW = iw * fitScale * custom.scale;
    const drawH = ih * fitScale * custom.scale;

    const centerX = x + w * 0.5 + custom.offsetX * w;
    const centerY = y + h * 0.5 + custom.offsetY * h;

    const source =
      custom.tintMode === 'original' ? img : getTintedLogoCanvas(img, custom.tintMode);
    ctx.drawImage(source, centerX - drawW * 0.5, centerY - drawH * 0.5, drawW, drawH);
    ctx.restore();
    return;
  }

  if (options.showGuides) {
    ctx.save();
    const isNarrow = h < 66;
    const labelColor =
      isSelected || isHovered
        ? onLight
          ? '#1020A0'
          : '#FFD05B'
        : baseInk;

    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const slotPrice = getSlotPrice(slot, options.priceOverrides);
    const priceShort = formatBRLShort(slotPrice);
    const priceFull = formatBRL(slotPrice);
    const priceColor =
      isSelected || isHovered
        ? onLight
          ? '#1020A0'
          : '#FFD05B'
        : onLight
        ? uniform.id === 'jogo-ct'
          ? '#1020A0'
          : '#0F172A'
        : '#FFD05B';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isNarrow) {
      const fontSize = Math.max(16, Math.min(22, Math.round(h * 0.36)));
      const labelPart = `${slot.shortLabel.toUpperCase()} · `;
      ctx.textAlign = 'left';
      ctx.font = `700 ${fontSize}px "Barlow Condensed", sans-serif`;
      const lw = ctx.measureText(labelPart).width;
      ctx.font = `800 ${fontSize}px "Barlow Condensed", sans-serif`;
      const pw = ctx.measureText(priceShort).width;
      const startX = cx - (lw + pw) * 0.5;

      ctx.font = `700 ${fontSize}px "Barlow Condensed", sans-serif`;
      ctx.fillStyle = labelColor;
      ctx.fillText(labelPart, startX, cy + 1);

      ctx.font = `800 ${fontSize}px "Barlow Condensed", sans-serif`;
      ctx.fillStyle = priceColor;
      ctx.fillText(priceShort, startX + lw, cy + 1);
      ctx.textAlign = 'center';
    } else if (h >= 100) {
      const plusR = Math.min(16, h * 0.12);
      const plusY = cy - h * 0.27;
      ctx.strokeStyle = labelColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - plusR * 0.65, plusY);
      ctx.lineTo(cx + plusR * 0.65, plusY);
      ctx.moveTo(cx, plusY - plusR * 0.65);
      ctx.lineTo(cx, plusY + plusR * 0.65);
      ctx.stroke();

      const titleSize = slot.tier === 'master' ? 28 : Math.max(20, Math.min(24, Math.round(h * 0.19)));
      ctx.font = `700 ${titleSize}px "Barlow Condensed", sans-serif`;
      ctx.fillStyle = labelColor;
      ctx.fillText(
        slot.tier === 'master' ? 'ESPAÇO MASTER' : slot.shortLabel.toUpperCase(),
        cx,
        cy + h * 0.02
      );

      const priceSize = slot.tier === 'master' ? 30 : Math.max(20, Math.min(26, Math.round(h * 0.21)));
      ctx.font = `800 ${priceSize}px "Barlow Condensed", sans-serif`;
      ctx.fillStyle = priceColor;
      ctx.fillText(priceFull, cx, cy + h * 0.28);
    } else {
      const titleSize = Math.max(17, Math.min(22, Math.round(h * 0.26)));
      ctx.font = `700 ${titleSize}px "Barlow Condensed", sans-serif`;
      ctx.fillStyle = labelColor;
      ctx.fillText(slot.shortLabel.toUpperCase(), cx, cy - h * 0.17);

      const priceSize = Math.max(18, Math.min(24, Math.round(h * 0.29)));
      ctx.font = `800 ${priceSize}px "Barlow Condensed", sans-serif`;
      ctx.fillStyle = priceColor;
      ctx.fillText(priceShort, cx, cy + h * 0.18);
    }
    ctx.restore();
  }
}

export interface SurfaceRenderParams {
  surface: SurfaceId;
  canvas: HTMLCanvasElement;
  uniform: UniformDefinition;
  imageMap: Record<string, HTMLImageElement>;
  customizations: CustomizationsMap;
  showGuides: boolean;
  shirtNumber: string;
  selectedSlotId: string | null;
  hoveredSlotId: string | null;
  priceOverrides?: PriceOverridesMap;
}

/**
 * Re-renders a single jersey surface canvas according to the active uniform definition.
 */
export function renderJerseySurface(params: SurfaceRenderParams) {
  const {
    surface,
    canvas,
    uniform,
    imageMap,
    customizations,
    showGuides,
    shirtNumber,
    selectedSlotId,
    hoveredSlotId,
    priceOverrides,
  } = params;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (surface === 'front' || surface === 'back') {
    if (uniform.pattern === 'brush') {
      drawBrushUniformBase(ctx, w, h, surface, uniform);
    } else if (uniform.pattern === 'match-home') {
      drawMatchHomeBase(ctx, w, h, surface, uniform);
    } else if (uniform.pattern === 'match-gk') {
      drawMatchGkBase(ctx, w, h, surface, uniform);
    } else {
      drawMatchCtBase(ctx, w, h, surface, uniform);
    }

    if (surface === 'front') {
      drawRTSportsMark(ctx, w * 0.5, h * 0.212, 1.15, uniform.colors.upperInk);
      drawClubCrest(ctx, w * 0.665, h * 0.282, 60, uniform);
      if (uniform.hasNumber) {
        drawShirtNumber(ctx, shirtNumber, w * 0.195, h * 0.808, uniform.colors.lowerInk);
      }
    }
  } else {
    drawSleeveBase(ctx, w, h, uniform);
  }

  const surfaceSlots = SPONSOR_SLOTS.filter((s) => s.surface === surface);
  for (const slot of surfaceSlots) {
    drawSponsorSlot(ctx, slot, w, h, imageMap, customizations, uniform, {
      showGuides,
      selectedSlotId,
      hoveredSlotId,
      priceOverrides,
    });
  }
}

/**
 * Generates a subtle procedural athletic dry-fit micro-mesh weave bump canvas.
 */
export function createDryFitFabricCanvas(size = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const step = 8;
  for (let y = 0; y < size; y += step) {
    const rowOffset = (y / step) % 2 === 0 ? 0 : step * 0.5;
    for (let x = -step; x < size + step; x += step) {
      ctx.fillStyle = '#606060';
      ctx.beginPath();
      ctx.ellipse(x + rowOffset + 2, y + 2, 1.5, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#a2a2a2';
      ctx.beginPath();
      ctx.ellipse(x + rowOffset + 5.5, y + 5.5, 1.2, 1.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

/**
 * Generates a soft radial contact shadow canvas to ground the floating 3D jersey in the light studio.
 */
export function createContactShadowCanvas(size = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.04,
    size * 0.5,
    size * 0.5,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(0.45, 'rgba(15, 23, 42, 0.10)');
  grad.addColorStop(0.8, 'rgba(15, 23, 42, 0.025)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}
