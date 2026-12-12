import React, { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  RefreshCw,
  AlertCircle,
  Table2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { modelService } from '../api/modelService';
import type { AIModelDetail } from '../types/model.types';
import {
  ModelDetailView,
  formatInputSize,
  formatParamCount,
} from '../components/models/ModelDetailView';

const getModelAccent = (modelKey: string) => {
  const key = modelKey.toLowerCase();
  if (key.includes('yolov8m')) {
    return {
      selected: 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 ring-1 ring-blue-500/30',
      icon: 'bg-blue-600 text-white',
      badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300',
      tag: 'Cân bằng',
    };
  }
  if (key.includes('yolov8s')) {
    return {
      selected: 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/30 ring-1 ring-violet-500/30',
      icon: 'bg-violet-600 text-white',
      badge: 'bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300',
      tag: 'Siêu nhanh',
    };
  }
  return {
    selected: 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 ring-1 ring-amber-500/30',
    icon: 'bg-amber-600 text-white',
    badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300',
    tag: 'Two-Stage',
  };
};

export const ModelsPage: React.FC = () => {
  const [models, setModels] = useState<AIModelDetail[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadModels = useCallback(async (syncFirst = false) => {
    if (syncFirst) {
      setIsSyncing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      if (syncFirst) {
        await modelService.syncModels();
      }
      const data = await modelService.getAllModelDetails();
      setModels(data);
      setSelectedId((prev) => {
        if (prev && data.some((m) => m.id === prev)) return prev;
        return data[0]?.id ?? null;
      });
    } catch (err) {
      console.error('Không thể tải danh sách chi tiết mô hình:', err);
      setError('Không thể tải danh sách mô hình từ máy chủ. Vui lòng kiểm tra kết nối backend.');
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    loadModels(false);
  }, [loadModels]);

  const handleToggleActive = async (model: AIModelDetail) => {
    setTogglingId(model.id);
    try {
      const updated = await modelService.updateModelStatus(model.id, !model.isActive);
      setModels((prev) =>
        prev.map((m) => (m.id === model.id ? { ...m, isActive: updated.isActive } : m))
      );
    } catch (err) {
      console.error('Không thể cập nhật trạng thái mô hình:', err);
      setError('Cập nhật trạng thái kích hoạt mô hình thất bại.');
    } finally {
      setTogglingId(null);
    }
  };

  const selectedModel = models.find((m) => m.id === selectedId) ?? models[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {models.length} mô hình đã đăng ký
          </span>
          <span>•</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
            {models.filter((m) => m.isActive && m.isAvailable).length} sẵn sàng
          </span>
        </div>

        <button
          type="button"
          disabled={isSyncing || isLoading}
          onClick={() => loadModels(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-600 transition-colors shadow-xs disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
          <span>{isSyncing ? 'Đang đồng bộ...' : 'Đồng bộ từ AI Service'}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {isLoading ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
          <div className="h-96 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
        </div>
      ) : models.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
          <Cpu className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Chưa có mô hình AI nào trong hệ thống.
          </p>
          <button
            type="button"
            onClick={() => loadModels(true)}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
          >
            Đồng bộ từ AI Service
          </button>
        </div>
      ) : (
        <>
          {/* Model Selector Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {models.map((m) => {
              const accent = getModelAccent(m.modelKey);
              const isSelected = selectedModel?.id === m.id;
              const runtime = m.metadata?.runtime;
              const isReady = m.isActive && m.isAvailable;

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedId(m.id)}
                  className={`text-left rounded-2xl p-4 border transition-all duration-150 shadow-xs ${
                    isSelected
                      ? accent.selected
                      : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accent.icon}`}>
                        <Cpu className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {m.modelKey}
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${accent.badge}`}>
                            {accent.tag}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {m.framework} • v{m.version}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 border ${
                        isReady
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      {isReady ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                      {isReady ? 'Sẵn sàng' : !m.isActive ? 'Đang tắt' : 'Ngoại tuyến'}
                    </span>
                  </div>

                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-3 line-clamp-1">
                    {m.name}
                  </p>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-400 block">Tham số</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {formatParamCount(runtime?.totalParameters)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Weights</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {runtime?.artifactSizeMb != null ? `${runtime.artifactSizeMb} MB` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Input</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {formatInputSize(m.metadata?.preprocessing?.inputSize)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Model Full Detail View */}
          {selectedModel && (
            <ModelDetailView
              detail={selectedModel}
              onToggleActive={handleToggleActive}
              isTogglingActive={togglingId === selectedModel.id}
            />
          )}

          {/* Side-by-side Parameter Comparison Table */}
          {models.length > 1 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <Table2 className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Bảng so sánh thông số kỹ thuật các mô hình
                </h3>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-3">Mô hình</th>
                      <th className="px-4 py-3">Framework</th>
                      <th className="px-4 py-3 text-right">Tham số</th>
                      <th className="px-4 py-3 text-right">Layers</th>
                      <th className="px-4 py-3 text-right">Weights</th>
                      <th className="px-4 py-3 text-center">Input Size</th>
                      <th className="px-4 py-3 text-center">Conf / IoU</th>
                      <th className="px-4 py-3 text-center">Device</th>
                      <th className="px-4 py-3 text-right">Latency TB</th>
                      <th className="px-4 py-3 text-right">Lượt chạy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {models.map((m) => {
                      const rt = m.metadata?.runtime;
                      const pre = m.metadata?.preprocessing;
                      const post = m.metadata?.postprocessing;
                      const isRowSelected = selectedModel?.id === m.id;
                      return (
                        <tr
                          key={m.id}
                          onClick={() => setSelectedId(m.id)}
                          className={`cursor-pointer transition-colors ${
                            isRowSelected
                              ? 'bg-blue-50/60 dark:bg-blue-950/30'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-100">
                            <div>{m.modelKey}</div>
                            <div className="text-[11px] font-normal text-slate-400">v{m.version}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{m.framework}</td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {formatParamCount(rt?.totalParameters)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-600 dark:text-slate-300">
                            {rt?.numLayers ?? '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-600 dark:text-slate-300">
                            {rt?.artifactSizeMb != null ? `${rt.artifactSizeMb} MB` : '—'}
                          </td>
                          <td className="px-4 py-3 text-center font-mono text-slate-600 dark:text-slate-300">
                            {formatInputSize(pre?.inputSize)}
                          </td>
                          <td className="px-4 py-3 text-center font-mono text-slate-600 dark:text-slate-300">
                            {post?.confidenceThreshold ?? rt?.confidenceThreshold ?? '—'} /{' '}
                            {post?.iouThreshold ?? rt?.iouThreshold ?? '—'}
                          </td>
                          <td className="px-4 py-3 text-center font-mono uppercase text-slate-600 dark:text-slate-300">
                            {rt?.device || '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-200">
                            {m.usageStats.avgLatencyMs != null ? `${m.usageStats.avgLatencyMs} ms` : '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-200">
                            {m.usageStats.totalRuns}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
