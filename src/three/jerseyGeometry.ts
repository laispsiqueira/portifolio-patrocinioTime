import * as THREE from 'three';
import type { UniformDefinition } from '../types/jersey';

export interface JerseyRig {
  group: THREE.Group;
  frontMesh: THREE.Mesh;
  backMesh: THREE.Mesh;
  sleeveRightMesh: THREE.Mesh;
  sleeveLeftMesh: THREE.Mesh;
  shadowPlane: THREE.Mesh;
  applyUniformColors: (uniform: UniformDefinition) => void;
  dispose: () => void;
}

/* ── Athletic Male Mannequin & Fitted Jersey Proportions ───────────────────── */
// Torso spans y = Y_HEM (-0.72) to Y_SHOULDER_OUTER (0.69) / Y_NECK_BASE (0.85).
// Realistic athletic chest width ~ 1.04 (±0.52), depth ~ 0.57 (±0.285).
const Y_HEM = -0.72;
const Y_SHOULDER_OUTER = 0.69;
const Y_NECK_BASE = 0.85;

const NECK_RX = 0.182;
const NECK_RZ = 0.16;

/** Half-width (X radius) of the athletic torso from hem (v=0) to shoulder (v=1). */
function torsoRx(v: number): number {
  if (v < 0.28) {
    // Subtle hip-to-waist taper
    return THREE.MathUtils.lerp(0.45, 0.422, Math.sin((v / 0.28) * Math.PI * 0.5));
  }
  if (v < 0.78) {
    // Athletic V-taper broadening smoothly into upper chest & lats
    const k = (v - 0.28) / 0.50;
    return THREE.MathUtils.lerp(0.422, 0.515, Math.pow(k, 0.86));
  }
  // Gently rounded deltoid shoulder corner
  const k = (v - 0.78) / 0.22;
  return THREE.MathUtils.lerp(0.515, 0.49, k * k);
}

/** Front (+Z) or back (-Z) half-depth of the athletic torso along v. */
function torsoRz(v: number, isFront: boolean): number {
  const pecFullness =
    Math.exp(-Math.pow((v - 0.72) / 0.25, 2)) * (isFront ? 0.062 : 0.038);
  const absCurve = Math.sin(v * Math.PI) * (isFront ? 0.03 : 0.022);
  const base = isFront ? 0.238 : 0.212;
  return base + pecFullness + absCurve;
}

/** Smooth athletic superellipse point for angle phi (radians around Y axis). */
function superEllipseXZ(
  phi: number,
  rx: number,
  rzFront: number,
  rzBack: number,
  exponent = 0.84
): [number, number] {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const rz = s >= 0 ? rzFront : rzBack;
  const x = Math.sign(c) * Math.pow(Math.abs(c), exponent) * rx;
  const z = Math.sign(s) * Math.pow(Math.abs(s), exponent) * rz;
  return [x, z];
}

/** Exact neckline Y curve dipping lower in front (crew neck) and slightly in back. */
function neckRingY(phi: number): number {
  const s = Math.sin(phi);
  if (s >= 0) {
    return Y_NECK_BASE - 0.13 * Math.pow(s, 1.35);
  }
  return Y_NECK_BASE - 0.035 * Math.pow(-s, 1.25);
}

/** Exact neckline position on the torso top opening (garment radius = NECK + clearance). */
function evalNeckPoint(phi: number, expand = 0, yOffset = 0): THREE.Vector3 {
  const [x, z] = superEllipseXZ(
    phi,
    NECK_RX + expand,
    NECK_RZ + expand,
    NECK_RZ * 0.94 + expand,
    0.95
  );
  return new THREE.Vector3(x, neckRingY(phi) + yOffset, z);
}

/**
 * Evaluates a point on the outer fitted jersey torso (front or back).
 * u runs 0 -> 1 horizontally from the viewer's left to right on BOTH sides.
 * v runs 0 (hem) -> 1 (upper shoulder/chest line).
 */
function evalJerseyTorsoPoint(
  u: number,
  v: number,
  isFront: boolean,
  offset = 0
): THREE.Vector3 {
  const phi = isFront ? Math.PI * (1 - u) : -Math.PI * u;
  const rx = torsoRx(v) + offset;
  const rzF = torsoRz(v, true) + offset;
  const rzB = torsoRz(v, false) + offset;
  const [x, z] = superEllipseXZ(phi, rx, rzF, rzB, 0.84);

  const yBot = Y_HEM + 0.018 * Math.pow(Math.cos(phi), 2);
  const sinMag = Math.abs(Math.sin(phi));
  const yTop = THREE.MathUtils.lerp(
    Y_SHOULDER_OUTER,
    isFront ? Y_NECK_BASE - 0.13 : Y_NECK_BASE - 0.035,
    Math.pow(sinMag, 1.3)
  );

  const y = THREE.MathUtils.lerp(yBot, yTop, v);
  return new THREE.Vector3(x, y, z);
}

/**
 * Builds front or back jersey torso panel with clean upright, non-mirrored UVs.
 */
function buildJerseyTorsoPanel(isFront: boolean, offset = 0): THREE.BufferGeometry {
  const segU = 52;
  const segV = 44;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const p = evalJerseyTorsoPoint(u, v, isFront, offset);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = (iv + 1) * row + iu;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Closes the FULL 360° upper shoulder yoke smoothly from the jersey outer rim (v=1)
 * directly to the crew collar opening (`evalNeckPoint`) with natural trapezius slope.
 */
function buildClosedShoulderYokeGeometry(): THREE.BufferGeometry {
  const segPhi = 96;
  const segR = 14;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= segR; ir++) {
    const kr = ir / segR; // 0 = outer shoulder edge, 1 = collar neck edge
    for (let ip = 0; ip <= segPhi; ip++) {
      const phi = (ip / segPhi) * Math.PI * 2;
      const isFront = Math.sin(phi) >= 0;
      const u = isFront
        ? 1 - phi / Math.PI
        : -(phi - Math.PI * 2) / Math.PI;

      const pOuter = evalJerseyTorsoPoint(THREE.MathUtils.clamp(u, 0, 1), 1.0, isFront);
      const pNeck = evalNeckPoint(phi, 0.01, 0.0);

      // Gentle rounded collarbone/trapezius slope (no puffy bulge or shelf!)
      const arch = Math.sin(kr * Math.PI) * 0.018;
      const x = THREE.MathUtils.lerp(pOuter.x, pNeck.x, kr);
      const z = THREE.MathUtils.lerp(pOuter.z, pNeck.z, kr);
      const y = THREE.MathUtils.lerp(pOuter.y, pNeck.y, Math.pow(kr, 0.85)) + arch;
      positions.push(x, y, z);
    }
  }

  const row = segPhi + 1;
  for (let ir = 0; ir < segR; ir++) {
    for (let ip = 0; ip < segPhi; ip++) {
      const a = ir * row + ip;
      const b = a + 1;
      const c = (ir + 1) * row + ip;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Shared arm centerline curve anchored squarely inside the athletic shoulder joint
 * so the deltoid, shoulder cap, and upper arm form one continuous natural silhouette.
 */
function getArmCurve(isRightWearer: boolean): THREE.QuadraticBezierCurve3 {
  const s = isRightWearer ? -1 : 1;
  // Anchored cleanly at shoulder socket (|x|=0.40, y=0.56) -> outer deltoid -> upper arm
  const p0 = new THREE.Vector3(s * 0.40, 0.56, -0.005);
  const p1 = new THREE.Vector3(s * 0.635, 0.485, -0.005);
  const p2 = new THREE.Vector3(s * 0.77, 0.02, 0.015);
  return new THREE.QuadraticBezierCurve3(p0, p1, p2);
}

/** Builds a smooth local frame oriented strictly along the arm centerline. */
function getArmFrame(curve: THREE.QuadraticBezierCurve3, t: number) {
  const center = curve.getPoint(t);
  const tangent = curve.getTangent(t).normalize();
  const frontAxis = new THREE.Vector3(0, 0, 1);
  frontAxis.addScaledVector(tangent, -frontAxis.dot(tangent)).normalize();
  const outUp = new THREE.Vector3().crossVectors(frontAxis, tangent).normalize();
  if (outUp.y < 0) outUp.negate();
  return { center, tangent, frontAxis, outUp };
}

/**
 * Builds the fitted short sleeve wrapped seamlessly over the mannequin deltoid & upper arm.
 * Upright, unmirrored UVs centered on the outer deltoid/bicep face (u=0.5).
 */
function buildFittedSleeveGeometry(isRightWearer: boolean): THREE.BufferGeometry {
  const segU = 36;
  const segV = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const curve = getArmCurve(isRightWearer);
  const tStart = 0.0;
  const tEnd = 0.58; // Finishes cleanly mid-bicep so bare mannequin arm emerges naturally!

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // v=0 cuff (tEnd), v=1 shoulder root (tStart)
    const t = THREE.MathUtils.lerp(tEnd, tStart, v);
    const { center, frontAxis, outUp } = getArmFrame(curve, t);
    const k = (t - tStart) / (tEnd - tStart);

    // Smooth anatomical shoulder taper: flush against torso side at armhole, snug around bicep
    const radY = THREE.MathUtils.lerp(0.184, 0.148, Math.pow(k, 0.85));
    const radZ = THREE.MathUtils.lerp(0.188, 0.145, Math.pow(k, 0.85));

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const phi = (u - 0.5) * Math.PI * 2;
      const zSign = isRightWearer ? Math.sin(phi) : -Math.sin(phi);
      const ySign = Math.cos(phi);

      const pos = center
        .clone()
        .addScaledVector(outUp, ySign * radY)
        .addScaledVector(frontAxis, zSign * radZ);

      positions.push(pos.x, pos.y, pos.z);
      uvs.push(u, v);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = (iv + 1) * row + iu;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds the sleek matte sculpted mannequin bare upper arm extending below the jersey sleeve.
 */
function buildMannequinArmGeometry(isRightWearer: boolean): THREE.BufferGeometry {
  const segU = 28;
  const segV = 24;
  const positions: number[] = [];
  const indices: number[] = [];
  const curve = getArmCurve(isRightWearer);

  for (let iv = 0; iv <= segV; iv++) {
    const t = iv / segV;
    const { center, frontAxis, outUp } = getArmFrame(curve, t);

    let radius = THREE.MathUtils.lerp(0.158, 0.12, Math.pow(t, 0.8));
    if (t > 0.90) {
      const capK = (t - 0.90) / 0.10;
      radius *= Math.sqrt(Math.max(0.001, 1 - capK * capK));
    }

    for (let iu = 0; iu <= segU; iu++) {
      const phi = (iu / segU) * Math.PI * 2;
      const pos = center
        .clone()
        .addScaledVector(outUp, Math.cos(phi) * radius)
        .addScaledVector(frontAxis, Math.sin(phi) * radius * 0.96);
      positions.push(pos.x, pos.y, pos.z);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = (iv + 1) * row + iu;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/** Builds a thin matching cuff edge ring hugging the sleeve hem at t=0.58. */
function buildSleeveCuffRing(isRightWearer: boolean): THREE.BufferGeometry {
  const curve = getArmCurve(isRightWearer);
  const { center, frontAxis, outUp } = getArmFrame(curve, 0.58);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 36; i++) {
    const phi = (i / 36) * Math.PI * 2;
    pts.push(
      center
        .clone()
        .addScaledVector(outUp, Math.cos(phi) * 0.148)
        .addScaledVector(frontAxis, Math.sin(phi) * 0.145)
    );
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 48, 0.011, 8, true);
}

/** Builds the exact closed collar curve hugging the neckline opening seamlessly. */
function buildCollarCurve(expand: number, yOffset: number): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const count = 48;
  for (let i = 0; i < count; i++) {
    const phi = (i / count) * Math.PI * 2;
    pts.push(evalNeckPoint(phi, expand, yOffset));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

/** Builds the exact bottom hem curve directly from evalJerseyTorsoPoint(v=0). */
function buildHemCurve(): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    pts.push(evalJerseyTorsoPoint(i / steps, 0, true));
  }
  for (let i = 1; i < steps; i++) {
    pts.push(evalJerseyTorsoPoint(i / steps, 0, false));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

/** Builds the sleek sculpted headless mannequin neck stump rising out of the collar. */
function buildMannequinNeckGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.65),
    new THREE.Vector2(0.195, 0.65),
    new THREE.Vector2(0.18, 0.78),
    new THREE.Vector2(0.158, 0.90),
    new THREE.Vector2(0.148, 1.03),
    new THREE.Vector2(0.138, 1.09),
    new THREE.Vector2(0.102, 1.125),
    new THREE.Vector2(0.0, 1.135),
  ];
  const geom = new THREE.LatheGeometry(pts, 40);
  geom.scale(1.0, 1.0, 0.88);
  geom.computeVertexNormals();
  return geom;
}

/** Builds the sleek matte lower hip/pelvis block emerging slightly beneath the jersey hem. */
function buildMannequinPelvisGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.94),
    new THREE.Vector2(0.12, -0.93),
    new THREE.Vector2(0.28, -0.89),
    new THREE.Vector2(0.39, -0.82),
    new THREE.Vector2(0.43, -0.71),
    new THREE.Vector2(0.425, -0.60),
  ];
  const geom = new THREE.LatheGeometry(pts, 48);
  geom.scale(1.0, 1.0, 0.56);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Constructs the full studio-grade headless athletic mannequin wearing the fitted 3D jersey,
 * with seamlessly rounded deltoid shoulder caps bridging torso and sleeves.
 */
export function createJerseyRig(options: {
  frontTexture: THREE.CanvasTexture;
  backTexture: THREE.CanvasTexture;
  sleeveRightTexture: THREE.CanvasTexture;
  sleeveLeftTexture: THREE.CanvasTexture;
  fabricBumpTexture: THREE.CanvasTexture;
  shadowTexture: THREE.CanvasTexture;
  initialUniform: UniformDefinition;
}): JerseyRig {
  const group = new THREE.Group();
  group.name = 'SaoJoseJerseyMannequin';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const makeFabricMaterial = (map: THREE.CanvasTexture) => {
    const mat = new THREE.MeshPhysicalMaterial({
      map,
      bumpMap: options.fabricBumpTexture,
      bumpScale: 0.005,
      roughness: 0.82,
      metalness: 0.02,
      sheen: 0.24,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color('#dfe8ff'),
      side: THREE.FrontSide,
    });
    materials.push(mat);
    return mat;
  };

  const mannequinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E3E7EF'),
    roughness: 0.58,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const metalStandMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9AA5B8'),
    roughness: 0.28,
    metalness: 0.85,
  });

  const baseMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#D5DCE8'),
    roughness: 0.52,
    metalness: 0.14,
  });

  const innerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.initialUniform.colors.innerColor),
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.BackSide,
  });

  const collarBaseMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.initialUniform.colors.collarBase),
    roughness: 0.72,
    metalness: 0.04,
  });

  const collarTrimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.initialUniform.colors.collarTrim),
    roughness: 0.42,
    metalness: 0.16,
  });

  const shoulderBridgeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.initialUniform.colors.shoulderBridge),
    bumpMap: options.fabricBumpTexture,
    bumpScale: 0.004,
    roughness: 0.82,
    metalness: 0.02,
    sheen: 0.22,
    sheenRoughness: 0.72,
    side: THREE.DoubleSide,
  });

  const hemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.initialUniform.colors.hemColor),
    roughness: 0.82,
    metalness: 0.02,
  });

  const cuffEdgeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.initialUniform.colors.cuffBase),
    roughness: 0.80,
    metalness: 0.03,
  });

  materials.push(
    mannequinMat,
    metalStandMat,
    baseMat,
    innerMat,
    collarBaseMat,
    collarTrimMat,
    shoulderBridgeMat,
    hemMat,
    cuffEdgeMat
  );

  // ── 1. Sculpted Headless Athletic Mannequin Form ──────────────────────────
  const neckGeo = buildMannequinNeckGeometry();
  const pelvisGeo = buildMannequinPelvisGeometry();
  const armRightGeo = buildMannequinArmGeometry(true);
  const armLeftGeo = buildMannequinArmGeometry(false);
  geometries.push(neckGeo, pelvisGeo, armRightGeo, armLeftGeo);

  const neckMesh = new THREE.Mesh(neckGeo, mannequinMat);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;

  const pelvisMesh = new THREE.Mesh(pelvisGeo, mannequinMat);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;

  const armRightMesh = new THREE.Mesh(armRightGeo, mannequinMat);
  const armLeftMesh = new THREE.Mesh(armLeftGeo, mannequinMat);
  armRightMesh.castShadow = true;
  armLeftMesh.castShadow = true;
  armRightMesh.receiveShadow = true;
  armLeftMesh.receiveShadow = true;

  const coreFrontGeo = buildJerseyTorsoPanel(true, -0.025);
  const coreBackGeo = buildJerseyTorsoPanel(false, -0.025);
  geometries.push(coreFrontGeo, coreBackGeo);
  const coreFront = new THREE.Mesh(coreFrontGeo, innerMat);
  const coreBack = new THREE.Mesh(coreBackGeo, innerMat);

  // ── 2. Minimalist Brushed Metal Pedestal Stand ────────────────────────────
  const poleGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.68, 24);
  const poleCollarGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.04, 24);
  const baseDiscGeo = new THREE.CylinderGeometry(0.56, 0.59, 0.052, 48);
  const baseRimGeo = new THREE.TorusGeometry(0.575, 0.008, 10, 64);
  baseRimGeo.rotateX(Math.PI / 2);
  geometries.push(poleGeo, poleCollarGeo, baseDiscGeo, baseRimGeo);

  const poleMesh = new THREE.Mesh(poleGeo, metalStandMat);
  poleMesh.position.set(0, -1.25, 0);
  poleMesh.castShadow = true;

  const poleCollarTop = new THREE.Mesh(poleCollarGeo, metalStandMat);
  poleCollarTop.position.set(0, -0.94, 0);

  const baseDisc = new THREE.Mesh(baseDiscGeo, baseMat);
  baseDisc.position.set(0, -1.57, 0);
  baseDisc.receiveShadow = true;

  const baseRim = new THREE.Mesh(baseRimGeo, metalStandMat);
  baseRim.position.set(0, -1.545, 0);

  // ── 3. Fitted 3D Futsal Jersey (Front, Back, Shoulder Yoke, Deltoid Caps, Sleeves) ─
  const frontGeo = buildJerseyTorsoPanel(true);
  const backGeo = buildJerseyTorsoPanel(false);
  const shoulderYokeGeo = buildClosedShoulderYokeGeometry();
  const shoulderCapGeo = new THREE.SphereGeometry(0.184, 28, 20);
  geometries.push(frontGeo, backGeo, shoulderYokeGeo, shoulderCapGeo);

  const frontMesh = new THREE.Mesh(frontGeo, makeFabricMaterial(options.frontTexture));
  frontMesh.name = 'torso_front';
  frontMesh.userData.surface = 'front';
  frontMesh.castShadow = true;
  frontMesh.receiveShadow = true;

  const backMesh = new THREE.Mesh(backGeo, makeFabricMaterial(options.backTexture));
  backMesh.name = 'torso_back';
  backMesh.userData.surface = 'back';
  backMesh.castShadow = true;
  backMesh.receiveShadow = true;

  const shoulderYokeMesh = new THREE.Mesh(shoulderYokeGeo, shoulderBridgeMat);
  shoulderYokeMesh.castShadow = true;
  shoulderYokeMesh.receiveShadow = true;

  // Seamless rounded deltoid shoulder caps bridging outer torso corner into sleeves
  const shoulderCapRight = new THREE.Mesh(shoulderCapGeo, shoulderBridgeMat);
  shoulderCapRight.position.set(-0.445, 0.56, -0.005);
  shoulderCapRight.scale.set(0.95, 0.88, 1.0);
  shoulderCapRight.castShadow = true;
  shoulderCapRight.receiveShadow = true;

  const shoulderCapLeft = new THREE.Mesh(shoulderCapGeo, shoulderBridgeMat);
  shoulderCapLeft.position.set(0.445, 0.56, -0.005);
  shoulderCapLeft.scale.set(0.95, 0.88, 1.0);
  shoulderCapLeft.castShadow = true;
  shoulderCapLeft.receiveShadow = true;

  // Fitted Sleeves hugging the mannequin upper arms
  const sleeveRightGeo = buildFittedSleeveGeometry(true);
  const sleeveLeftGeo = buildFittedSleeveGeometry(false);
  const cuffRightGeo = buildSleeveCuffRing(true);
  const cuffLeftGeo = buildSleeveCuffRing(false);
  geometries.push(sleeveRightGeo, sleeveLeftGeo, cuffRightGeo, cuffLeftGeo);

  const sleeveRightMesh = new THREE.Mesh(
    sleeveRightGeo,
    makeFabricMaterial(options.sleeveRightTexture)
  );
  sleeveRightMesh.name = 'sleeve_right';
  sleeveRightMesh.userData.surface = 'sleeveRight';
  sleeveRightMesh.castShadow = true;
  sleeveRightMesh.receiveShadow = true;

  const sleeveLeftMesh = new THREE.Mesh(
    sleeveLeftGeo,
    makeFabricMaterial(options.sleeveLeftTexture)
  );
  sleeveLeftMesh.name = 'sleeve_left';
  sleeveLeftMesh.userData.surface = 'sleeveLeft';
  sleeveLeftMesh.castShadow = true;
  sleeveLeftMesh.receiveShadow = true;

  const sleeveRightInner = new THREE.Mesh(sleeveRightGeo, innerMat);
  const sleeveLeftInner = new THREE.Mesh(sleeveLeftGeo, innerMat);
  const cuffRight = new THREE.Mesh(cuffRightGeo, cuffEdgeMat);
  const cuffLeft = new THREE.Mesh(cuffLeftGeo, cuffEdgeMat);

  // ── 4. Ribbed Crew Collar with Double Contrast Trim Rings ─────────────────
  const collarBaseGeo = new THREE.TubeGeometry(buildCollarCurve(0.014, 0.016), 72, 0.032, 12, true);
  const collarTrimTopGeo = new THREE.TubeGeometry(buildCollarCurve(0.008, 0.041), 72, 0.010, 10, true);
  const collarTrimLowGeo = new THREE.TubeGeometry(buildCollarCurve(0.038, 0.006), 72, 0.010, 10, true);
  geometries.push(collarBaseGeo, collarTrimTopGeo, collarTrimLowGeo);

  const collarBase = new THREE.Mesh(collarBaseGeo, collarBaseMat);
  collarBase.castShadow = true;
  const collarTrimTop = new THREE.Mesh(collarTrimTopGeo, collarTrimMat);
  const collarTrimLow = new THREE.Mesh(collarTrimLowGeo, collarTrimMat);

  // ── 5. Fitted Bottom Hem Band ─────────────────────────────────────────────
  const hemGeo = new THREE.TubeGeometry(buildHemCurve(), 72, 0.013, 8, true);
  geometries.push(hemGeo);
  const hemBand = new THREE.Mesh(hemGeo, hemMat);

  // ── 6. Soft Contact Shadow Plane flush beneath the pedestal base ──────────
  const shadowGeo = new THREE.PlaneGeometry(2.8, 2.8);
  shadowGeo.rotateX(-Math.PI / 2);
  geometries.push(shadowGeo);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: options.shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  materials.push(shadowMat);
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.set(0, -1.598, 0);

  group.add(
    neckMesh,
    pelvisMesh,
    armRightMesh,
    armLeftMesh,
    coreFront,
    coreBack,
    poleMesh,
    poleCollarTop,
    baseDisc,
    baseRim,
    frontMesh,
    backMesh,
    shoulderYokeMesh,
    shoulderCapRight,
    shoulderCapLeft,
    sleeveRightMesh,
    sleeveLeftMesh,
    sleeveRightInner,
    sleeveLeftInner,
    cuffRight,
    cuffLeft,
    collarBase,
    collarTrimTop,
    collarTrimLow,
    hemBand
  );

  group.position.set(0, 0.04, 0);

  return {
    group,
    frontMesh,
    backMesh,
    sleeveRightMesh,
    sleeveLeftMesh,
    shadowPlane,
    applyUniformColors: (uniform: UniformDefinition) => {
      collarBaseMat.color.set(uniform.colors.collarBase);
      collarTrimMat.color.set(uniform.colors.collarTrim);
      shoulderBridgeMat.color.set(uniform.colors.shoulderBridge);
      hemMat.color.set(uniform.colors.hemColor);
      innerMat.color.set(uniform.colors.innerColor);
      cuffEdgeMat.color.set(uniform.colors.cuffBase);
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
