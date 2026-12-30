import { Camera, Columns2, Download, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatBRL } from '../data/sponsorSlots';
import type { ExportMode } from '../types/jersey';

interface ExportModalProps {
  open: boolean;
  filledCount: number;
  totalSlots: number;
  totalValue: number;
  defaultIncludeGuides: boolean;
  onClose: () => void;
  onExport: (mode: ExportMode, includeGuides: boolean) => Promise<void>;
}

const EXPORT_OPTIONS: {
  mode: ExportMode;
  title: string;
  description: string;
  icon: typeof Camera;
}[] = [
  {
    mode: 'board',
    title: 'Prancha Completa (Frente + Costas)',
    description: 'Composição lado a lado em fundo branco com cabeçalho do clube',
    icon: Columns2,
  },
  {
    mode: 'front',
    title: 'Vista Frontal',
    description: 'Enquadramento reto da frente e mangas em alta resolução',
    icon: Download,
  },
  {
    mode: 'back',
    title: 'Vista Traseira',
    description: 'Enquadramento reto das costas com as 11 cotas verticais',
    icon: Download,
  },
  {
    mode: 'current',
    title: 'Vista 3D Atual',
    description: 'Captura exatamente o ângulo que você posicionou na tela',
    icon: Camera,
  },
];

export function ExportModal({
  open,
  filledCount,
  totalSlots,
  totalValue,
  defaultIncludeGuides,
  onClose,
  onExport,
}: ExportModalProps) {
  const [includeGuides, setIncludeGuides] = useState(defaultIncludeGuides);
  const [busyMode, setBusyMode] = useState<ExportMode | null>(null);

  useEffect(() => {
    if (open) {
      setIncludeGuides(defaultIncludeGuides);
    }
  }, [open, defaultIncludeGuides]);

  if (!open) return null;

  const handleRun = async (mode: ExportMode) => {
    setBusyMode(mode);
    try {
      await onExport(mode, includeGuides);
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2
              id="export-modal-title"
              className="font-display text-2xl font-extrabold tracking-tight text-[#151738]"
            >
              Exportar Imagem da Camisa
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {filledCount} de {totalSlots} cotas preenchidas · Total:{' '}
              <strong className="tabular-nums text-[#1020A0]">
                {formatBRL(totalValue)}
              </strong>{' '}
              · PNG
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de exportação"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-[#151738]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Clean toggle for keeping or hiding dashed cutout borders in exported PNG */}
        <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 bg-[#F8FAFD] px-4 py-3">
          <div>
            <span className="block text-sm font-semibold text-[#151738]">
              Incluir guias pontilhadas
            </span>
            <span className="block text-xs text-slate-500">
              Desmarque para gerar a camisa limpa, apenas com as logos aplicadas
            </span>
          </div>
          <input
            type="checkbox"
            checked={includeGuides}
            onChange={(e) => setIncludeGuides(e.target.checked)}
            className="h-4 w-4 cursor-pointer accent-[#1020A0]"
          />
        </label>

        {/* Export format list */}
        <div className="mt-4 flex flex-col gap-2">
          {EXPORT_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isBusy = busyMode === option.mode;
            const isPrimary = option.mode === 'board';
            return (
              <button
                key={option.mode}
                type="button"
                disabled={busyMode !== null}
                onClick={() => handleRun(option.mode)}
                className={`flex cursor-pointer items-center gap-3.5 rounded-xl border px-4 py-3 text-left transition-colors disabled:cursor-wait disabled:opacity-60 ${
                  isPrimary
                    ? 'border-[#1020A0] bg-[#1020A0] text-white hover:bg-[#0C187F]'
                    : 'border-slate-200 bg-white text-[#151738] hover:border-[#1020A0] hover:bg-[#F4F6FA]'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    isPrimary ? 'bg-white/15 text-[#F2B01E]' : 'bg-[#F1F5F9] text-[#1020A0]'
                  }`}
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                    {option.title}
                  </span>
                  <span
                    className={`block text-xs ${
                      isPrimary ? 'text-white/80' : 'text-slate-500'
                    }`}
                  >
                    {option.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
