import React, { useState } from 'react';
import {
  Cpu,
  HardDrive,
  Sliders,
  Activity,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Gauge,
  FileCode2,
  GraduationCap,
  Award,
  Power,
  Tag,
} from 'lucide-react';
import type { AIModelDetail } from '../../types/model.types';

interface Props {
  detail: AIModelDetail;
  onToggleActive?: (model: AIModelDetail) => void;
  isTogglingActive?: boolean;
  compact?: boolean;
}

export const formatParamCount = (count?: number | null): string => {
  if (count == null || Number.isNaN(count)) return '—';
  if (count >= 1_000_000_000) return `${(count / 1_000_000_000).toFixed(2)}B`;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(2)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return count.toLocaleString('vi-VN');
};

export const formatInputSize = (inputSize?: number[] | null): string => {
  if (!inputSize || inputSize.length === 0) return '—';
  if (inputSize.length === 1) return `${inputSize[0]} × ${inputSize[0]}`;
  return `${inputSize[0]} × ${inputSize[1]}`;
};

const formatDateTime = (iso?: string | null): string => {
  if (!iso) return 'Chưa có';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const METRIC_LABELS: Record<string, string> = {
  precision: 'Precision',
  recall: 'Recall',
  map50: 'mAP@50',
  map50_95: 'mAP@50:95',
  f1: 'F1-Score',
};

const TRAINING_LABELS: Record<string, string> = {
  epochs_configured: 'Epochs cấu hình',
  epochs_recorded: 'Epochs thực chạy',
  best_epoch: 'Epoch tốt nhất',
  patience: 'Early Stopping Patience',
  batch_size: 'Batch Size',
  image_size: 'Kích thước ảnh train',
  seed: 'Random Seed',
  optimizer: 'Optimizer',
  pretrained: 'Pretrained Weights',
  learning_rate: 'Learning Rate',
};

const InfoRow: React.FC<{ label: string; value: React.ReactNode; mono?: boolean }> = ({
  label,
  value,
  mono = false,
}) => (
  <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0 text-xs">
    <span className="text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
    <span
      className={`text-slate-800 dark:text-slate-200 font-semibold text-right break-all ${
        mono ? 'font-mono text-[11px]' : ''
      }`}
    >
      {value ?? '—'}
    </span>
  </div>
);

export const ModelDetailView: React.FC<Props> = ({
  detail,
  onToggleActive,
  isTogglingActive = false,
  compact = false,
}) => {
  const [copiedSha, setCopiedSha] = useState(false);

  const meta = detail.metadata ?? {};
  const runtime = meta.runtime;
  const pre = meta.preprocessing;
  const post = meta.postprocessing;
  const req = meta.inputRequirements;
  const training = meta.training;
  const bestMetrics = meta.bestMetrics;
  const inferenceSettings = meta.inferenceSettings;
  const stats = detail.usageStats;

  const isLoaded =
    detail.aiServiceStatus?.toLowerCase() === 'loaded' ||
    detail.aiServiceStatus?.toLowerCase() === 'available';

  const confThreshold = post?.confidenceThreshold ?? runtime?.confidenceThreshold;
  const iouThreshold = post?.iouThreshold ?? runtime?.iouThreshold;
  const maxDetections = post?.maxDetections ?? runtime?.maxDetections;
  const inputSizeStr =
    formatInputSize(pre?.inputSize) !== '—'
      ? formatInputSize(pre?.inputSize)
      : runtime?.imageSize
      ? `${runtime.imageSize} × ${runtime.imageSize}`
      : '—';

  const classes = detail.classMapping ?? runtime?.classNames ?? {};
  const classEntries = Object.entries(classes);

  const handleCopySha = () => {
    if (!runtime?.sha256) return;
    navigator.clipboard.writeText(runtime.sha256);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 1800);
  };

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {detail.name}
              </h3>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {detail.modelKey}
              </span>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800">
                v{detail.version}
              </span>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200/70 dark:border-violet-800">
                {detail.framework}
              </span>
            </div>

            {detail.description && (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {detail.description}
              </p>
            )}
          </div>

          {/* Status Badges & Toggle */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                isLoaded
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              }`}
            >
              {isLoaded ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              <span>AI Service: {detail.aiServiceStatus || 'Unknown'}</span>
            </span>

            {onToggleActive && (
              <button
                type="button"
                disabled={isTogglingActive}
                onClick={() => onToggleActive(detail)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-colors disabled:opacity-50 ${
                  detail.isActive
                    ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-blue-400'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{detail.isActive ? 'Đang kích hoạt' : 'Đang tắt'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Warning if AI service unreachable or error */}
        {(!detail.aiServiceReachable || detail.aiServiceErrorMessage) && (
          <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              {!detail.aiServiceReachable ? (
                <span>
                  Không thể kết nối Python AI Service để lấy thông số runtime trực tiếp. Đang hiển thị thông tin từ cơ sở dữ liệu.
                </span>
              ) : (
                <span>Lỗi từ AI Service: {detail.aiServiceErrorMessage}</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Key Specs KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <Cpu className="w-3.5 h-3.5 text-blue-600" />
            <span>Tổng tham số</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {formatParamCount(runtime?.totalParameters)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {runtime?.numLayers ? `${runtime.numLayers} modules/layers` : 'Chưa tải runtime'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <HardDrive className="w-3.5 h-3.5 text-violet-600" />
            <span>Kích thước Weights</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {runtime?.artifactSizeMb != null ? `${runtime.artifactSizeMb} MB` : '—'}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5 truncate" title={runtime?.artifactFileName}>
            {runtime?.artifactFileName || runtime?.format || '—'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <Layers className="w-3.5 h-3.5 text-emerald-600" />
            <span>Đầu vào & Ngưỡng</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {inputSizeStr}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Conf {confThreshold != null ? confThreshold : '—'} • IoU {iouThreshold != null ? iouThreshold : '—'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <Gauge className="w-3.5 h-3.5 text-amber-600" />
            <span>Độ trễ trung bình</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {stats.avgLatencyMs != null ? `${stats.avgLatencyMs} ms` : '—'}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {stats.totalRuns > 0 ? `${stats.completedRuns}/${stats.totalRuns} lượt thành công` : 'Chưa chạy phân tích'}
          </p>
        </div>
      </div>

      {/* Main Detail Grid: Architecture & Runtime + Inference Parameters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Architecture & Runtime */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-3">
            <FileCode2 className="w-4 h-4 text-blue-600" />
            <span>Kiến trúc & Runtime</span>
          </h4>
          <div>
            <InfoRow label="Kiến trúc (Architecture)" value={runtime?.architecture || detail.framework} />
            <InfoRow label="Adapter" value={detail.adapterId || '—'} mono />
            <InfoRow label="Tác vụ (Task)" value={runtime?.task || 'object-detection'} />
            <InfoRow label="Định dạng Weights" value={runtime?.format || '—'} />
            <InfoRow label="Thiết bị thực thi (Device)" value={runtime?.device?.toUpperCase() || '—'} mono />
            <InfoRow label="Độ chính xác số (Dtype)" value={runtime?.dtype || '—'} mono />
            <InfoRow
              label="Tổng số tham số"
              value={
                runtime?.totalParameters != null
                  ? `${runtime.totalParameters.toLocaleString('vi-VN')} (${formatParamCount(runtime.totalParameters)})`
                  : '—'
              }
            />
            <InfoRow
              label="Tham số huấn luyện được"
              value={
                runtime?.trainableParameters != null
                  ? runtime.trainableParameters.toLocaleString('vi-VN')
                  : '—'
              }
            />
            <InfoRow label="Số lượng Modules / Layers" value={runtime?.numLayers ?? '—'} />
            {runtime?.sha256 && (
              <div className="flex items-center justify-between gap-3 py-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400 shrink-0">Weights SHA-256</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                    {runtime.sha256.slice(0, 16)}…
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySha}
                    title="Sao chép toàn bộ SHA-256"
                    className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-blue-600 transition-colors"
                  >
                    {copiedSha ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Inference & Pre/Post-processing Parameters */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div>
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-3">
              <Sliders className="w-4 h-4 text-violet-600" />
              <span>Tham số Inference & Tiền/Hậu xử lý</span>
            </h4>
            <div>
              <InfoRow label="Kích thước đầu vào (Input Size)" value={inputSizeStr} mono />
              <InfoRow
                label="Chuẩn hóa ảnh (Normalize)"
                value={pre?.normalize != null ? (pre.normalize ? 'Bật (True)' : 'Tắt (False)') : '—'}
              />
              <InfoRow
                label="Ngưỡng tin cậy (Confidence)"
                value={confThreshold != null ? `${confThreshold} (${Math.round(confThreshold * 100)}%)` : '—'}
                mono
              />
              <InfoRow
                label="Ngưỡng NMS IoU"
                value={iouThreshold != null ? `${iouThreshold} (${Math.round(iouThreshold * 100)}%)` : '—'}
                mono
              />
              <InfoRow
                label="Số phát hiện tối đa (Max Detections)"
                value={maxDetections != null ? maxDetections : 'Mặc định (Không giới hạn)'}
              />
              <InfoRow
                label="Kích thước ảnh tối thiểu"
                value={
                  req?.minWidth && req?.minHeight
                    ? `${req.minWidth} × ${req.minHeight} px`
                    : '—'
                }
              />
              <InfoRow
                label="Dung lượng file tối đa"
                value={req?.maxFileSizeMb != null ? `${req.maxFileSizeMb} MB` : '—'}
              />
              <InfoRow
                label="Định dạng hỗ trợ"
                value={
                  detail.supportedInputFormats.length > 0
                    ? detail.supportedInputFormats.join(', ')
                    : 'image/jpeg, image/png'
                }
                mono
              />
              {inferenceSettings &&
                Object.entries(inferenceSettings).map(([k, v]) => (
                  <InfoRow key={k} label={`Inference: ${k}`} value={String(v)} mono />
                ))}
            </div>
          </div>

          {/* Class Mapping */}
          {classEntries.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-2">
                <Tag className="w-3.5 h-3.5" />
                <span>Nhãn phát hiện (Class Mapping)</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {classEntries.map(([id, label]) => (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700"
                  >
                    <span className="font-mono text-[10px] text-slate-400">#{id}</span>
                    <span>{label}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Training & Validation Metrics (only shown if available in manifest) */}
      {(training || bestMetrics) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {bestMetrics && Object.keys(bestMetrics).length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-3">
                <Award className="w-4 h-4 text-emerald-600" />
                <span>Chỉ số đánh giá tập Validation</span>
              </h4>
              <div className="space-y-3">
                {Object.entries(bestMetrics).map(([key, val]) => {
                  const pct = typeof val === 'number' ? Math.min(100, Math.max(0, val <= 1 ? val * 100 : val)) : 0;
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          {METRIC_LABELS[key] || key}
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {typeof val === 'number' ? `${pct.toFixed(2)}% (${val.toFixed(4)})` : String(val)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {training && Object.keys(training).length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-3">
                <GraduationCap className="w-4 h-4 text-indigo-600" />
                <span>Cấu hình huấn luyện (Training Metadata)</span>
              </h4>
              <div>
                {Object.entries(training).map(([key, val]) => (
                  <InfoRow
                    key={key}
                    label={TRAINING_LABELS[key] || key}
                    value={typeof val === 'boolean' ? (val ? 'Có' : 'Không') : String(val)}
                    mono={typeof val === 'number'}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* System Usage Statistics */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600" />
            <span>Thống kê vận hành thực tế trong BoneAI</span>
          </h4>
          <span className="text-[11px] text-slate-400">
            Lần chạy gần nhất: {formatDateTime(stats.lastUsedAt)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tổng lượt chạy</p>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.totalRuns}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Thành công / Lỗi</p>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              <span className="text-emerald-600">{stats.completedRuns}</span>
              <span className="text-slate-400 mx-1">/</span>
              <span className={stats.failedRuns > 0 ? 'text-rose-600' : 'text-slate-400'}>
                {stats.failedRuns}
              </span>
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Latency (Min–Max)</p>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">
              {stats.minLatencyMs != null && stats.maxLatencyMs != null
                ? `${stats.minLatencyMs}–${stats.maxLatencyMs} ms`
                : '—'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tổng phát hiện</p>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.totalDetections}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Độ tin cậy TB</p>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.avgConfidencePercent != null ? `${stats.avgConfidencePercent}%` : '—'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tỉ lệ dương tính</p>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.positiveRunRatePercent != null ? `${stats.positiveRunRatePercent}%` : '—'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
