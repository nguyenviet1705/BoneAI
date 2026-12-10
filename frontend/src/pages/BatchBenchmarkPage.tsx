import React, { useState, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Upload,
  Play,
  Square,
  Trophy,
  Download,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  FileCheck2,
  Trash2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { imageService } from '../api/imageService';
import { analysisService } from '../api/analysisService';
import { modelService } from '../api/modelService';
import {
  indexBrowserLabelFolder,
  stripLabelBaseName,
  type LabelFormatKey,
} from '../api/labelService';
import { AnalysisMode, type AnalysisResultDto } from '../types/analysis.types';
import {
  computeDatasetBenchmarkMetrics,
  evaluateModelAgainstGroundTruth,
  getModelColor,
  parseAnnotationFile,
  type GroundTruthBox,
} from '../utils/detectionUtils';

interface PairedSample {
  baseName: string;
  imageFile: File;
  labelFile?: File;
  datasetLabel?: { format: LabelFormatKey; fileName: string; content: string };
  status: 'queued' | 'running' | 'completed' | 'failed';
  analysisId?: string;
  analysis?: AnalysisResultDto;
  gtBoxes: GroundTruthBox[];
  error?: string;
}

const stripExtension = (name: string): string => {
  const idx = name.lastIndexOf('.');
  return idx > 0 ? name.slice(0, idx) : name;
};

const getImageNaturalDims = (file: File): Promise<{ w: number; h: number }> => {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const BatchBenchmarkPage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const labelFolderInputRef = useRef<HTMLInputElement>(null);
  const cancelFlagRef = useRef<boolean>(false);

  const [samples, setSamples] = useState<PairedSample[]>([]);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isAutoMatching, setIsAutoMatching] = useState<boolean>(false);
  const [datasetFormat, setDatasetFormat] = useState<LabelFormatKey>('yolov5');
  const [onlyFractureClass, setOnlyFractureClass] = useState<boolean>(true);
  const [confThreshold, setConfThreshold] = useState<number>(0.25);
  const [iouThreshold, setIouThreshold] = useState<number>(0.5);
  const [onlyErrorsFilter, setOnlyErrorsFilter] = useState<boolean>(false);

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const imageMap = new Map<string, File>();
    const labelMap = new Map<string, File>();

    Array.from(fileList).forEach((file) => {
      const lower = file.name.toLowerCase();
      const base = stripExtension(file.name.replace(/\.(png|jpg|jpeg)\.json$/i, '.json'));
      if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png')) {
        imageMap.set(base, file);
      } else if (lower.endsWith('.txt') || lower.endsWith('.xml') || lower.endsWith('.json')) {
        labelMap.set(base, file);
      }
    });

    const paired: PairedSample[] = [];
    imageMap.forEach((imgFile, baseName) => {
      paired.push({
        baseName,
        imageFile: imgFile,
        labelFile: labelMap.get(baseName),
        status: 'queued',
        gtBoxes: [],
      });
    });

    paired.sort((a, b) => a.baseName.localeCompare(b.baseName));
    setSamples(paired);
  };

  const handlePickLabelFolderForBatch = async (fileList: FileList) => {
    if (samples.length === 0) return;
    setIsAutoMatching(true);
    try {
      const indexed = indexBrowserLabelFolder(fileList);
      const updated = await Promise.all(
        samples.map(async (sample) => {
          if (sample.labelFile) return sample;
          const base = stripLabelBaseName(sample.imageFile.name).toLowerCase();
          const candidates = indexed.byBaseName.get(base) || [];
          const match =
            candidates.find((c) => c.format === datasetFormat) || candidates[0];
          if (match?.localFile) {
            const content = await match.localFile.text();
            return {
              ...sample,
              datasetLabel: {
                format: match.format,
                fileName: match.fileName,
                content,
              },
            };
          }
          return sample;
        })
      );
      setSamples(updated);
    } finally {
      setIsAutoMatching(false);
    }
  };

  const handleStartBatch = async () => {
    if (samples.length === 0) return;
    cancelFlagRef.current = false;
    setIsRunning(true);

    try {
      const models = await modelService.getModels();
      if (models.filter((m) => m.isActive && m.isAvailable).length < 3) {
        try {
          await modelService.syncModels();
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }

    for (let i = 0; i < samples.length; i += 1) {
      if (cancelFlagRef.current) break;

      const sample = samples[i];
      if (sample.status === 'completed' && sample.analysis) continue;

      setSamples((prev) =>
        prev.map((s, idx) => (idx === i ? { ...s, status: 'running', error: undefined } : s))
      );

      try {
        const dims = await getImageNaturalDims(sample.imageFile);
        let gtBoxes: GroundTruthBox[] = [];
        let resolvedLabelName: string | undefined;

        if (sample.labelFile) {
          const text = await sample.labelFile.text();
          resolvedLabelName = sample.labelFile.name;
          gtBoxes = parseAnnotationFile(sample.labelFile.name, text, dims.w, dims.h, 'grazpedwri').boxes;
        } else if (sample.datasetLabel) {
          resolvedLabelName = sample.datasetLabel.fileName;
          gtBoxes = parseAnnotationFile(
            sample.datasetLabel.fileName,
            sample.datasetLabel.content,
            dims.w,
            dims.h,
            'grazpedwri'
          ).boxes;
        }

        if (onlyFractureClass) {
          gtBoxes = gtBoxes.filter((b) => b.classLabel.toLowerCase() === 'fracture');
        }

        const uploaded = await imageService.uploadImage(sample.imageFile);
        const submitted = await analysisService.submitAnalysis({
          xRayImageId: uploaded.id,
          mode: AnalysisMode.CompareAll,
          groundTruthFileName: resolvedLabelName,
          groundTruthAnnotations: gtBoxes.map((b) => ({
            className: b.classLabel,
            x: b.boundingBox.x,
            y: b.boundingBox.y,
            width: b.boundingBox.width,
            height: b.boundingBox.height,
          })),
        });

        // Poll until completed or failed
        let result: AnalysisResultDto | null = null;
        for (let attempt = 0; attempt < 90; attempt += 1) {
          if (cancelFlagRef.current) break;
          const res = await analysisService.getAnalysisResult(submitted.analysisId);
          if (res.overallStatus !== 'Pending' && res.overallStatus !== 'Processing') {
            result = res;
            break;
          }
          await sleep(1000);
        }

        if (!result) {
          throw new Error('Quá thời gian chờ suy luận.');
        }

        setSamples((prev) =>
          prev.map((s, idx) =>
            idx === i
              ? {
                  ...s,
                  status: 'completed',
                  analysisId: submitted.analysisId,
                  analysis: result!,
                  gtBoxes,
                }
              : s
          )
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
        setSamples((prev) =>
          prev.map((s, idx) => (idx === i ? { ...s, status: 'failed', error: msg } : s))
        );
      }
    }

    setIsRunning(false);
  };

  const handleStopBatch = () => {
    cancelFlagRef.current = true;
    setIsRunning(false);
  };

  const completedSamples = useMemo(
    () => samples.filter((s) => s.status === 'completed' && s.analysis),
    [samples]
  );

  // Discover distinct model keys across completed runs
  const modelKeysList = useMemo(() => {
    const map = new Map<string, string>();
    completedSamples.forEach((s) => {
      s.analysis?.runs.forEach((r) => {
        if (!map.has(r.model.modelKey)) {
          map.set(r.model.modelKey, r.model.modelName);
        }
      });
    });
    return Array.from(map.entries()).map(([key, name]) => ({ key, name }));
  }, [completedSamples]);

  // Compute dataset-level mAP@50 & metrics for each model
  const benchmarkResults = useMemo(() => {
    if (completedSamples.length === 0) return [];
    return modelKeysList.map(({ key, name }) => {
      const items = completedSamples.map((s) => ({
        imageId: s.analysis!.imageId,
        gtBoxes: s.gtBoxes,
        run: s.analysis!.runs.find((r) => r.model.modelKey === key),
      }));
      return computeDatasetBenchmarkMetrics(items, key, name, iouThreshold, confThreshold);
    });
  }, [completedSamples, modelKeysList, iouThreshold, confThreshold]);

  // Combined Precision-Recall curve data for Recharts
  const prChartData = useMemo(() => {
    if (benchmarkResults.length === 0) return [];
    const points: Array<Record<string, number>> = [];
    for (let step = 0; step <= 10; step += 1) {
      const row: Record<string, number> = { recall: step * 10 };
      benchmarkResults.forEach((res) => {
        row[res.modelKey] = res.prCurve[step]?.precision ?? 0;
      });
      points.push(row);
    }
    return points;
  }, [benchmarkResults]);

  const handleExportBenchmarkCsv = () => {
    if (benchmarkResults.length === 0) return;
    const headers = [
      'ModelKey',
      'Images',
      'TotalGT',
      'TP',
      'FP',
      'FN',
      'mAP50(%)',
      'Precision(%)',
      'Recall(%)',
      'F1(%)',
      'MeanIoU(%)',
      'AvgLatency(ms)',
      'FPS',
    ];
    const rows = benchmarkResults.map((r) => [
      r.modelKey,
      r.totalImages,
      r.totalGt,
      r.tp,
      r.fp,
      r.fn,
      (r.map50 * 100).toFixed(2),
      (r.precision * 100).toFixed(2),
      (r.recall * 100).toFixed(2),
      (r.f1Score * 100).toFixed(2),
      (r.meanIoU * 100).toFixed(2),
      r.avgLatencyMs,
      r.fps,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BoneAI_BatchBenchmark_${completedSamples.length}imgs.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pairedCount = samples.filter((s) => Boolean(s.labelFile || s.datasetLabel)).length;
  const progressPct =
    samples.length > 0 ? Math.round((completedSamples.length / samples.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-600" />
            <span>Batch Benchmark — Chấm điểm mAP@50 trên Tập Test</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Chọn cùng lúc nhiều ảnh X-quang (.jpg/.png) và các file label YOLO (.txt) trùng tên để tự động chấm điểm và xếp hạng 3 mô hình AI.
          </p>
        </div>

        {benchmarkResults.length > 0 && (
          <button
            type="button"
            onClick={handleExportBenchmarkCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-600 shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>Xuất báo cáo CSV</span>
          </button>
        )}
      </div>

      {/* Upload & Control Panel */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center shrink-0">
              <Upload className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Chọn đồng thời nhiều ảnh X-quang và file label (.txt)
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Hệ thống tự động ghép cặp theo tên file (VD: <code className="font-mono">wrist_01.png</code> ↔{' '}
                <code className="font-mono">wrist_01.txt</code>).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,.txt,.xml,.json"
              className="hidden"
              onChange={(e) => handleFilesSelected(e.target.files)}
            />
            <button
              type="button"
              disabled={isRunning}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-xs disabled:opacity-50"
            >
              Chọn ảnh (+ Label tùy chọn)
            </button>

            {samples.length > 0 && !isRunning && (
              <>
                <select
                  value={datasetFormat}
                  onChange={(e) => setDatasetFormat(e.target.value as LabelFormatKey)}
                  className="px-2.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <option value="yolov5">Ưu tiên: YOLOv5 (.txt)</option>
                  <option value="pascalvoc">Ưu tiên: Pascal VOC (.xml)</option>
                  <option value="supervisely">Ưu tiên: Supervisely (.json)</option>
                </select>
                <input
                  ref={labelFolderInputRef}
                  type="file"
                  multiple
                  // @ts-expect-error webkitdirectory is supported by Chromium/Edge/Firefox/Safari
                  webkitdirectory=""
                  directory=""
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      handlePickLabelFolderForBatch(e.target.files);
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={isAutoMatching}
                  onClick={() => labelFolderInputRef.current?.click()}
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs disabled:opacity-50"
                >
                  {isAutoMatching ? 'Đang ghép nhãn...' : 'Chọn thư mục Label để ghép'}
                </button>
              </>
            )}

            {samples.length > 0 && !isRunning && (
              <button
                type="button"
                onClick={() => setSamples([])}
                className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-rose-600"
                title="Xóa danh sách"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            {isRunning ? (
              <button
                type="button"
                onClick={handleStopBatch}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Dừng chạy</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={samples.length === 0}
                onClick={handleStartBatch}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-blue-600/25 disabled:opacity-40"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Chạy Benchmark ({samples.length} ảnh)</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary & Progress */}
        {samples.length > 0 && (
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <FileCheck2 className="w-4 h-4 text-emerald-600" />
                  Đã ghép cặp nhãn: <strong>{pairedCount}</strong> / {samples.length} ảnh
                </span>
                <span className="text-slate-400">•</span>
                <span className="font-mono text-blue-600 font-bold">
                  Tiến độ: {completedSamples.length} / {samples.length} ({progressPct}%)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyFractureClass}
                    onChange={(e) => setOnlyFractureClass(e.target.checked)}
                    className="rounded accent-emerald-600"
                  />
                  <span>Chỉ chấm lớp fracture</span>
                </label>
                <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-semibold">
                  <span>Conf ≥ {Math.round(confThreshold * 100)}%</span>
                  <input
                    type="range"
                    min={0.15}
                    max={0.85}
                    step={0.05}
                    value={confThreshold}
                    onChange={(e) => setConfThreshold(Number(e.target.value))}
                    className="w-20 accent-blue-600"
                  />
                </label>
                <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-semibold">
                  <span>IoU ≥ {iouThreshold.toFixed(2)}</span>
                  <input
                    type="range"
                    min={0.3}
                    max={0.75}
                    step={0.05}
                    value={iouThreshold}
                    onChange={(e) => setIouThreshold(Number(e.target.value))}
                    className="w-20 accent-emerald-600"
                  />
                </label>
              </div>
            </div>

            <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Benchmark Leaderboard + PR Curve */}
      {benchmarkResults.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Leaderboard Table (7 cols) */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Bảng xếp hạng 3 Mô hình ({completedSamples.length} ảnh)</span>
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold uppercase text-[10px]">
                    <th className="py-2.5 px-2">Mô hình</th>
                    <th className="py-2.5 px-2 text-center">mAP@50</th>
                    <th className="py-2.5 px-2 text-center">Precision</th>
                    <th className="py-2.5 px-2 text-center">Recall</th>
                    <th className="py-2.5 px-2 text-center">F1</th>
                    <th className="py-2.5 px-2 text-center">Mean IoU</th>
                    <th className="py-2.5 px-2 text-right">Latency / FPS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {benchmarkResults
                    .slice()
                    .sort((a, b) => b.map50 - a.map50)
                    .map((res, rank) => (
                      <tr key={res.modelKey} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: getModelColor(res.modelKey) }}
                            />
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {rank === 0 && '🥇 '}
                              {res.modelKey}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-center font-black text-blue-600">
                          {(res.map50 * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 px-2 text-center text-slate-700 dark:text-slate-300">
                          {(res.precision * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 px-2 text-center text-slate-700 dark:text-slate-300">
                          {(res.recall * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 px-2 text-center font-bold text-emerald-600">
                          {(res.f1Score * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 px-2 text-center text-slate-700 dark:text-slate-300">
                          {(res.meanIoU * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-slate-500">
                          {res.avgLatencyMs} ms ({res.fps} FPS)
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Precision-Recall Curve (5 cols) */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs">
            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-3">
              Đường cong Precision–Recall
            </h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={prChartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="recall"
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                  />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {benchmarkResults.map((res) => (
                    <Line
                      key={res.modelKey}
                      type="monotone"
                      dataKey={res.modelKey}
                      stroke={getModelColor(res.modelKey)}
                      strokeWidth={2.5}
                      dot={{ r: 2.5 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Per-Image Error Analysis Table */}
      {samples.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
              Chi tiết từng ảnh &amp; Phân tích lỗi (Error Analysis)
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyErrorsFilter}
                onChange={(e) => setOnlyErrorsFilter(e.target.checked)}
                className="rounded accent-blue-600"
              />
              <span>Chỉ hiện ảnh có bỏ sót (FN) hoặc báo nhầm (FP)</span>
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-semibold uppercase text-[10px]">
                  <th className="py-2.5 px-3">Tên file ảnh</th>
                  <th className="py-2.5 px-3 text-center">File Label</th>
                  <th className="py-2.5 px-3 text-center">Trạng thái</th>
                  <th className="py-2.5 px-3">Tóm tắt sai sót (TP / FP / FN)</th>
                  <th className="py-2.5 px-3 text-right">Xem chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {samples
                  .filter((s) => {
                    if (!onlyErrorsFilter || !s.analysis) return true;
                    return s.analysis.runs.some((r) => {
                      const ev = evaluateModelAgainstGroundTruth(
                        r,
                        s.gtBoxes,
                        iouThreshold,
                        confThreshold
                      );
                      return ev.fp > 0 || ev.fn > 0;
                    });
                  })
                  .map((s) => (
                    <tr key={s.baseName} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-100">
                        {s.imageFile.name}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {s.labelFile || s.datasetLabel ? (
                          <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                            {s.labelFile?.name || s.datasetLabel?.fileName}
                          </span>
                        ) : (
                          <span className="text-[11px] text-amber-600">Chưa có label</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {s.status === 'completed' && (
                          <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Xong
                          </span>
                        )}
                        {s.status === 'running' && (
                          <span className="inline-flex items-center gap-1 text-blue-600 font-bold">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Đang chấm
                          </span>
                        )}
                        {s.status === 'queued' && (
                          <span className="text-slate-400">Chờ lượt</span>
                        )}
                        {s.status === 'failed' && (
                          <span className="inline-flex items-center gap-1 text-rose-600 font-bold" title={s.error}>
                            <AlertTriangle className="w-3.5 h-3.5" /> Lỗi
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {s.analysis ? (
                          <div className="flex flex-wrap gap-1.5">
                            {s.analysis.runs.map((r) => {
                              const ev = evaluateModelAgainstGroundTruth(
                                r,
                                s.gtBoxes,
                                iouThreshold,
                                confThreshold
                              );
                              return (
                                <span
                                  key={r.runId}
                                  className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                                >
                                  <strong>{r.model.modelKey}</strong>: {ev.tp}/{ev.fp}/{ev.fn}
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {s.analysisId && (
                          <button
                            type="button"
                            onClick={() => navigate(`/compare?analysisId=${s.analysisId}`)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800"
                          >
                            <span>Đối chiếu</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
