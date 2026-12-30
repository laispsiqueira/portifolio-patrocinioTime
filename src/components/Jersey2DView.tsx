import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { SPONSOR_SLOTS, formatBRL, getSlotPrice } from '../data/sponsorSlots';
import {
  SLEEVE_TEX_HEIGHT,
  SLEEVE_TEX_WIDTH,
  TORSO_TEX_HEIGHT,
  TORSO_TEX_WIDTH,
  renderJerseySurface,
} from '../three/jerseyTextures';
import type {
  CustomizationsMap,
  PriceOverridesMap,
  SponsorSlot,
  SurfaceId,
  UniformDefinition,
} from '../types/jersey';

export interface Jersey2DViewHandle {
  exportFlatPng: (
    mode: 'front' | 'back' | 'board' | 'current',
    includeGuides: boolean
  ) => Promise<void>;
}

interface Jersey2DViewProps {
  uniform: UniformDefinition;
  customizations: CustomizationsMap;
  imageMap: Record<string, HTMLImageElement>;
  priceOverrides: PriceOverridesMap;
  activeLogoName: string | null;
  showGuides: boolean;
  shirtNumber: string;
  selectedSlotId: string | null;
  onSelectSlot: (slot: SponsorSlot) => void;
}

/**
 * Coordinates inside a 700 x 720 flat jersey drawing canvas.
 * Front/Back torso occupies x=150..550 (w=400), y=75..645 (h=570).
 * Sleeves extend diagonally outward from shoulder corners with crisp athletic cut.
 */
const FLAT_W = 700;
const FLAT_H = 720;
const TORSO_BOX = { x: 155, y: 78, w: 390, h: 556 };

interface SleeveFrame {
  shoulderTop: { x: number; y: number };
  shoulderBot: { x: number; y: number };
  cuffTop: { x: number; y: number };
  cuffBot: { x: number; y: number };
  cuffMid: { x: number; y: number };
  cuffWidth: number;
  angle: number;
}

/** Exact symmetric sleeve frames anchored directly to the torso shoulder/armhole edges. */
function getSleeveFrame(isViewerLeft: boolean): SleeveFrame {
  const shoulderTop = { x: 162, y: 108 };
  const shoulderBot = { x: 162, y: 244 };
  const cuffTop = { x: 20, y: 210 };
  const cuffBot = { x: 118, y: 292 };

  const mirror = (p: { x: number; y: number }) =>
    isViewerLeft ? p : { x: FLAT_W - p.x, y: p.y };

  const st = mirror(shoulderTop);
  const sb = mirror(shoulderBot);
  const ct = mirror(cuffTop);
  const cb = mirror(cuffBot);

  const cuffMid = { x: (ct.x + cb.x) * 0.5, y: (ct.y + cb.y) * 0.5 };
  const cuffWidth = Math.hypot(cb.x - ct.x, cb.y - ct.y);
  // Vector along cuff from outer top to inner bottom on left sleeve (mirrored on right)
  const angle = isViewerLeft
    ? Math.atan2(cb.y - ct.y, cb.x - ct.x)
    : Math.atan2(ct.y - cb.y, ct.x - cb.x);

  return {
    shoulderTop: st,
    shoulderBot: sb,
    cuffTop: ct,
    cuffBot: cb,
    cuffMid,
    cuffWidth,
    angle,
  };
}

/** Point-in-quad helper for exact 2D sleeve click & hover hit-testing. */
function isPointInQuad(
  px: number,
  py: number,
  pts: Array<{ x: number; y: number }>
): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Traces a crisp athletic flat jersey torso silhouette with rounded shoulders and crew neck. */
function traceTorsoSilhouette(ctx: CanvasRenderingContext2D, isFront: boolean) {
  const { x, y, w, h } = TORSO_BOX;
  const cx = x + w * 0.5;
  const neckHalf = w * 0.205;
  const neckDip = isFront ? h * 0.088 : h * 0.035;
  const shoulderDrop = h * 0.055;

  ctx.beginPath();
  // Start left collar corner
  ctx.moveTo(cx - neckHalf, y);
  // Crew neckline scoop
  ctx.quadraticCurveTo(cx, y + neckDip * 1.45, cx + neckHalf, y);
  // Right shoulder slope
  ctx.lineTo(x + w - 4, y + shoulderDrop);
  // Right armhole curve down to underarm
  ctx.quadraticCurveTo(x + w + 8, y + h * 0.21, x + w - 2, y + h * 0.31);
  // Right waist curve down to hem
  ctx.bezierCurveTo(x + w - 18, y + h * 0.52, x + w - 10, y + h * 0.80, x + w + 4, y + h - 8);
  // Curved athletic bottom hem
  ctx.quadraticCurveTo(cx, y + h + 14, x - 4, y + h - 8);
  // Left waist curve up to underarm
  ctx.bezierCurveTo(x + 10, y + h * 0.80, x + 18, y + h * 0.52, x + 2, y + h * 0.31);
  // Left armhole curve up to shoulder
  ctx.quadraticCurveTo(x - 8, y + h * 0.21, x + 4, y + shoulderDrop);
  // Left shoulder back to collar corner
  ctx.closePath();
}

/** Traces a crisp angled flat short sleeve polygon matching `getSleeveFrame`. */
function traceSleeveSilhouette(ctx: CanvasRenderingContext2D, isViewerLeft: boolean) {
  const f = getSleeveFrame(isViewerLeft);
  ctx.beginPath();
  ctx.moveTo(f.shoulderTop.x, f.shoulderTop.y);
  ctx.lineTo(f.cuffTop.x, f.cuffTop.y);
  ctx.lineTo(f.cuffBot.x, f.cuffBot.y);
  ctx.lineTo(f.shoulderBot.x, f.shoulderBot.y);
  ctx.closePath();
}

/** Renders the double-trimmed ribbed crew collar on top of the flat 2D jersey. */
function drawFlatCollar(
  ctx: CanvasRenderingContext2D,
  isFront: boolean,
  uniform: UniformDefinition
) {
  const { x, y, w, h } = TORSO_BOX;
  const cx = x + w * 0.5;
  const neckHalf = w * 0.205;
  const neckDip = isFront ? h * 0.088 : h * 0.035;

  // Inner dark collar lining visible in front view
  if (isFront) {
    ctx.save();
    ctx.fillStyle = uniform.colors.innerColor;
    ctx.beginPath();
    ctx.moveTo(cx - neckHalf, y);
    ctx.quadraticCurveTo(cx, y + neckDip * 0.42, cx + neckHalf, y);
    ctx.quadraticCurveTo(cx, y + neckDip * 1.45, cx - neckHalf, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Ribbed collar outer band
  ctx.save();
  ctx.strokeStyle = uniform.colors.collarBase;
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - neckHalf, y);
  ctx.quadraticCurveTo(cx, y + neckDip * 1.48, cx + neckHalf, y);
  ctx.stroke();

  // Outer contrast stripe (gold / aqua / white)
  ctx.strokeStyle = uniform.colors.collarTrim;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx - neckHalf - 2, y + 3);
  ctx.quadraticCurveTo(cx, y + neckDip * 1.56, cx + neckHalf + 2, y + 3);
  ctx.stroke();

  // Inner contrast stripe
  ctx.beginPath();
  ctx.moveTo(cx - neckHalf + 4, y - 3);
  ctx.quadraticCurveTo(cx, y + neckDip * 1.38, cx + neckHalf - 4, y - 3);
  ctx.stroke();
  ctx.restore();
}

/** Composes one full flat 2D jersey (front with sleeves OR back with sleeves). */
function renderFlatJersey(
  targetCanvas: HTMLCanvasElement,
  side: 'front' | 'back',
  uniform: UniformDefinition,
  sourceCanvases: Record<SurfaceId, HTMLCanvasElement>
) {
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, FLAT_W, FLAT_H);

  // Subtle drop shadow grounding the flat garment on the studio card
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = uniform.colors.upperTop;

  // Draw base silhouettes behind the texture clip so shadow wraps torso + sleeves cleanly
  traceSleeveSilhouette(ctx, true);
  ctx.fill();
  traceSleeveSilhouette(ctx, false);
  ctx.fill();
  traceTorsoSilhouette(ctx, side === 'front');
  ctx.fill();
  ctx.restore();

  // ── Left & Right Sleeves ──────────────────────────────────────────────────
  const sleeveBaseTop =
    uniform.pattern === 'match-ct' ? uniform.colors.accent : uniform.colors.upperTop;

  const drawSleeve = (isViewerLeft: boolean, surface: SurfaceId) => {
    const f = getSleeveFrame(isViewerLeft);
    ctx.save();
    traceSleeveSilhouette(ctx, isViewerLeft);
    ctx.clip();

    // Base fill prevents any empty sliver near the upper-shoulder diagonal corner
    ctx.fillStyle = sleeveBaseTop;
    ctx.fillRect(0, 0, FLAT_W, FLAT_H);

    // Local frame anchored directly on the cuff edge midpoint:
    //  +X runs along the cuff edge, -Y runs up the sleeve toward the shoulder
    ctx.translate(f.cuffMid.x, f.cuffMid.y);
    ctx.rotate(f.angle);

    const dw = f.cuffWidth + 6;
    const dh = 148;
    ctx.drawImage(sourceCanvases[surface], -dw * 0.5, -dh, dw, dh);
    ctx.restore();

    // Subtle crisp outline & shoulder seam
    ctx.save();
    traceSleeveSilhouette(ctx, isViewerLeft);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  };

  if (side === 'front') {
    drawSleeve(true, 'sleeveRight');
    drawSleeve(false, 'sleeveLeft');
  } else {
    // On back view, plain matching sleeves (no duplicate sponsor boxes to avoid confusion)
    const drawPlainBackSleeve = (isViewerLeft: boolean) => {
      const f = getSleeveFrame(isViewerLeft);
      ctx.save();
      traceSleeveSilhouette(ctx, isViewerLeft);
      ctx.clip();

      ctx.fillStyle = sleeveBaseTop;
      ctx.fillRect(0, 0, FLAT_W, FLAT_H);

      ctx.translate(f.cuffMid.x, f.cuffMid.y);
      ctx.rotate(f.angle);

      const bandW = f.cuffWidth + 40;
      if (uniform.pattern === 'match-ct') {
        ctx.fillStyle = uniform.colors.upperBottom;
        ctx.fillRect(-bandW * 0.5, -142, bandW, 142);
      }

      // Cuff base & crisp double contrast stripes aligned strictly parallel to cuff edge
      ctx.fillStyle = uniform.colors.cuffBase;
      ctx.fillRect(-bandW * 0.5, -28, bandW, 28);

      ctx.fillStyle = uniform.colors.cuffStripe;
      ctx.fillRect(-bandW * 0.5, -25, bandW, 6.5);
      ctx.fillRect(-bandW * 0.5, -13.5, bandW, 6.5);

      ctx.restore();

      ctx.save();
      traceSleeveSilhouette(ctx, isViewerLeft);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    };
    drawPlainBackSleeve(true);
    drawPlainBackSleeve(false);
  }

  // ── Torso Body Panel ──────────────────────────────────────────────────────
  ctx.save();
  traceTorsoSilhouette(ctx, side === 'front');
  ctx.clip();
  ctx.drawImage(
    sourceCanvases[side],
    TORSO_BOX.x,
    TORSO_BOX.y,
    TORSO_BOX.w,
    TORSO_BOX.h
  );
  ctx.restore();

  // Subtle crisp fabric edge outline
  ctx.save();
  traceTorsoSilhouette(ctx, side === 'front');
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Ribbed crew collar with double contrast stripes
  drawFlatCollar(ctx, side === 'front', uniform);
}

/** Hit-tests pointer coordinates (in 700×720 flat canvas space) against sponsor slots. */
function hitTestFlatSlot(
  side: 'front' | 'back',
  cx: number,
  cy: number
): SponsorSlot | null {
  // 1. Check torso panel slots first
  if (
    cx >= TORSO_BOX.x &&
    cx <= TORSO_BOX.x + TORSO_BOX.w &&
    cy >= TORSO_BOX.y &&
    cy <= TORSO_BOX.y + TORSO_BOX.h
  ) {
    const nx = (cx - TORSO_BOX.x) / TORSO_BOX.w;
    const ny = (cy - TORSO_BOX.y) / TORSO_BOX.h;
    const surface: SurfaceId = side === 'front' ? 'front' : 'back';
    for (const slot of SPONSOR_SLOTS) {
      if (slot.surface !== surface) continue;
      const { x, y, width, height } = slot.rect;
      const pad = 0.008;
      if (
        nx >= x - pad &&
        nx <= x + width + pad &&
        ny >= y - pad &&
        ny <= y + height + pad
      ) {
        return slot;
      }
    }
  }

  // 2. On front view, exact polygon hit-test for left & right angled sleeves
  if (side === 'front') {
    const leftF = getSleeveFrame(true);
    if (
      isPointInQuad(cx, cy, [
        leftF.shoulderTop,
        leftF.cuffTop,
        leftF.cuffBot,
        leftF.shoulderBot,
      ])
    ) {
      return SPONSOR_SLOTS.find((s) => s.id === 'sleeve-right') || null;
    }
    const rightF = getSleeveFrame(false);
    if (
      isPointInQuad(cx, cy, [
        rightF.shoulderTop,
        rightF.cuffTop,
        rightF.cuffBot,
        rightF.shoulderBot,
      ])
    ) {
      return SPONSOR_SLOTS.find((s) => s.id === 'sleeve-left') || null;
    }
  }

  return null;
}

export const Jersey2DView = forwardRef<Jersey2DViewHandle, Jersey2DViewProps>(
  function Jersey2DView(
    {
      uniform,
      customizations,
      imageMap,
      priceOverrides,
      activeLogoName,
      showGuides,
      shirtNumber,
      selectedSlotId,
      onSelectSlot,
    },
    ref
  ) {
    const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const backCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const [hoveredSlot, setHoveredSlot] = useState<{
      slot: SponsorSlot;
      x: number;
      y: number;
    } | null>(null);

    const buildSurfaceCanvases = useCallback(
      (overrideGuides: boolean, overrideSelected: string | null, hoverId: string | null) => {
        const makeCanvas = (w: number, h: number) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          return c;
        };
        const sources: Record<SurfaceId, HTMLCanvasElement> = {
          front: makeCanvas(TORSO_TEX_WIDTH, TORSO_TEX_HEIGHT),
          back: makeCanvas(TORSO_TEX_WIDTH, TORSO_TEX_HEIGHT),
          sleeveRight: makeCanvas(SLEEVE_TEX_WIDTH, SLEEVE_TEX_HEIGHT),
          sleeveLeft: makeCanvas(SLEEVE_TEX_WIDTH, SLEEVE_TEX_HEIGHT),
        };
        (['front', 'back', 'sleeveRight', 'sleeveLeft'] as SurfaceId[]).forEach(
          (surface) => {
            renderJerseySurface({
              surface,
              canvas: sources[surface],
              uniform,
              imageMap,
              customizations,
              showGuides: overrideGuides,
              shirtNumber,
              selectedSlotId: overrideSelected,
              hoveredSlotId: hoverId,
              priceOverrides,
            });
          }
        );
        return sources;
      },
      [uniform, imageMap, customizations, shirtNumber, priceOverrides]
    );

    const redraw2D = useCallback(() => {
      const frontC = frontCanvasRef.current;
      const backC = backCanvasRef.current;
      if (!frontC || !backC) return;

      const sources = buildSurfaceCanvases(
        showGuides,
        selectedSlotId,
        hoveredSlot?.slot.id || null
      );
      renderFlatJersey(frontC, 'front', uniform, sources);
      renderFlatJersey(backC, 'back', uniform, sources);
    }, [buildSurfaceCanvases, showGuides, selectedSlotId, hoveredSlot?.slot.id, uniform]);

    useEffect(() => {
      redraw2D();
    }, [redraw2D]);

    useImperativeHandle(ref, () => ({
      exportFlatPng: async (mode, includeGuides) => {
        const suffix = includeGuides ? 'com-guias' : 'limpa';
        const sources = buildSurfaceCanvases(includeGuides, null, null);

        const download = (dataUrl: string, filename: string) => {
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        };

        if (mode === 'front' || mode === 'back') {
          const out = document.createElement('canvas');
          out.width = 1400;
          out.height = 1440;
          const ctx = out.getContext('2d');
          if (!ctx) return;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, out.width, out.height);

          const single = document.createElement('canvas');
          single.width = FLAT_W;
          single.height = FLAT_H;
          renderFlatJersey(single, mode, uniform, sources);
          ctx.drawImage(single, 0, 0, out.width, out.height);
          download(
            out.toDataURL('image/png'),
            `sao-jose-futsal-${uniform.id}-2d-${mode}-${suffix}.png`
          );
          return;
        }

        // Full side-by-side 2D board ('board' or 'current')
        const boardW = 2400;
        const boardH = 1480;
        const board = document.createElement('canvas');
        board.width = boardW;
        board.height = boardH;
        const ctx = board.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#F4F6FA';
        ctx.fillRect(0, 0, boardW, boardH);

        ctx.fillStyle = '#1020A0';
        ctx.fillRect(0, 0, boardW, 128);
        ctx.fillStyle = '#F2B01E';
        ctx.fillRect(0, 128, boardW, 8);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 50px "Barlow Condensed", sans-serif';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText(`SÃO JOSÉ FUTSAL — ${uniform.name.toUpperCase()} (2D)`, 72, 66);

        const filledSlots = SPONSOR_SLOTS.filter((s) => Boolean(customizations[s.id]));
        const totalFilledValue = filledSlots.reduce(
          (sum, s) => sum + getSlotPrice(s, priceOverrides),
          0
        );
        ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillText(
          `${filledSlots.length}/${SPONSOR_SLOTS.length} cotas · ${formatBRL(totalFilledValue)}`,
          boardW - 72,
          66
        );

        const drawCard = (
          x: number,
          y: number,
          w: number,
          h: number,
          label: string,
          side: 'front' | 'back'
        ) => {
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 20);
          ctx.fill();
          ctx.stroke();

          const flat = document.createElement('canvas');
          flat.width = FLAT_W;
          flat.height = FLAT_H;
          renderFlatJersey(flat, side, uniform, sources);

          const scale = Math.min((w - 60) / FLAT_W, (h - 120) / FLAT_H);
          const dw = FLAT_W * scale;
          const dh = FLAT_H * scale;
          ctx.drawImage(flat, x + (w - dw) * 0.5, y + 26, dw, dh);

          ctx.fillStyle = '#151738';
          ctx.font = '700 30px "Barlow Condensed", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(label, x + w * 0.5, y + h - 42);
        };

        drawCard(72, 188, 1096, 1180, 'FRENTE E MANGAS', 'front');
        drawCard(1232, 188, 1096, 1180, 'COSTAS', 'back');

        ctx.fillStyle = '#64748B';
        ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          `Prancha 2D gerada em ${new Date().toLocaleDateString('pt-BR')} · ${
            uniform.hasNumber
              ? `Número frontal ${shirtNumber || '27'}`
              : 'Comissão Técnica'
          }`,
          boardW * 0.5,
          boardH - 46
        );

        download(
          board.toDataURL('image/png'),
          `sao-jose-futsal-${uniform.id}-2d-prancha-${suffix}.png`
        );
      },
    }));

    const getFlatCoords = (
      event: React.MouseEvent<HTMLCanvasElement>,
      canvas: HTMLCanvasElement
    ) => {
      const rect = canvas.getBoundingClientRect();
      return {
        cx: ((event.clientX - rect.left) / rect.width) * FLAT_W,
        cy: ((event.clientY - rect.top) / rect.height) * FLAT_H,
      };
    };

    const handleMove = (
      side: 'front' | 'back',
      event: React.MouseEvent<HTMLCanvasElement>
    ) => {
      const canvas = side === 'front' ? frontCanvasRef.current : backCanvasRef.current;
      if (!canvas) return;
      const { cx, cy } = getFlatCoords(event, canvas);
      const slot = hitTestFlatSlot(side, cx, cy);
      canvas.style.cursor = slot ? 'pointer' : 'default';
      if (slot) {
        setHoveredSlot({ slot, x: event.clientX, y: event.clientY });
      } else {
        setHoveredSlot(null);
      }
    };

    const handleClick = (
      side: 'front' | 'back',
      event: React.MouseEvent<HTMLCanvasElement>
    ) => {
      const canvas = side === 'front' ? frontCanvasRef.current : backCanvasRef.current;
      if (!canvas) return;
      const { cx, cy } = getFlatCoords(event, canvas);
      const slot = hitTestFlatSlot(side, cx, cy);
      if (slot) {
        onSelectSlot(slot);
      }
    };

    return (
      <div className="studio-viewport-bg flex h-full w-full items-start justify-center overflow-y-auto px-4 pb-44 pt-28 md:items-center md:px-8 md:pb-36 md:pt-20">
        <div className="grid w-full max-w-[940px] grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
          {/* Frente + Mangas */}
          <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs md:p-4">
            <canvas
              ref={frontCanvasRef}
              width={FLAT_W}
              height={FLAT_H}
              onMouseMove={(e) => handleMove('front', e)}
              onMouseLeave={() => setHoveredSlot(null)}
              onClick={(e) => handleClick('front', e)}
              className="h-auto w-full max-w-[390px]"
            />
            <span className="font-display mt-1.5 text-sm font-bold tracking-wide text-[#151738]">
              FRENTE E MANGAS (9 ESPAÇOS)
            </span>
          </div>

          {/* Costas */}
          <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs md:p-4">
            <canvas
              ref={backCanvasRef}
              width={FLAT_W}
              height={FLAT_H}
              onMouseMove={(e) => handleMove('back', e)}
              onMouseLeave={() => setHoveredSlot(null)}
              onClick={(e) => handleClick('back', e)}
              className="h-auto w-full max-w-[390px]"
            />
            <span className="font-display mt-1.5 text-sm font-bold tracking-wide text-[#151738]">
              COSTAS (11 ESPAÇOS)
            </span>
          </div>
        </div>

        {/* Hover tooltip matching the 3D mode */}
        {hoveredSlot && (
          <div
            className="pointer-events-none fixed z-30 -translate-x-1/2 -translate-y-full rounded-lg border border-[#1020A0]/20 bg-[#151738] px-3 py-1.5 text-xs font-medium text-white shadow-md"
            style={{
              left: hoveredSlot.x,
              top: Math.max(76, hoveredSlot.y - 14),
            }}
          >
            <span className="font-semibold text-[#F2B01E]">
              {hoveredSlot.slot.shortLabel}
            </span>
            <span className="mx-1.5 text-white/40">·</span>
            <span className="tabular-nums font-bold text-white">
              {formatBRL(getSlotPrice(hoveredSlot.slot, priceOverrides))}
            </span>
            <span className="mx-1.5 text-white/40">·</span>
            <span className="text-white/85">
              {activeLogoName
                ? `Posicionar "${activeLogoName}"`
                : customizations[hoveredSlot.slot.id]
                ? 'Clique para editar'
                : 'Clique para posicionar'}
            </span>
          </div>
        )}
      </div>
    );
  }
);
