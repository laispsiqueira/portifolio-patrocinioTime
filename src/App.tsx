/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Box, LayoutGrid } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomDock, type DockTab } from './components/BottomDock';
import { ExportModal } from './components/ExportModal';
import {
  Jersey2DView,
  type Jersey2DViewHandle,
} from './components/Jersey2DView';
import {
  JerseyViewport,
  type JerseyViewportHandle,
} from './components/JerseyViewport';
import { TopBar } from './components/TopBar';
import { SPONSOR_SLOTS, formatBRL, getSlotPrice } from './data/sponsorSlots';
import {
  UNIFORM_CATEGORIES,
  UNIFORM_ROLES,
  getUniformBySelection,
} from './data/uniforms';
import type {
  CameraPresetId,
  CustomizationsMap,
  ExportMode,
  PriceOverridesMap,
  SlotCustomization,
  SponsorSlot,
  UniformCategory,
  UniformRole,
  UploadedLogo,
} from './types/jersey';

const STORAGE_KEY = 'sao-jose-futsal-jersey-draft-v3';
const LEGACY_STORAGE_KEY = 'sao-jose-futsal-jersey-draft-v2';
const ACCEPTED_TYPES = new Set([
  'image/png',
  'image/svg+xml',
  'image/jpeg',
  'image/webp',
]);
const MAX_FILE_BYTES = 6 * 1024 * 1024;

function cleanLogoName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const spaced = withoutExt.replace(/[-_]+/g, ' ').trim();
  return spaced || 'Patrocinador';
}

function makeLogoId(): string {
  return `logo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

interface DraftState {
  logoLibrary: UploadedLogo[];
  customizations: CustomizationsMap;
  priceOverrides: PriceOverridesMap;
  shirtNumber: string;
  category: UniformCategory;
  role: UniformRole;
}

function readInitialDraft(): DraftState {
  const empty: DraftState = {
    logoLibrary: [],
    customizations: {},
    priceOverrides: {},
    shirtNumber: '27',
    category: 'treino',
    role: 'atleta',
  };

  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return empty;

    const parsed = JSON.parse(raw) as Partial<DraftState>;
    const logoLibrary = Array.isArray(parsed.logoLibrary) ? parsed.logoLibrary : [];
    const logoById = new Map(logoLibrary.map((l) => [l.id, l]));

    const rawCustom = parsed.customizations || {};
    const customizations: CustomizationsMap = {};
    for (const [slotId, item] of Object.entries(rawCustom)) {
      if (!item) continue;
      const linked = item.logoId ? logoById.get(item.logoId) : undefined;
      const resolvedUrl = linked?.imageDataUrl || item.imageDataUrl || '';
      if (!resolvedUrl) continue;
      customizations[slotId] = {
        ...item,
        imageDataUrl: resolvedUrl,
      };
    }

    return {
      logoLibrary,
      customizations,
      priceOverrides:
        parsed.priceOverrides && typeof parsed.priceOverrides === 'object'
          ? parsed.priceOverrides
          : {},
      shirtNumber: typeof parsed.shirtNumber === 'string' ? parsed.shirtNumber : '27',
      category: parsed.category === 'jogo' ? 'jogo' : 'treino',
      role:
        parsed.role === 'goleiro' || parsed.role === 'ct' ? parsed.role : 'atleta',
    };
  } catch {
    return empty;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_error'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('image_error'));
    img.onload = () => resolve(img);
    img.src = dataUrl;
  });
}

export default function App() {
  const initialDraft = useMemo(() => readInitialDraft(), []);
  const viewportRef = useRef<JerseyViewportHandle | null>(null);
  const view2DRef = useRef<Jersey2DViewHandle | null>(null);

  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [uniformCategory, setUniformCategory] = useState<UniformCategory>(
    initialDraft.category
  );
  const [uniformRole, setUniformRole] = useState<UniformRole>(initialDraft.role);
  const activeUniform = useMemo(
    () => getUniformBySelection(uniformCategory, uniformRole),
    [uniformCategory, uniformRole]
  );

  const [logoLibrary, setLogoLibrary] = useState<UploadedLogo[]>(
    initialDraft.logoLibrary
  );
  const [activeLogoId, setActiveLogoId] = useState<string | null>(null);
  const [customizations, setCustomizations] = useState<CustomizationsMap>(
    initialDraft.customizations
  );
  const [priceOverrides, setPriceOverrides] = useState<PriceOverridesMap>(
    initialDraft.priceOverrides
  );
  const [imageMap, setImageMap] = useState<Record<string, HTMLImageElement>>({});
  const [shirtNumber, setShirtNumber] = useState<string>(initialDraft.shirtNumber);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('front');
  const [cameraTrigger, setCameraTrigger] = useState<number>(0);

  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<DockTab>('logos');
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'error' } | null>(
    null
  );

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'info' | 'error' = 'info') => {
      setToast({ message, tone });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3400);
    },
    []
  );

  const activeLogo = useMemo(
    () => logoLibrary.find((l) => l.id === activeLogoId) || null,
    [logoLibrary, activeLogoId]
  );

  // Hydrate HTMLImageElement objects for any saved draft data URLs
  useEffect(() => {
    Object.entries(customizations).forEach(([slotId, custom]) => {
      if (imageMap[slotId]) return;
      const img = new Image();
      img.onload = () => {
        setImageMap((prev) => ({ ...prev, [slotId]: img }));
      };
      img.src = custom.imageDataUrl;
    });
  }, [customizations, imageMap]);

  // Persist draft locally — deduplicate image data by storing dataUrl only inside logoLibrary when linked
  useEffect(() => {
    try {
      const compactCustomizations: CustomizationsMap = {};
      for (const [slotId, item] of Object.entries(customizations)) {
        compactCustomizations[slotId] = item.logoId
          ? { ...item, imageDataUrl: '' }
          : item;
      }
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          logoLibrary,
          customizations: compactCustomizations,
          priceOverrides,
          shirtNumber,
          category: uniformCategory,
          role: uniformRole,
        })
      );
    } catch {
      // Gracefully skip if localStorage quota is exceeded by large images
    }
  }, [logoLibrary, customizations, priceOverrides, shirtNumber, uniformCategory, uniformRole]);

  // Keyboard shortcuts: H toggles dock, Escape exits modal/placement/slot editor
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isInput) return;

      if (event.key === 'Escape') {
        if (exportOpen) {
          setExportOpen(false);
        } else if (activeLogoId) {
          setActiveLogoId(null);
        } else if (selectedSlotId) {
          setSelectedSlotId(null);
        }
      } else if (event.key === 'h' || event.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exportOpen, activeLogoId, selectedSlotId]);

  const selectedSlot = useMemo(
    () => SPONSOR_SLOTS.find((s) => s.id === selectedSlotId) || null,
    [selectedSlotId]
  );

  const totalFilledValue = useMemo(
    () =>
      SPONSOR_SLOTS.reduce((sum, slot) => {
        if (!customizations[slot.id]) return sum;
        return sum + getSlotPrice(slot, priceOverrides);
      }, 0),
    [customizations, priceOverrides]
  );

  const handleSelectPreset = useCallback((preset: CameraPresetId) => {
    setViewMode('3d');
    setCameraPreset(preset);
    setCameraTrigger((n) => n + 1);
    setAutoRotate(preset === 'orbit');
  }, []);

  const handleAssignLogoToSlot = useCallback(
    async (slotId: string, logoId: string) => {
      const logo = logoLibrary.find((l) => l.id === logoId);
      const slot = SPONSOR_SLOTS.find((s) => s.id === slotId);
      if (!logo || !slot) return;

      try {
        const img = await loadImageElement(logo.imageDataUrl);
        setImageMap((prev) => ({ ...prev, [slotId]: img }));
        setCustomizations((prev) => ({
          ...prev,
          [slotId]: {
            logoId: logo.id,
            imageDataUrl: logo.imageDataUrl,
            fileName: logo.name,
            scale: prev[slotId]?.scale ?? 1,
            offsetX: prev[slotId]?.offsetX ?? 0,
            offsetY: prev[slotId]?.offsetY ?? 0,
            tintMode: prev[slotId]?.tintMode ?? slot.defaultTint ?? 'original',
          },
        }));
        setSelectedSlotId(slotId);
        const price = getSlotPrice(slot, priceOverrides);
        showToast(
          `"${logo.name}" aplicada em ${slot.shortLabel} (${formatBRL(price)}).`
        );
      } catch {
        showToast('Não foi possível aplicar esta imagem.', 'error');
      }
    },
    [logoLibrary, priceOverrides, showToast]
  );

  const handleSelectSlot = useCallback(
    (slot: SponsorSlot | null) => {
      if (!slot) {
        setSelectedSlotId(null);
        return;
      }
      setDockCollapsed(false);

      // If a logo is armed from the library, clicking any slot stamps it right onto the jersey!
      if (activeLogoId) {
        void handleAssignLogoToSlot(slot.id, activeLogoId);
        if (viewMode === '3d') {
          setAutoRotate(false);
          setCameraPreset(slot.cameraPreset);
          setCameraTrigger((n) => n + 1);
        }
        return;
      }

      setActiveTab(slot.tab);
      setSelectedSlotId(slot.id);
      if (viewMode === '3d') {
        setAutoRotate(false);
        setCameraPreset(slot.cameraPreset);
        setCameraTrigger((n) => n + 1);
      }
    },
    [activeLogoId, handleAssignLogoToSlot, viewMode]
  );

  const handleUploadLibraryFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      const added: UploadedLogo[] = [];
      let skipped = 0;

      for (const file of list) {
        const isValidType =
          ACCEPTED_TYPES.has(file.type) || file.name.toLowerCase().endsWith('.svg');
        if (!isValidType || file.size > MAX_FILE_BYTES) {
          skipped += 1;
          continue;
        }
        try {
          const dataUrl = await readFileAsDataUrl(file);
          await loadImageElement(dataUrl);
          added.push({
            id: makeLogoId(),
            name: cleanLogoName(file.name),
            imageDataUrl: dataUrl,
            createdAt: Date.now(),
          });
        } catch {
          skipped += 1;
        }
      }

      if (added.length > 0) {
        setLogoLibrary((prev) => [...prev, ...added]);
        setDockCollapsed(false);
        setActiveTab('logos');
        if (added.length === 1) {
          setActiveLogoId(added[0].id);
          showToast(
            `"${added[0].name}" pronta. Clique em qualquer espaço na camisa para posicionar.`
          );
        } else {
          showToast(
            `${added.length} logos enviadas${
              skipped > 0 ? ` (${skipped} ignorada(s))` : ''
            }. Clique em uma logo e depois na camisa.`
          );
        }
      } else {
        showToast(
          'Nenhum arquivo válido. Use imagens PNG, SVG, JPG ou WebP de até 6 MB.',
          'error'
        );
      }
    },
    [showToast]
  );

  const handleUploadLogoToSlot = useCallback(
    async (slotId: string, file: File) => {
      if (!ACCEPTED_TYPES.has(file.type) && !file.name.toLowerCase().endsWith('.svg')) {
        showToast('Formato não suportado. Use PNG, SVG, JPG ou WebP.', 'error');
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        showToast('Arquivo muito grande. Envie uma imagem de até 6 MB.', 'error');
        return;
      }

      try {
        const dataUrl = await readFileAsDataUrl(file);
        const img = await loadImageElement(dataUrl);
        const newLogo: UploadedLogo = {
          id: makeLogoId(),
          name: cleanLogoName(file.name),
          imageDataUrl: dataUrl,
          createdAt: Date.now(),
        };
        const slot = SPONSOR_SLOTS.find((s) => s.id === slotId);

        setLogoLibrary((prev) => [...prev, newLogo]);
        setImageMap((prev) => ({ ...prev, [slotId]: img }));
        setCustomizations((prev) => ({
          ...prev,
          [slotId]: {
            logoId: newLogo.id,
            imageDataUrl: dataUrl,
            fileName: newLogo.name,
            scale: prev[slotId]?.scale ?? 1,
            offsetX: prev[slotId]?.offsetX ?? 0,
            offsetY: prev[slotId]?.offsetY ?? 0,
            tintMode: prev[slotId]?.tintMode ?? slot?.defaultTint ?? 'original',
          },
        }));
        const price = slot ? getSlotPrice(slot, priceOverrides) : 0;
        showToast(
          `"${newLogo.name}" aplicada em ${
            slot ? `${slot.shortLabel} (${formatBRL(price)})` : 'cota selecionada'
          }.`
        );
      } catch {
        showToast('Não foi possível ler a imagem selecionada.', 'error');
      }
    },
    [priceOverrides, showToast]
  );

  const handleRemoveLibraryLogo = useCallback(
    (logoId: string) => {
      setLogoLibrary((prev) => prev.filter((l) => l.id !== logoId));
      setActiveLogoId((prev) => (prev === logoId ? null : prev));

      const removedSlotIds: string[] = [];
      setCustomizations((prev) => {
        const next: CustomizationsMap = {};
        for (const [slotId, item] of Object.entries(prev)) {
          if (item.logoId === logoId) {
            removedSlotIds.push(slotId);
          } else {
            next[slotId] = item;
          }
        }
        return next;
      });
      if (removedSlotIds.length > 0) {
        setImageMap((prev) => {
          const next = { ...prev };
          removedSlotIds.forEach((id) => delete next[id]);
          return next;
        });
      }
      showToast('Logo removida da biblioteca.');
    },
    [showToast]
  );

  const handleUpdateSlot = useCallback(
    (slotId: string, patch: Partial<SlotCustomization>) => {
      setCustomizations((prev) => {
        const current = prev[slotId];
        if (!current) return prev;
        return {
          ...prev,
          [slotId]: { ...current, ...patch },
        };
      });
    },
    []
  );

  const handleUpdateSlotPrice = useCallback(
    (slotId: string, price: number | null) => {
      setPriceOverrides((prev) => {
        const next = { ...prev };
        if (price === null) {
          delete next[slotId];
        } else {
          next[slotId] = price;
        }
        return next;
      });
      showToast(price === null ? 'Valor padrão restaurado.' : `Valor atualizado para ${formatBRL(price)}.`);
    },
    [showToast]
  );

  const handleResetAllPrices = useCallback(() => {
    setPriceOverrides({});
    showToast('Valores de todas as cotas restaurados para o padrão.');
  }, [showToast]);

  const handleRemoveLogo = useCallback(
    (slotId: string) => {
      setCustomizations((prev) => {
        const next = { ...prev };
        delete next[slotId];
        return next;
      });
      setImageMap((prev) => {
        const next = { ...prev };
        delete next[slotId];
        return next;
      });
      showToast('Logo removida da cota.');
    },
    [showToast]
  );

  const handleClearAll = useCallback(() => {
    setLogoLibrary([]);
    setActiveLogoId(null);
    setCustomizations({});
    setImageMap({});
    setSelectedSlotId(null);
    showToast('Todas as logos foram removidas.');
  }, [showToast]);

  const handleExport = useCallback(
    async (mode: ExportMode, includeGuides: boolean) => {
      try {
        if (viewMode === '2d') {
          await view2DRef.current?.exportFlatPng(mode, includeGuides);
        } else {
          await viewportRef.current?.exportPng(mode, includeGuides);
        }
        setExportOpen(false);
        showToast('Imagem PNG exportada com sucesso.');
      } catch {
        showToast('Erro ao gerar a imagem. Tente novamente.', 'error');
      }
    },
    [viewMode, showToast]
  );

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F4F6FA]">
      <TopBar
        viewMode={viewMode}
        activePreset={cameraPreset}
        onSelectPreset={handleSelectPreset}
        onOpenExport={() => setExportOpen(true)}
      />

      <main className="relative flex-1 overflow-hidden">
        {/* Compact uniform & view switcher: horizontal toolbar in 2D mode, clean top-left stack in 3D mode */}
        <div
          className={
            viewMode === '2d'
              ? 'absolute inset-x-0 top-3 z-10 flex flex-wrap items-center justify-center gap-2 px-4 md:top-4 md:gap-3'
              : 'absolute left-4 top-3.5 z-10 flex flex-col gap-2 md:left-7 md:top-5'
          }
        >
          {viewMode === '3d' && (
            <div>
              <h1 className="font-display text-xl font-extrabold leading-tight tracking-tight text-[#151738] md:text-2xl">
                {activeUniform.name}
              </h1>
              <p className="text-xs text-slate-500">{activeUniform.subtitle}</p>
            </div>
          )}

          <div
            className={
              viewMode === '2d'
                ? 'flex flex-wrap items-center justify-center gap-2'
                : 'flex flex-col items-start gap-1.5'
            }
          >
            <div className="flex items-center gap-1.5">
              {/* View mode toggle: 3D | 2D */}
              <div
                role="tablist"
                aria-label="Modo de visualização"
                className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5 shadow-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === '3d'}
                  onClick={() => setViewMode('3d')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === '3d'
                      ? 'bg-[#151738] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#151738]'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>3D</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === '2d'}
                  onClick={() => setViewMode('2d')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === '2d'
                      ? 'bg-[#151738] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#151738]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>2D</span>
                </button>
              </div>

              {/* Category toggle: Treino | Jogo */}
              <div
                role="tablist"
                aria-label="Tipo de uniforme"
                className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5 shadow-xs"
              >
                {UNIFORM_CATEGORIES.map((cat) => {
                  const isActive = uniformCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setUniformCategory(cat.id)}
                      className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isActive
                          ? 'bg-[#1020A0] text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-[#151738]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Role toggle: Atleta | Goleiro | C. Técnica with live color swatch */}
            <div
              role="tablist"
              aria-label="Visão do uniforme"
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5 shadow-xs"
            >
              {UNIFORM_ROLES.map((r) => {
                const isActive = uniformRole === r.id;
                const preview = getUniformBySelection(uniformCategory, r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setUniformRole(r.id)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#FEF6E0] text-[#151738] ring-1 ring-inset ring-[#F2B01E]'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-[#151738]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300/70"
                      style={{
                        background: `linear-gradient(135deg, ${preview.swatchPrimary} 50%, ${preview.swatchSecondary} 50%)`,
                      }}
                    />
                    <span>{r.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {viewMode === '3d' ? (
          <JerseyViewport
            ref={viewportRef}
            uniform={activeUniform}
            customizations={customizations}
            imageMap={imageMap}
            priceOverrides={priceOverrides}
            activeLogoName={activeLogo?.name ?? null}
            showGuides={showGuides}
            autoRotate={autoRotate}
            shirtNumber={shirtNumber}
            selectedSlotId={selectedSlotId}
            cameraPreset={cameraPreset}
            cameraTrigger={cameraTrigger}
            onSelectSlot={handleSelectSlot}
          />
        ) : (
          <Jersey2DView
            ref={view2DRef}
            uniform={activeUniform}
            customizations={customizations}
            imageMap={imageMap}
            priceOverrides={priceOverrides}
            activeLogoName={activeLogo?.name ?? null}
            showGuides={showGuides}
            shirtNumber={shirtNumber}
            selectedSlotId={selectedSlotId}
            onSelectSlot={handleSelectSlot}
          />
        )}

        <BottomDock
          collapsed={dockCollapsed}
          onToggleCollapsed={() => setDockCollapsed((prev) => !prev)}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          logoLibrary={logoLibrary}
          activeLogoId={activeLogoId}
          onSelectActiveLogo={setActiveLogoId}
          onUploadLibraryFiles={handleUploadLibraryFiles}
          onRemoveLibraryLogo={handleRemoveLibraryLogo}
          onAssignLogoToSlot={handleAssignLogoToSlot}
          customizations={customizations}
          priceOverrides={priceOverrides}
          onUpdateSlotPrice={handleUpdateSlotPrice}
          onResetAllPrices={handleResetAllPrices}
          selectedSlot={selectedSlot}
          onSelectSlot={handleSelectSlot}
          onUploadLogoToSlot={handleUploadLogoToSlot}
          onUpdateSlot={handleUpdateSlot}
          onRemoveLogo={handleRemoveLogo}
          onClearAll={handleClearAll}
          showGuides={showGuides}
          onToggleGuides={() => setShowGuides((prev) => !prev)}
          autoRotate={autoRotate}
          onToggleAutoRotate={() => setAutoRotate((prev) => !prev)}
          shirtNumber={shirtNumber}
          onChangeShirtNumber={setShirtNumber}
          onSelectPreset={handleSelectPreset}
        />

        {/* Quiet feedback toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed right-5 top-20 z-40 rounded-lg border px-4 py-2.5 text-xs font-semibold shadow-md transition-opacity ${
              toast.tone === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-[#1020A0]/20 bg-[#151738] text-white'
            }`}
          >
            {toast.message}
          </div>
        )}
      </main>

      <ExportModal
        open={exportOpen}
        filledCount={Object.keys(customizations).length}
        totalSlots={SPONSOR_SLOTS.length}
        totalValue={totalFilledValue}
        defaultIncludeGuides={showGuides}
        onClose={() => setExportOpen(false)}
        onExport={handleExport}
      />
    </div>
  );
}
