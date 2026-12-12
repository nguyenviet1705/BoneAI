import React, { useState } from 'react';
import { Cpu, Check, RefreshCw, Sparkles, Layers, AlertCircle, Info } from 'lucide-react';
import type { AIModel } from '../../types/model.types';
import { ModelDetailModal } from '../models/ModelDetailModal';

interface Props {
  models: AIModel[];
  selectedModelIds: string[];
  onToggleModel: (modelId: string) => void;
  onSelectAll: () => void;
  onSyncModels: () => void;
  isLoading: boolean;
  isSyncing: boolean;
  error?: string | null;
  disabled?: boolean;
}

const getModelBadgeStyle = (modelKey: string) => {
  const key = modelKey.toLowerCase();
  if (key.includes('yolov8m')) {
    return {
      accent: 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/30',
      iconBg: 'bg-blue-600 text-white',
      tag: 'Cân bằng',
      tagClass: 'bg-blue-100 text-blue-700',
    };
  }
  if (key.includes('yolov8s')) {
    return {
      accent: 'border-violet-500 bg-violet-50/70 ring-1 ring-violet-500/30',
      iconBg: 'bg-violet-600 text-white',
      tag: 'Siêu nhanh',
      tagClass: 'bg-violet-100 text-violet-700',
    };
  }
  return {
    accent: 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-500/30',
    iconBg: 'bg-amber-600 text-white',
    tag: 'Two-Stage',
    tagClass: 'bg-amber-100 text-amber-700',
  };
};

export const ModelSelectorPanel: React.FC<Props> = ({
  models,
  selectedModelIds,
  onToggleModel,
  onSelectAll,
  onSyncModels,
  isLoading,
  isSyncing,
  error,
  disabled = false,
}) => {
  const [inspectModel, setInspectModel] = useState<AIModel | null>(null);
  const eligibleModels = models.filter((m) => m.isActive && m.isAvailable);
  const allEligibleSelected =
    eligibleModels.length > 0 &&
    eligibleModels.every((m) => selectedModelIds.includes(m.id));

  const modeLabel =
    selectedModelIds.length === 0
      ? 'Chưa chọn mô hình'
      : selectedModelIds.length === 1
      ? 'Chế độ 1 mô hình (Single Model)'
      : selectedModelIds.length === eligibleModels.length && eligibleModels.length >= 2
      ? `So sánh toàn bộ (${selectedModelIds.length} mô hình)`
      : `Đa mô hình (${selectedModelIds.length}/${eligibleModels.length} mô hình)`;

  return (
    <div className="space-y-3.5">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-blue-600" />
            <span>Chọn mô hình AI phát hiện</span>
          </span>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
            {selectedModelIds.length} / {eligibleModels.length} đã chọn
          </span>
        </div>

        <div className="flex items-center gap-2">
          {eligibleModels.length > 1 && (
            <button
              type="button"
              disabled={disabled || isLoading}
              onClick={onSelectAll}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all disabled:opacity-50 ${
                allEligibleSelected
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-white text-blue-600 border-blue-200 hover:bg-blue-50'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>{allEligibleSelected ? 'Đã chọn tất cả' : 'Chọn cả 3 mô hình'}</span>
            </button>
          )}

          <button
            type="button"
            disabled={disabled || isSyncing}
            onClick={onSyncModels}
            title="Đồng bộ danh sách model từ Python AI Service"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-200 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
            <span>Đồng bộ</span>
          </button>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading skeleton */}
      {isLoading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 rounded-2xl bg-slate-100 animate-pulse border border-slate-200/60"
            />
          ))}
        </div>
      ) : models.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center space-y-2">
          <p className="text-xs font-semibold text-slate-600">
            Chưa tìm thấy mô hình AI nào trong hệ thống.
          </p>
          <button
            type="button"
            onClick={onSyncModels}
            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
          >
            Đồng bộ từ AI Service
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {models.map((model) => {
            const isSelected = selectedModelIds.includes(model.id);
            const isReady = model.isActive && model.isAvailable;
            const style = getModelBadgeStyle(model.modelKey);

            return (
              <div
                key={model.id}
                role="button"
                tabIndex={disabled || !isReady ? -1 : 0}
                onClick={() => {
                  if (!disabled && isReady) onToggleModel(model.id);
                }}
                onKeyDown={(e) => {
                  if (!disabled && isReady && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onToggleModel(model.id);
                  }
                }}
                className={`w-full text-left rounded-2xl p-3.5 border transition-all duration-150 flex items-center gap-3.5 ${
                  !isReady
                    ? 'bg-slate-50 border-slate-200/70 opacity-75 cursor-not-allowed'
                    : isSelected
                    ? `${style.accent} cursor-pointer`
                    : 'bg-white border-slate-200/80 hover:border-blue-300 hover:bg-slate-50/70 cursor-pointer'
                }`}
              >
                {/* Checkbox indicator */}
                <div
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white border-slate-300'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>

                {/* Model Icon */}
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                    isReady ? style.iconBg : 'bg-slate-300 text-slate-500'
                  }`}
                >
                  <Cpu className="w-4 h-4" />
                </div>

                {/* Model Details */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-800 truncate">
                      {model.name}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${style.tagClass}`}
                    >
                      {style.tag}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {model.framework} • v{model.version} • key:{' '}
                    <span className="font-mono text-slate-600">{model.modelKey}</span>
                  </p>
                </div>

                {/* Availability status & Quick Detail Button */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      isReady
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isReady ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    {isReady ? 'Sẵn sàng' : 'Ngoại tuyến'}
                  </span>

                  <button
                    type="button"
                    title="Xem chi tiết & tham số mô hình"
                    onClick={(e) => {
                      e.stopPropagation();
                      setInspectModel(model);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Mode Summary Footer */}
      {models.length > 0 && (
        <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
          <span>
            Chế độ thực thi: <strong className="text-slate-700">{modeLabel}</strong>
          </span>
          {selectedModelIds.length >= 2 && (
            <span className="text-blue-600 font-semibold">
              Tự động bật Hội chẩn &amp; So sánh
            </span>
          )}
        </div>
      )}

      <ModelDetailModal
        modelId={inspectModel?.id ?? null}
        modelName={inspectModel?.name}
        onClose={() => setInspectModel(null)}
      />
    </div>
  );
};
