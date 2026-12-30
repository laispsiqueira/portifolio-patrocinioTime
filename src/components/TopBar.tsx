import { Download } from 'lucide-react';
import { CAMERA_PRESETS } from '../data/sponsorSlots';
import type { CameraPresetId } from '../types/jersey';

interface TopBarProps {
  viewMode: '3d' | '2d';
  activePreset: CameraPresetId;
  onSelectPreset: (preset: CameraPresetId) => void;
  onOpenExport: () => void;
}

const PRESET_ORDER: CameraPresetId[] = [
  'front',
  'back',
  'sleeveRight',
  'sleeveLeft',
  'orbit',
];

export function TopBar({
  viewMode,
  activePreset,
  onSelectPreset,
  onOpenExport,
}: TopBarProps) {
  return (
    <header className="relative z-20 flex h-16 shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white px-5 md:px-8">
      {/* Zone 1: Single-line brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectPreset('front')}
        className="font-display shrink-0 cursor-pointer whitespace-nowrap text-2xl font-extrabold tracking-tight text-[#1020A0] transition-colors hover:text-[#0C187F] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1020A0]"
      >
        São José Futsal
      </button>

      {/* Zone 2: Camera angle links (clicking any in 2D jumps straight to 3D at that angle) */}
      <nav
        aria-label="Ângulos da camisa"
        className="hidden items-center gap-6 md:flex"
      >
        {PRESET_ORDER.map((id) => {
          const isActive = viewMode === '3d' && activePreset === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectPreset(id)}
              className={`relative shrink-0 cursor-pointer whitespace-nowrap py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1020A0] ${
                isActive
                  ? 'text-[#1020A0]'
                  : 'text-slate-600 hover:text-[#151738]'
              }`}
            >
              {CAMERA_PRESETS[id].label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-[1px] h-[2.5px] rounded-full bg-[#F2B01E]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Primary action */}
      <div className="flex shrink-0 items-center">
        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#1020A0] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0C187F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1020A0]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Exportar Imagem</span>
        </button>
      </div>
    </header>
  );
}
