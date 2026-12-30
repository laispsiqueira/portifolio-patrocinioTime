import {
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  ImagePlus,
  Pencil,
  RotateCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import {
  BACK_SLOTS,
  FRONT_SLOTS,
  SPONSOR_SLOTS,
  formatBRL,
  getSlotPrice,
} from '../data/sponsorSlots';
import type {
  CameraPresetId,
  CustomizationsMap,
  LogoTintMode,
  PriceOverridesMap,
  SlotCustomization,
  SponsorSlot,
  UploadedLogo,
} from '../types/jersey';

export type DockTab = 'logos' | 'front' | 'back' | 'settings';

interface BottomDockProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  activeTab: DockTab;
  onChangeTab: (tab: DockTab) => void;
  logoLibrary: UploadedLogo[];
  activeLogoId: string | null;
  onSelectActiveLogo: (logoId: string | null) => void;
  onUploadLibraryFiles: (files: FileList | File[]) => void;
  onRemoveLibraryLogo: (logoId: string) => void;
  onAssignLogoToSlot: (slotId: string, logoId: string) => void;
  customizations: CustomizationsMap;
  priceOverrides: PriceOverridesMap;
  onUpdateSlotPrice: (slotId: string, price: number | null) => void;
  onResetAllPrices: () => void;
  selectedSlot: SponsorSlot | null;
  onSelectSlot: (slot: SponsorSlot | null) => void;
  onUploadLogoToSlot: (slotId: string, file: File) => void;
  onUpdateSlot: (slotId: string, patch: Partial<SlotCustomization>) => void;
  onRemoveLogo: (slotId: string) => void;
  onClearAll: () => void;
  showGuides: boolean;
  onToggleGuides: () => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  shirtNumber: string;
  onChangeShirtNumber: (num: string) => void;
  onSelectPreset: (preset: CameraPresetId) => void;
}

export function BottomDock({
  collapsed,
  onToggleCollapsed,
  activeTab,
  onChangeTab,
  logoLibrary,
  activeLogoId,
  onSelectActiveLogo,
  onUploadLibraryFiles,
  onRemoveLibraryLogo,
  onAssignLogoToSlot,
  customizations,
  priceOverrides,
  onUpdateSlotPrice,
  onResetAllPrices,
  selectedSlot,
  onSelectSlot,
  onUploadLogoToSlot,
  onUpdateSlot,
  onRemoveLogo,
  onClearAll,
  showGuides,
  onToggleGuides,
  autoRotate,
  onToggleAutoRotate,
  shirtNumber,
  onChangeShirtNumber,
  onSelectPreset,
}: BottomDockProps) {
  const slotFileInputRef = useRef<HTMLInputElement | null>(null);
  const libraryFileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDraggingSlotFile, setIsDraggingSlotFile] = useState(false);
  const [isDraggingLibrary, setIsDraggingLibrary] = useState(false);
  const [dragOverSlotId, setDragOverSlotId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState('');

  useEffect(() => {
    setEditingPrice(false);
    if (selectedSlot) {
      setPriceDraft(String(getSlotPrice(selectedSlot, priceOverrides)));
    }
  }, [selectedSlot, priceOverrides]);

  const filledSlots = SPONSOR_SLOTS.filter((s) => Boolean(customizations[s.id]));
  const filledCount = filledSlots.length;
  const frontFilled = FRONT_SLOTS.filter((s) => Boolean(customizations[s.id])).length;
  const backFilled = BACK_SLOTS.filter((s) => Boolean(customizations[s.id])).length;
  const totalSoldValue = filledSlots.reduce(
    (sum, s) => sum + getSlotPrice(s, priceOverrides),
    0
  );
  const hasPriceOverrides = Object.keys(priceOverrides).length > 0;

  const currentSlots = activeTab === 'front' ? FRONT_SLOTS : BACK_SLOTS;
  const selectedCustom = selectedSlot ? customizations[selectedSlot.id] : undefined;
  const activeLogo = logoLibrary.find((l) => l.id === activeLogoId) || null;

  // Count how many slots currently use each library logo
  const usageCounts = logoLibrary.reduce<Record<string, number>>((acc, logo) => {
    acc[logo.id] = Object.values(customizations).filter(
      (c) => c.logoId === logo.id
    ).length;
    return acc;
  }, {});

  const handleLibraryDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingLibrary(false);
    if (event.dataTransfer.files?.length) {
      onUploadLibraryFiles(event.dataTransfer.files);
    }
  };

  const handleSlotEditorDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingSlotFile(false);
    if (!selectedSlot) return;

    const draggedLogoId = event.dataTransfer.getData('application/x-sj-logo-id');
    if (draggedLogoId) {
      onAssignLogoToSlot(selectedSlot.id, draggedLogoId);
      return;
    }

    const file = event.dataTransfer.files?.[0];
    if (file) {
      onUploadLogoToSlot(selectedSlot.id, file);
    }
  };

  const handleSlotChipDrop = (slot: SponsorSlot, event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragOverSlotId(null);

    const draggedLogoId = event.dataTransfer.getData('application/x-sj-logo-id');
    if (draggedLogoId) {
      onAssignLogoToSlot(slot.id, draggedLogoId);
      return;
    }

    const file = event.dataTransfer.files?.[0];
    if (file) {
      onUploadLogoToSlot(slot.id, file);
    }
  };

  const handleTabClick = (tab: DockTab) => {
    onChangeTab(tab);
    setConfirmClear(false);
    if (tab === 'front') {
      onSelectPreset('front');
      if (selectedSlot && selectedSlot.tab !== 'front') {
        onSelectSlot(null);
      }
    } else if (tab === 'back') {
      onSelectPreset('back');
      if (selectedSlot && selectedSlot.tab !== 'back') {
        onSelectSlot(null);
      }
    }
  };

  const handleSavePrice = () => {
    if (!selectedSlot) return;
    const cleaned = Number(priceDraft.replace(/[^\d]/g, ''));
    if (Number.isFinite(cleaned) && cleaned >= 0) {
      onUpdateSlotPrice(selectedSlot.id, cleaned === selectedSlot.price ? null : cleaned);
    }
    setEditingPrice(false);
  };

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center px-3 transition-transform duration-300 ease-out md:px-6 ${
        collapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
      }`}
    >
      {/* Hidden global multi-file input for batch logo upload */}
      <input
        ref={libraryFileInputRef}
        type="file"
        multiple
        accept="image/png,image/svg+xml,image/jpeg,image/webp"
        className="sr-only"
        onChange={(event) => {
          if (event.target.files?.length) {
            onUploadLibraryFiles(event.target.files);
          }
          event.target.value = '';
        }}
      />

      {/* Collapse / Expand tab attached cleanly to the top edge of the dock */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-[#1020A0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1020A0]"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mostrar controles</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ocultar controles</span>
          </>
        )}
      </button>

      {/* Main Dock Container — solid crisp white surface, zero backdrop-filter over WebGL */}
      <div className="pointer-events-auto w-full max-w-[1020px] rounded-xl border border-slate-200 bg-white shadow-[0_12px_32px_rgba(15,23,42,0.10)]">
        {/* Quiet active placement guidance bar when a logo from the library is selected */}
        {activeLogo && (
          <div className="flex items-center justify-between gap-3 rounded-t-xl border-b border-[#F2B01E]/40 bg-[#FEF6E0] px-4 py-2 text-xs text-[#151738]">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-6 w-9 shrink-0 items-center justify-center rounded border border-slate-200 bg-white p-0.5">
                <img
                  src={activeLogo.imageDataUrl}
                  alt=""
                  className="max-h-full max-w-full object-contain"
                />
              </span>
              <p className="truncate font-medium">
                Logo selecionada:{' '}
                <strong className="font-bold text-[#1020A0]">{activeLogo.name}</strong>
                <span className="hidden text-slate-600 sm:inline">
                  {' '}
                  — clique em qualquer espaço pontilhado na camisa (3D ou 2D) para posicionar
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectActiveLogo(null)}
              className="shrink-0 cursor-pointer rounded-md border border-[#151738]/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#151738] hover:bg-slate-50"
            >
              Concluir
            </button>
          </div>
        )}

        {/* Inline Selected Slot Editor Strip (keeps center 3D/2D jersey clear!) */}
        {selectedSlot && activeTab !== 'settings' && (
          <div
            className={`border-b border-slate-200 bg-[#F8FAFD] px-4 py-3 ${
              activeLogo ? '' : 'rounded-t-xl'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <h2 className="font-display text-lg font-bold leading-tight text-[#151738]">
                  {selectedSlot.label}
                </h2>

                {/* Sponsorship value badge with inline edit */}
                {!editingPrice ? (
                  <button
                    type="button"
                    onClick={() => setEditingPrice(true)}
                    title="Clique para editar o valor desta cota"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#F2B01E]/60 bg-[#FEF6E0] px-2 py-0.5 text-xs font-bold tabular-nums text-[#8A5A00] transition-colors hover:bg-[#FDE9B2]"
                  >
                    <span>{formatBRL(getSlotPrice(selectedSlot, priceOverrides))}</span>
                    <Pencil className="h-3 w-3 opacity-75" aria-hidden="true" />
                  </button>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSavePrice();
                    }}
                    className="inline-flex items-center gap-1"
                  >
                    <span className="text-xs font-semibold text-slate-500">R$</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      value={priceDraft}
                      onChange={(e) =>
                        setPriceDraft(e.target.value.replace(/[^\d]/g, ''))
                      }
                      className="w-24 rounded-md border border-[#1020A0] bg-white px-2 py-0.5 text-xs font-bold tabular-nums text-[#151738] focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Salvar valor"
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-[#1020A0] text-white hover:bg-[#0C187F]"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPrice(false)}
                      aria-label="Cancelar edição do valor"
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:text-[#151738]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                )}

                <p className="hidden text-xs text-slate-500 sm:inline">
                  {selectedSlot.sizeHint}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {selectedCustom && (
                  <button
                    type="button"
                    onClick={() => onRemoveLogo(selectedSlot.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Remover</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectSlot(null)}
                  aria-label="Fechar editor da cota"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-[#151738]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <input
              ref={slotFileInputRef}
              type="file"
              accept="image/png,image/svg+xml,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file && selectedSlot) {
                  onUploadLogoToSlot(selectedSlot.id, file);
                }
                event.target.value = '';
              }}
            />

            {!selectedCustom ? (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                {logoLibrary.length > 0 && (
                  <div className="dock-scroll flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
                    <span className="shrink-0 pr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Suas logos:
                    </span>
                    {logoLibrary.map((logo) => (
                      <button
                        key={logo.id}
                        type="button"
                        onClick={() => onAssignLogoToSlot(selectedSlot.id, logo.id)}
                        title={`Aplicar ${logo.name}`}
                        className="flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-[#151738] transition-colors hover:border-[#1020A0] hover:bg-[#F4F6FA]"
                      >
                        <img
                          src={logo.imageDataUrl}
                          alt=""
                          className="h-6 w-8 object-contain"
                        />
                        <span className="max-w-[84px] truncate">{logo.name}</span>
                      </button>
                    ))}
                  </div>
                )}

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingSlotFile(true);
                  }}
                  onDragLeave={() => setIsDraggingSlotFile(false)}
                  onDrop={handleSlotEditorDrop}
                  onClick={() => slotFileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      slotFileInputRef.current?.click();
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-2.5 text-xs font-semibold transition-colors ${
                    logoLibrary.length > 0 ? 'shrink-0' : 'flex-1 py-3.5'
                  } ${
                    isDraggingSlotFile
                      ? 'border-[#F2B01E] bg-[#FEF6E0] text-[#151738]'
                      : 'border-slate-300 bg-white text-[#1020A0] hover:border-[#1020A0] hover:bg-[#F4F6FA]'
                  }`}
                >
                  <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {logoLibrary.length > 0
                      ? 'Enviar nova logo'
                      : 'Clique ou arraste uma logo (PNG, SVG, JPG, WebP)'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-[auto_1fr_1fr_auto] md:items-center">
                {/* Preview & replace */}
                <button
                  type="button"
                  onClick={() => slotFileInputRef.current?.click()}
                  title="Clique para trocar o logotipo"
                  className={`group relative flex h-12 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-slate-200 p-1.5 transition-colors hover:border-[#F2B01E] ${
                    selectedCustom.tintMode === 'dark' ? 'bg-slate-100' : 'bg-[#151738]'
                  }`}
                >
                  <img
                    src={selectedCustom.imageDataUrl}
                    alt={`Logo em ${selectedSlot.shortLabel}`}
                    className={`max-h-full max-w-full object-contain ${
                      selectedCustom.tintMode === 'white'
                        ? 'brightness-0 invert'
                        : selectedCustom.tintMode === 'dark'
                        ? 'brightness-0'
                        : ''
                    }`}
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-[#151738]/75 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                    Trocar
                  </span>
                </button>

                {/* Scale slider */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor="logo-scale"
                      className="font-medium text-slate-600"
                    >
                      Escala
                    </label>
                    <span className="tabular-nums font-semibold text-[#151738]">
                      {Math.round(selectedCustom.scale * 100)}%
                    </span>
                  </div>
                  <input
                    id="logo-scale"
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    value={selectedCustom.scale}
                    onChange={(e) =>
                      onUpdateSlot(selectedSlot.id, {
                        scale: Number(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                {/* Horizontal & Vertical sliders */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor="logo-offset-x"
                        className="font-medium text-slate-600"
                      >
                        Horizontal
                      </label>
                      <span className="tabular-nums text-slate-500">
                        {Math.round(selectedCustom.offsetX * 100)}
                      </span>
                    </div>
                    <input
                      id="logo-offset-x"
                      type="range"
                      min={-0.35}
                      max={0.35}
                      step={0.01}
                      value={selectedCustom.offsetX}
                      onChange={(e) =>
                        onUpdateSlot(selectedSlot.id, {
                          offsetX: Number(e.target.value),
                        })
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor="logo-offset-y"
                        className="font-medium text-slate-600"
                      >
                        Vertical
                      </label>
                      <span className="tabular-nums text-slate-500">
                        {Math.round(selectedCustom.offsetY * 100)}
                      </span>
                    </div>
                    <input
                      id="logo-offset-y"
                      type="range"
                      min={-0.35}
                      max={0.35}
                      step={0.01}
                      value={selectedCustom.offsetY}
                      onChange={(e) =>
                        onUpdateSlot(selectedSlot.id, {
                          offsetY: Number(e.target.value),
                        })
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                </div>

                {/* Color treatment selector */}
                <div className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                  {(['original', 'white', 'dark'] as LogoTintMode[]).map((mode) => {
                    const active = selectedCustom.tintMode === mode;
                    const label =
                      mode === 'original'
                        ? 'Original'
                        : mode === 'white'
                        ? 'Branca'
                        : 'Escura';
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          onUpdateSlot(selectedSlot.id, { tintMode: mode })
                        }
                        className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-white text-[#1020A0] shadow-xs'
                            : 'text-slate-600 hover:text-[#151738]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Dock Primary Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5">
          <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#F1F5F9] p-1">
            <button
              type="button"
              onClick={() => handleTabClick('logos')}
              className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'logos'
                  ? 'bg-white text-[#1020A0] shadow-xs'
                  : 'text-slate-600 hover:text-[#151738]'
              }`}
            >
              Logos ({logoLibrary.length})
            </button>
            <button
              type="button"
              onClick={() => handleTabClick('front')}
              className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'front'
                  ? 'bg-white text-[#1020A0] shadow-xs'
                  : 'text-slate-600 hover:text-[#151738]'
              }`}
            >
              Frente ({frontFilled}/{FRONT_SLOTS.length})
            </button>
            <button
              type="button"
              onClick={() => handleTabClick('back')}
              className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'back'
                  ? 'bg-white text-[#1020A0] shadow-xs'
                  : 'text-slate-600 hover:text-[#151738]'
              }`}
            >
              Costas ({backFilled}/{BACK_SLOTS.length})
            </button>
            <button
              type="button"
              onClick={() => handleTabClick('settings')}
              className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'settings'
                  ? 'bg-white text-[#1020A0] shadow-xs'
                  : 'text-slate-600 hover:text-[#151738]'
              }`}
            >
              Ajustes
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {/* Live sponsorship total readout */}
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-[#F8FAFD] px-2.5 py-1">
              <span className="hidden tabular-nums text-slate-500 sm:inline">
                {filledCount}/{SPONSOR_SLOTS.length} cotas
              </span>
              <span className="hidden text-slate-300 sm:inline">·</span>
              <span className="tabular-nums font-bold text-[#1020A0]">
                {formatBRL(totalSoldValue)}
              </span>
            </div>

            <button
              type="button"
              onClick={onToggleGuides}
              className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
                showGuides
                  ? 'bg-[#FEF6E0] text-[#9A6A00]'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {showGuides ? (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {showGuides ? 'Guias e valores' : 'Guias ocultas'}
              </span>
            </button>
          </div>
        </div>

        {/* Dock Body */}
        {activeTab === 'logos' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingLibrary(true);
            }}
            onDragLeave={() => setIsDraggingLibrary(false)}
            onDrop={handleLibraryDrop}
            className={`dock-scroll flex items-center gap-2.5 overflow-x-auto px-4 py-3 transition-colors ${
              isDraggingLibrary ? 'bg-[#FEF6E0]/70' : ''
            }`}
          >
            {/* Always-visible batch upload trigger */}
            <button
              type="button"
              onClick={() => libraryFileInputRef.current?.click()}
              className={`flex h-[60px] shrink-0 cursor-pointer items-center gap-2.5 rounded-lg border-2 border-dashed px-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1020A0] ${
                isDraggingLibrary
                  ? 'border-[#F2B01E] bg-[#FEF6E0] text-[#151738]'
                  : 'border-[#1020A0]/40 bg-[#F4F6FA] text-[#1020A0] hover:border-[#1020A0] hover:bg-[#E8EDFA]'
              }`}
            >
              <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="whitespace-nowrap">
                <span className="block text-xs font-bold leading-tight">
                  Subir logos
                </span>
                <span className="block text-[10px] font-medium text-slate-500">
                  Vários arquivos
                </span>
              </div>
            </button>

            {logoLibrary.length === 0 ? (
              <div className="flex flex-1 items-center px-2 text-xs text-slate-500">
                Suba todos os logotipos dos patrocinadores de uma vez (PNG, SVG, JPG ou WebP) e depois clique ou arraste cada um para a posição desejada na camisa.
              </div>
            ) : (
              logoLibrary.map((logo) => {
                const isActive = activeLogoId === logo.id;
                const usedCount = usageCounts[logo.id] || 0;
                return (
                  <div
                    key={logo.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-sj-logo-id', logo.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className={`group relative flex h-[60px] shrink-0 items-center gap-2.5 rounded-lg border px-2.5 transition-colors ${
                      isActive
                        ? 'border-[#F2B01E] bg-[#FEF6E0] ring-1 ring-[#F2B01E]'
                        : 'border-slate-200 bg-white hover:border-[#1020A0]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectActiveLogo(isActive ? null : logo.id)}
                      className="flex h-full cursor-pointer items-center gap-2.5 text-left"
                    >
                      <span className="flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-100 bg-slate-50 p-1">
                        <img
                          src={logo.imageDataUrl}
                          alt={logo.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </span>
                      <div className="min-w-0 pr-3">
                        <span className="block max-w-[110px] truncate text-xs font-semibold text-[#151738]">
                          {logo.name}
                        </span>
                        <span className="block text-[10px] font-medium text-slate-500">
                          {isActive
                            ? 'Clique na camisa'
                            : usedCount > 0
                            ? `Em ${usedCount} cota${usedCount > 1 ? 's' : ''}`
                            : 'Clique p/ posicionar'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveLibraryLogo(logo.id);
                      }}
                      title="Remover da biblioteca"
                      aria-label={`Remover logo ${logo.name}`}
                      className="absolute right-1 top-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        ) : activeTab === 'settings' ? (
          <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-5">
              {/* Shirt number editor */}
              <div className="flex items-center gap-2.5">
                <label
                  htmlFor="shirt-number"
                  className="whitespace-nowrap text-xs font-semibold text-slate-700"
                >
                  Número frontal
                </label>
                <input
                  id="shirt-number"
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={shirtNumber}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                    onChangeShirtNumber(digits);
                  }}
                  placeholder="27"
                  className="font-display w-14 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-center text-lg font-bold tabular-nums text-[#151738] focus:border-[#1020A0] focus:outline-none"
                />
              </div>

              {/* Auto-rotate toggle */}
              <button
                type="button"
                onClick={onToggleAutoRotate}
                className={`inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  autoRotate
                    ? 'border-[#1020A0] bg-[#1020A0]/8 text-[#1020A0]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{autoRotate ? 'Rotação 360° ligada' : 'Rotação 360° desligada'}</span>
              </button>

              {hasPriceOverrides && (
                <button
                  type="button"
                  onClick={onResetAllPrices}
                  className="cursor-pointer whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-[#1020A0] hover:text-[#1020A0]"
                >
                  Restaurar valores padrão
                </button>
              )}

              {/* Mobile quick angle buttons */}
              <div className="flex items-center gap-1.5 md:hidden">
                {(['front', 'back', 'sleeveRight', 'sleeveLeft'] as CameraPresetId[]).map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onSelectPreset(preset)}
                      className="cursor-pointer whitespace-nowrap rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      {preset === 'front'
                        ? 'Frente'
                        : preset === 'back'
                        ? 'Costas'
                        : preset === 'sleeveRight'
                        ? 'Manga D.'
                        : 'Manga E.'}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Safe inline reset confirmation */}
            <div className="flex items-center gap-2">
              {!confirmClear ? (
                <button
                  type="button"
                  disabled={filledCount === 0 && logoLibrary.length === 0}
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Limpar tudo</span>
                </button>
              ) : (
                <>
                  <span className="text-xs font-medium text-slate-600">
                    Remover logos enviadas e aplicadas?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                    }}
                    className="cursor-pointer whitespace-nowrap rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="cursor-pointer whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="dock-scroll flex items-center gap-2 overflow-x-auto px-4 py-3">
            {currentSlots.map((slot) => {
              const custom = customizations[slot.id];
              const isSelected = selectedSlot?.id === slot.id;
              const isDragTarget = dragOverSlotId === slot.id;
              const price = getSlotPrice(slot, priceOverrides);
              return (
                <button
                  key={slot.id}
                  type="button"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverSlotId(slot.id);
                  }}
                  onDragLeave={() => setDragOverSlotId(null)}
                  onDrop={(e) => handleSlotChipDrop(slot, e)}
                  onClick={() => onSelectSlot(isSelected ? null : slot)}
                  className={`flex shrink-0 cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1020A0] ${
                    isDragTarget
                      ? 'border-[#F2B01E] bg-[#FEF6E0] ring-2 ring-[#F2B01E]/50'
                      : isSelected
                      ? 'border-[#F2B01E] bg-[#FEF6E0] text-[#151738]'
                      : custom
                      ? 'border-[#1020A0]/35 bg-[#F4F6FA] text-[#151738] hover:border-[#1020A0]'
                      : 'border-dashed border-slate-300 bg-white text-slate-600 hover:border-[#1020A0] hover:text-[#1020A0]'
                  }`}
                >
                  {custom ? (
                    <span
                      className={`flex h-8 w-10 shrink-0 items-center justify-center overflow-hidden rounded p-0.5 ${
                        custom.tintMode === 'dark'
                          ? 'border border-slate-200 bg-white'
                          : 'bg-[#151738]'
                      }`}
                    >
                      <img
                        src={custom.imageDataUrl}
                        alt=""
                        className={`max-h-full max-w-full object-contain ${
                          custom.tintMode === 'white'
                            ? 'brightness-0 invert'
                            : custom.tintMode === 'dark'
                            ? 'brightness-0'
                            : ''
                        }`}
                      />
                    </span>
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <span className="block whitespace-nowrap text-xs font-semibold leading-tight text-[#151738]">
                      {slot.shortLabel}
                    </span>
                    <span
                      className={`block whitespace-nowrap text-[11px] font-bold tabular-nums leading-tight ${
                        custom ? 'text-[#1020A0]' : 'text-slate-500'
                      }`}
                    >
                      {formatBRL(price)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
