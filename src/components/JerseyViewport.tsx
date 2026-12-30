import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMERA_PRESETS,
  SPONSOR_SLOTS,
  findSlotAtNormalizedUV,
  formatBRL,
  getSlotPrice,
} from '../data/sponsorSlots';
import { createJerseyRig, type JerseyRig } from '../three/jerseyGeometry';
import {
  SLEEVE_TEX_HEIGHT,
  SLEEVE_TEX_WIDTH,
  TORSO_TEX_HEIGHT,
  TORSO_TEX_WIDTH,
  createContactShadowCanvas,
  createDryFitFabricCanvas,
  renderJerseySurface,
} from '../three/jerseyTextures';
import type {
  CameraPresetId,
  CustomizationsMap,
  ExportMode,
  PriceOverridesMap,
  SponsorSlot,
  SurfaceId,
  UniformDefinition,
} from '../types/jersey';

export interface JerseyViewportHandle {
  exportPng: (mode: ExportMode, includeGuides: boolean) => Promise<void>;
}

interface JerseyViewportProps {
  uniform: UniformDefinition;
  customizations: CustomizationsMap;
  imageMap: Record<string, HTMLImageElement>;
  priceOverrides: PriceOverridesMap;
  activeLogoName: string | null;
  showGuides: boolean;
  autoRotate: boolean;
  shirtNumber: string;
  selectedSlotId: string | null;
  cameraPreset: CameraPresetId;
  cameraTrigger: number;
  onSelectSlot: (slot: SponsorSlot) => void;
}

const _pointer = new THREE.Vector2();
const _targetCamPos = new THREE.Vector3();
const _targetControlsPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const JerseyViewport = forwardRef<JerseyViewportHandle, JerseyViewportProps>(
  function JerseyViewport(
    {
      uniform,
      customizations,
      imageMap,
      priceOverrides,
      activeLogoName,
      showGuides,
      autoRotate,
      shirtNumber,
      selectedSlotId,
      cameraPreset,
      cameraTrigger,
      onSelectSlot,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);
    const [webglUnavailable, setWebglUnavailable] = useState(false);
    const [hoveredSlot, setHoveredSlot] = useState<{
      slot: SponsorSlot;
      x: number;
      y: number;
    } | null>(null);

    // Keep fresh React props inside refs so the WebGL scene mounts exactly once
    const propsRef = useRef({
      uniform,
      customizations,
      imageMap,
      priceOverrides,
      showGuides,
      autoRotate,
      shirtNumber,
      selectedSlotId,
      onSelectSlot,
    });
    propsRef.current = {
      uniform,
      customizations,
      imageMap,
      priceOverrides,
      showGuides,
      autoRotate,
      shirtNumber,
      selectedSlotId,
      onSelectSlot,
    };

    const hoveredSlotIdRef = useRef<string | null>(null);
    const sceneApiRef = useRef<{
      redrawAll: (overrideGuides?: boolean, overrideSelected?: string | null) => void;
      flyToPreset: (presetId: CameraPresetId) => void;
      setAutoRotateEnabled: (enabled: boolean) => void;
      exportPng: (mode: ExportMode, includeGuides: boolean) => Promise<void>;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      exportPng: async (mode: ExportMode, includeGuides: boolean) => {
        if (!sceneApiRef.current) return;
        await sceneApiRef.current.exportPng(mode, includeGuides);
      },
    }));

    // Mount Three.js scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          alpha: true,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const handleContextLost = (event: Event) => {
        event.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();

      // Studio environment reflections for natural fabric sheen and golden collar trim
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmremGenerator.dispose();

      // Light, balanced 3-point photography studio rig (warm key, cool hemisphere, crisp rim)
      const hemiLight = new THREE.HemisphereLight('#f2f6ff', '#d5dce8', 0.92);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight('#fff8ec', 1.65);
      keyLight.position.set(3.2, 4.2, 4.8);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 14;
        keyLight.shadow.camera.left = -2.6;
        keyLight.shadow.camera.right = 2.6;
        keyLight.shadow.camera.top = 2.6;
        keyLight.shadow.camera.bottom = -2.6;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.02;
      }
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight('#dce8ff', 0.85);
      fillLight.position.set(-4.0, 2.0, -3.5);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight('#ffffff', 0.95);
      rimLight.position.set(0.4, 2.8, -4.6);
      scene.add(rimLight);

      const camera = new THREE.PerspectiveCamera(
        36,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.1,
        40
      );
      const startPreset = CAMERA_PRESETS.front;
      camera.position.set(...startPreset.position);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...startPreset.target);
      controls.enablePan = false;
      controls.enableDamping = !isSoftwareGl && !prefersReducedMotion;
      controls.dampingFactor = 0.065;
      controls.minDistance = 2.4;
      controls.maxDistance = 8.2;
      controls.minPolarAngle = Math.PI * 0.22;
      controls.maxPolarAngle = Math.PI * 0.72;
      controls.autoRotate = !isSoftwareGl && !prefersReducedMotion && propsRef.current.autoRotate;
      controls.autoRotateSpeed = 1.65;
      controls.update();

      // Create 4 high-resolution procedural canvases for crisp UV mapping
      const canvases: Record<SurfaceId, HTMLCanvasElement> = {
        front: document.createElement('canvas'),
        back: document.createElement('canvas'),
        sleeveRight: document.createElement('canvas'),
        sleeveLeft: document.createElement('canvas'),
      };
      canvases.front.width = TORSO_TEX_WIDTH;
      canvases.front.height = TORSO_TEX_HEIGHT;
      canvases.back.width = TORSO_TEX_WIDTH;
      canvases.back.height = TORSO_TEX_HEIGHT;
      canvases.sleeveRight.width = SLEEVE_TEX_WIDTH;
      canvases.sleeveRight.height = SLEEVE_TEX_HEIGHT;
      canvases.sleeveLeft.width = SLEEVE_TEX_WIDTH;
      canvases.sleeveLeft.height = SLEEVE_TEX_HEIGHT;

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const createCanvasTex = (c: HTMLCanvasElement) => {
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        return tex;
      };

      const textures: Record<SurfaceId, THREE.CanvasTexture> = {
        front: createCanvasTex(canvases.front),
        back: createCanvasTex(canvases.back),
        sleeveRight: createCanvasTex(canvases.sleeveRight),
        sleeveLeft: createCanvasTex(canvases.sleeveLeft),
      };

      const bumpCanvas = createDryFitFabricCanvas(256);
      const fabricBumpTexture = new THREE.CanvasTexture(bumpCanvas);
      fabricBumpTexture.wrapS = THREE.RepeatWrapping;
      fabricBumpTexture.wrapT = THREE.RepeatWrapping;
      fabricBumpTexture.repeat.set(9, 11);

      const shadowCanvas = createContactShadowCanvas(256);
      const shadowTexture = new THREE.CanvasTexture(shadowCanvas);

      const jerseyRig: JerseyRig = createJerseyRig({
        frontTexture: textures.front,
        backTexture: textures.back,
        sleeveRightTexture: textures.sleeveRight,
        sleeveLeftTexture: textures.sleeveLeft,
        fabricBumpTexture,
        shadowTexture,
        initialUniform: propsRef.current.uniform,
      });

      scene.add(jerseyRig.group);
      scene.add(jerseyRig.shadowPlane);

      const interactiveMeshes: THREE.Mesh[] = [
        jerseyRig.frontMesh,
        jerseyRig.backMesh,
        jerseyRig.sleeveRightMesh,
        jerseyRig.sleeveLeftMesh,
      ];

      // Camera transition state
      let transitioning = false;
      let lastTime = performance.now();

      // Coalesced render scheduling with software-WebGL pacing
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      function afterDraw(cb: () => void) {
        if (disposed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || !gl.fenceSync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function redrawAll(overrideGuides?: boolean, overrideSelected?: string | null) {
        const current = propsRef.current;
        const useGuides =
          overrideGuides !== undefined ? overrideGuides : current.showGuides;
        const useSelected =
          overrideSelected !== undefined ? overrideSelected : current.selectedSlotId;
        const useHover = overrideGuides === false ? null : hoveredSlotIdRef.current;

        jerseyRig.applyUniformColors(current.uniform);

        (['front', 'back', 'sleeveRight', 'sleeveLeft'] as SurfaceId[]).forEach(
          (surface) => {
            renderJerseySurface({
              surface,
              canvas: canvases[surface],
              uniform: current.uniform,
              imageMap: current.imageMap,
              customizations: current.customizations,
              showGuides: useGuides,
              shirtNumber: current.shirtNumber,
              selectedSlotId: useSelected,
              hoveredSlotId: useHover,
              priceOverrides: current.priceOverrides,
            });
            textures[surface].needsUpdate = true;
          }
        );
        requestRender();
      }

      function requestRender() {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const now = performance.now();
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;

          let needsMore = false;

          if (transitioning) {
            const lambda = prefersReducedMotion ? 100 : 7.5;
            camera.position.x = THREE.MathUtils.damp(
              camera.position.x,
              _targetCamPos.x,
              lambda,
              dt
            );
            camera.position.y = THREE.MathUtils.damp(
              camera.position.y,
              _targetCamPos.y,
              lambda,
              dt
            );
            camera.position.z = THREE.MathUtils.damp(
              camera.position.z,
              _targetCamPos.z,
              lambda,
              dt
            );

            controls.target.x = THREE.MathUtils.damp(
              controls.target.x,
              _targetControlsPos.x,
              lambda,
              dt
            );
            controls.target.y = THREE.MathUtils.damp(
              controls.target.y,
              _targetControlsPos.y,
              lambda,
              dt
            );
            controls.target.z = THREE.MathUtils.damp(
              controls.target.z,
              _targetControlsPos.z,
              lambda,
              dt
            );

            const distPos = camera.position.distanceTo(_targetCamPos);
            const distTgt = controls.target.distanceTo(_targetControlsPos);
            if (distPos < 0.015 && distTgt < 0.015) {
              camera.position.copy(_targetCamPos);
              controls.target.copy(_targetControlsPos);
              transitioning = false;
            } else {
              needsMore = true;
            }
          }

          if (controls.autoRotate && !isSoftwareGl && !prefersReducedMotion) {
            needsMore = true;
          }

          controls.update();
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (renderDirty || needsMore) {
              requestRender();
            }
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      controls.addEventListener('start', () => {
        // Immediately yield to user dragging so camera never fights pointer input
        transitioning = false;
      });
      controls.addEventListener('change', () => {
        requestRender();
      });

      function flyToPreset(presetId: CameraPresetId) {
        const preset = CAMERA_PRESETS[presetId];
        _targetCamPos.set(...preset.position);
        _targetControlsPos.set(...preset.target);
        if (isSoftwareGl || prefersReducedMotion) {
          camera.position.copy(_targetCamPos);
          controls.target.copy(_targetControlsPos);
          controls.update();
          transitioning = false;
          requestRender();
        } else {
          transitioning = true;
          requestRender();
        }
      }

      // Raycasting hover & click detection on the 4 customizable jersey surfaces
      const raycaster = new THREE.Raycaster();
      let pointerDownX = 0;
      let pointerDownY = 0;
      let lastRaycastAt = 0;

      const pickSlotAtPointer = (event: PointerEvent): SponsorSlot | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        _pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        _pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(_pointer, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        if (hits.length === 0) return null;

        const hit = hits[0];
        const surface = hit.object.userData.surface as SurfaceId | undefined;
        if (!surface || !hit.uv) return null;

        const nx = hit.uv.x;
        const ny = 1 - hit.uv.y; // flipY=true canvas top-left origin
        return findSlotAtNormalizedUV(surface, nx, ny);
      };

      const onPointerDown = (event: PointerEvent) => {
        pointerDownX = event.clientX;
        pointerDownY = event.clientY;
      };

      const onPointerMove = (event: PointerEvent) => {
        const now = performance.now();
        if (now - lastRaycastAt < 35) return;
        lastRaycastAt = now;

        const slot = pickSlotAtPointer(event);
        const nextId = slot ? slot.id : null;
        if (nextId !== hoveredSlotIdRef.current) {
          hoveredSlotIdRef.current = nextId;
          renderer.domElement.style.cursor = slot ? 'pointer' : 'grab';
          redrawAll();
        }

        if (slot) {
          setHoveredSlot({
            slot,
            x: event.clientX,
            y: event.clientY,
          });
        } else if (hoveredSlotIdRef.current === null) {
          setHoveredSlot(null);
        }
      };

      const onPointerLeave = () => {
        if (hoveredSlotIdRef.current !== null) {
          hoveredSlotIdRef.current = null;
          redrawAll();
        }
        setHoveredSlot(null);
        renderer.domElement.style.cursor = 'grab';
      };

      const onPointerUp = (event: PointerEvent) => {
        const travel = Math.hypot(
          event.clientX - pointerDownX,
          event.clientY - pointerDownY
        );
        // Only treat crisp taps/clicks (not drag orbits) as slot selection
        if (travel > 6) return;
        const slot = pickSlotAtPointer(event);
        if (slot) {
          propsRef.current.onSelectSlot(slot);
        }
      };

      renderer.domElement.style.cursor = 'grab';
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerleave', onPointerLeave);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // Resize handler
      const resizeObserver = new ResizeObserver(() => {
        if (!container || disposed) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      });
      resizeObserver.observe(container);

      // High-resolution PNG exporter (sync render directly before toDataURL)
      const downloadDataUrl = (dataUrl: string, filename: string) => {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      };

      const renderIsolatedShot = (
        presetId: 'front' | 'back' | 'current',
        includeGuides: boolean,
        outW: number,
        outH: number
      ): HTMLCanvasElement => {
        const savedPos = camera.position.clone();
        const savedTarget = controls.target.clone();
        const savedAutoRotate = controls.autoRotate;
        const savedAspect = camera.aspect;
        const savedWidth = container.clientWidth;
        const savedHeight = container.clientHeight;

        controls.autoRotate = false;
        redrawAll(includeGuides, null);

        renderer.setSize(outW, outH, false);
        camera.aspect = outW / outH;
        camera.updateProjectionMatrix();

        if (presetId !== 'current') {
          const zSign = presetId === 'front' ? 1 : -1;
          camera.position.set(0, 0.12, zSign * 4.45);
          controls.target.set(0, -0.18, 0);
        }
        controls.update();

        // Crisp light studio background baked into export canvas
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = outW;
        exportCanvas.height = outH;
        const ectx = exportCanvas.getContext('2d');
        if (ectx) {
          const bg = ectx.createRadialGradient(
            outW * 0.5,
            outH * 0.42,
            outW * 0.05,
            outW * 0.5,
            outH * 0.5,
            outW * 0.65
          );
          bg.addColorStop(0, '#FFFFFF');
          bg.addColorStop(1, '#EDF1F7');
          ectx.fillStyle = bg;
          ectx.fillRect(0, 0, outW, outH);

          renderer.render(scene, camera);
          ectx.drawImage(renderer.domElement, 0, 0, outW, outH);
        }

        // Restore live viewport camera & size
        renderer.setSize(savedWidth, savedHeight, false);
        camera.aspect = savedAspect;
        camera.updateProjectionMatrix();
        camera.position.copy(savedPos);
        controls.target.copy(savedTarget);
        controls.autoRotate = savedAutoRotate;
        controls.update();
        redrawAll();

        return exportCanvas;
      };

      const exportPng = async (mode: ExportMode, includeGuides: boolean) => {
        const suffix = includeGuides ? 'com-guias' : 'limpa';

        if (mode === 'board') {
          const boardW = 2400;
          const boardH = 1480;
          const board = document.createElement('canvas');
          board.width = boardW;
          board.height = boardH;
          const ctx = board.getContext('2d');
          if (!ctx) return;

          // Studio light background
          ctx.fillStyle = '#F4F6FA';
          ctx.fillRect(0, 0, boardW, boardH);

          // Top royal blue + gold accent bar
          ctx.fillStyle = '#1020A0';
          ctx.fillRect(0, 0, boardW, 128);
          ctx.fillStyle = '#F2B01E';
          ctx.fillRect(0, 128, boardW, 8);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 50px "Barlow Condensed", sans-serif';
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'left';
          ctx.fillText(
            `SÃO JOSÉ FUTSAL — ${propsRef.current.uniform.name.toUpperCase()}`,
            72,
            66
          );

          const filledSlots = SPONSOR_SLOTS.filter((s) =>
            Boolean(propsRef.current.customizations[s.id])
          );
          const totalFilledValue = filledSlots.reduce(
            (sum, s) => sum + getSlotPrice(s, propsRef.current.priceOverrides),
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

          const shotFront = renderIsolatedShot('front', includeGuides, 1080, 1140);
          const shotBack = renderIsolatedShot('back', includeGuides, 1080, 1140);

          // Clean white presentation cards for front & back
          const drawCard = (x: number, y: number, w: number, h: number, label: string, shot: HTMLCanvasElement) => {
            ctx.fillStyle = '#FFFFFF';
            ctx.strokeStyle = '#E2E8F0';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, 20);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.roundRect(x + 2, y + 2, w - 4, h - 78, 18);
            ctx.clip();
            ctx.drawImage(shot, x + 2, y + 2, w - 4, h - 78);
            ctx.restore();

            ctx.fillStyle = '#151738';
            ctx.font = '700 30px "Barlow Condensed", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(label, x + w * 0.5, y + h - 38);
          };

          drawCard(72, 188, 1096, 1180, 'VISTA FRONTAL E MANGAS', shotFront);
          drawCard(1232, 188, 1096, 1180, 'VISTA TRASEIRA', shotBack);

          // Quiet institutional footer
          ctx.fillStyle = '#64748B';
          ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            `Proposta visual gerada em ${new Date().toLocaleDateString('pt-BR')} · ${
              propsRef.current.uniform.hasNumber
                ? `Número frontal ${propsRef.current.shirtNumber || '27'}`
                : 'Comissão Técnica'
            }`,
            boardW * 0.5,
            boardH - 46
          );

          downloadDataUrl(
            board.toDataURL('image/png'),
            `sao-jose-futsal-${propsRef.current.uniform.id}-prancha-${suffix}.png`
          );
          return;
        }

        const outCanvas = renderIsolatedShot(
          mode,
          includeGuides,
          mode === 'current' ? 1600 : 1400,
          mode === 'current' ? 1200 : 1520
        );
        const nameMap = {
          current: 'vista-3d',
          front: 'frente',
          back: 'costas',
        };
        downloadDataUrl(
          outCanvas.toDataURL('image/png'),
          `sao-jose-futsal-${propsRef.current.uniform.id}-${nameMap[mode]}-${suffix}.png`
        );
      };

      sceneApiRef.current = {
        redrawAll,
        flyToPreset,
        setAutoRotateEnabled: (enabled: boolean) => {
          controls.autoRotate = !isSoftwareGl && !prefersReducedMotion && enabled;
          requestRender();
        },
        exportPng,
      };

      // Pre-warm shaders on hardware WebGL
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Initial render
      redrawAll();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener(
          'webglcontextrestored',
          handleContextRestored
        );
        controls.dispose();
        jerseyRig.dispose();
        Object.values(textures).forEach((t) => t.dispose());
        fabricBumpTexture.dispose();
        shadowTexture.dispose();
        envTexture.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        sceneApiRef.current = null;
      };
    }, []);

    // Redraw textures whenever uniform or customization state changes
    useEffect(() => {
      sceneApiRef.current?.redrawAll();
    }, [uniform, customizations, imageMap, priceOverrides, showGuides, shirtNumber, selectedSlotId]);

    // Sync camera preset changes
    useEffect(() => {
      if (cameraTrigger === 0) return;
      sceneApiRef.current?.flyToPreset(cameraPreset);
    }, [cameraPreset, cameraTrigger]);

    // Sync auto-rotate toggle
    useEffect(() => {
      sceneApiRef.current?.setAutoRotateEnabled(autoRotate);
    }, [autoRotate]);

    if (webglUnavailable) {
      return (
        <div className="flex h-full w-full items-center justify-center studio-viewport-bg p-8">
          <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h2 className="font-display text-2xl font-bold text-[#151738]">
              Visualização 3D indisponível
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Seu navegador não suporta ou desativou WebGL. Ative a aceleração gráfica para girar e personalizar a camisa em 3D.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="relative h-full w-full overflow-hidden studio-viewport-bg">
        {/* Isolated WebGL mount container */}
        <div ref={mountRef} className="h-full w-full" />

        {contextLost && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#F4F6FA]/90">
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-4 text-sm font-medium text-[#151738] shadow-sm">
              Restaurando renderização 3D da camisa...
            </div>
          </div>
        )}

        {/* Lightweight hover tooltip directly following cursor when hovering a cutout */}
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
