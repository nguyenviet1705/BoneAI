import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Layers,
  XCircle,
  Clock,
  SlidersHorizontal,
  ShieldAlert,
  Link2,
} from 'lucide-react';
import { analysisService } from '../api/analysisService';
import { imageService } from '../api/imageService';
import {
  XRayImageViewer,
  type OverlayLayer,
  type ViewportState,
} from '../components/results/XRayImageViewer';
import { DetectionsTable } from '../components/results/DetectionsTable';
import { ModelComparisonTable } from '../components/results/ModelComparisonTable';
import { ModelInfoWidget } from '../components/results/ModelInfoWidget';
import type { AnalysisResultDto } from '../types/analysis.types';
import {
  computeConsensusBoxes,
  getModelColor,
  normalizeConfidence,
} from '../utils/detectionUtils';
import { generateClinicalPdfReport } from '../utils/pdfReportGenerator';

export const ResultPage: React.FC = () => {
  const { analysisId } = useParams<{ analysisId: string }>();
  const navigate = useNavigate();

  const [analysis, setAnalysis] = useState<AnalysisResultDto | null>(null);
  const [activeRunId, setActiveRunId] = useState<string>('');
  const [viewMode, setViewMode] = useState<'single' | 'consensus'>('single');
  const [confThreshold, setConfThreshold] = useState<number>(0.25);
  const [syncZoom, setSyncZoom] = useState<boolean>(true);
  const [sharedViewport, setSharedViewport] = useState<ViewportState>({ scale: 1, x: 0, y: 0 });
  const [highlightedDetectionId, setHighlightedDetectionId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!analysisId) return;

    let isMounted = true;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;

    const fetchResult = async () => {
      try {
        const data = await analysisService.getAnalysisResult(analysisId);
        if (!isMounted) return;

        setAnalysis(data);
        if (data.runs && data.runs.length > 0) {
          setActiveRunId((prev) => {
            if (prev && data.runs.some((r) => r.runId === prev)) return prev;
            const completedRun = data.runs.find((r) => r.status === 'Completed');
            return completedRun ? completedRun.runId : data.runs[0].runId;
          });
        }

        if (data.overallStatus === 'Pending' || data.overallStatus === 'Processing') {
          pollTimer = setTimeout(fetchResult, 1500);
        } else {
          setIsLoading(false);
        }
      } catch (err: unknown) {
        if (!isMounted) return;
        console.error('Lỗi khi tải kết quả phân tích:', err);
        const msg = err instanceof Error ? err.message : `Không thể tìm thấy kết quả phân tích cho mã ${analysisId}`;
        setError(msg);
        setIsLoading(false);
      }
    };

    fetchResult();

    return () => {
      isMounted = false;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [analysisId]);

  const activeRun = useMemo(() => {
    if (!analysis || analysis.runs.length === 0) return null;
    return analysis.runs.find((r) => r.runId === activeRunId) || analysis.runs[0];
  }, [analysis, activeRunId]);

  const filteredActiveDetections = useMemo(() => {
    if (!activeRun) return [];
    return (activeRun.detections || []).filter(
      (d) => normalizeConfidence(d.confidenceScore) >= confThreshold
    );
  }, [activeRun, confThreshold]);

  const consensusBoxes = useMemo(() => {
    if (!analysis || analysis.runs.length < 2) return [];
    return computeConsensusBoxes(analysis.runs, confThreshold, 0.45);
  }, [analysis, confThreshold]);

  const overlayLayers: OverlayLayer[] = useMemo(() => {
    if (!analysis) return [];

    if (viewMode === 'consensus' && analysis.runs.length >= 2) {
      return [
        {
          id: 'consensus-high',
          name: 'Đồng thuận cao',
          color: '#dc2626',
          visible: true,
          boxes: consensusBoxes
            .filter((c) => c.level === 'high')
            .map((c) => ({
              id: c.id,
              label: 'Đồng thuận cao',
              boundingBox: c.boundingBox,
              badgeText: `Hội chẩn ${c.agreementCount}/${c.totalModels} (${(c.averageConfidence * 100).toFixed(0)}%)`,
            })),
        },
        {
          id: 'consensus-moderate',
          name: 'Đồng thuận TB',
          color: '#ea580c',
          visible: true,
          boxes: consensusBoxes
            .filter((c) => c.level === 'moderate')
            .map((c) => ({
              id: c.id,
              label: 'Đồng thuận TB',
              boundingBox: c.boundingBox,
              badgeText: `Hội chẩn ${c.agreementCount}/${c.totalModels} (${(c.averageConfidence * 100).toFixed(0)}%)`,
            })),
        },
        {
          id: 'consensus-single',
          name: '1 model báo',
          color: '#eab308',
          dashed: true,
          visible: true,
          boxes: consensusBoxes
            .filter((c) => c.level === 'single')
            .map((c) => ({
              id: c.id,
              label: 'Cần kiểm tra',
              boundingBox: c.boundingBox,
              badgeText: `1/${c.totalModels} (${c.supportingModels[0]?.modelKey}) ${(c.averageConfidence * 100).toFixed(0)}%`,
            })),
        },
      ];
    }

    if (!activeRun) return [];
    return [
      {
        id: activeRun.runId,
        name: activeRun.model.modelName,
        color: getModelColor(activeRun.model.modelKey),
        visible: true,
        boxes: filteredActiveDetections.map((d) => ({
          id: d.detectionId,
          label: d.classLabel || 'fracture',
          confidence: d.confidenceScore,
          boundingBox: d.boundingBox,
        })),
      },
    ];
  }, [analysis, viewMode, consensusBoxes, activeRun, filteredActiveDetections]);

  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const handleDownloadReport = async () => {
    if (!analysis || !activeRun) return;
    setIsExportingPdf(true);
    try {
      const origUrl = analysis.originalImage?.originalImageUrl?.startsWith('http')
        ? analysis.originalImage.originalImageUrl
        : imageService.getImageFileUrl(analysis.originalImage?.imageId || analysis.imageId);
      await generateClinicalPdfReport(analysis, origUrl, activeRun.runId, confThreshold);
    } catch (err) {
      console.error('Lỗi xuất báo cáo PDF:', err);
      alert('Không thể tạo báo cáo PDF. Vui lòng thử lại.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  if (isLoading && !analysis) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center space-y-4">
        <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
        <p className="text-sm font-semibold text-slate-600">
          Đang truy xuất kết quả phân tích từ máy chủ...
        </p>
      </div>
    );
  }

  if (error || !analysis) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-xs text-center space-y-4 max-w-md mx-auto my-12">
        <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-800">
          Không tìm thấy kết quả phân tích
        </h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          {error || `Phiên phân tích (${analysisId}) không tồn tại trong cơ sở dữ liệu.`}
        </p>
        <button
          type="button"
          onClick={() => navigate('/analyze')}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors"
        >
          Quay lại màn hình phân tích
        </button>
      </div>
    );
  }

  const originalImageUrl = analysis.originalImage?.originalImageUrl?.startsWith('http')
    ? analysis.originalImage.originalImageUrl
    : analysis.originalImage?.imageId || analysis.imageId
    ? imageService.getImageFileUrl(analysis.originalImage?.imageId || analysis.imageId)
    : '';

  const isMultiModel = analysis.runs.length > 1;
  const isRunCompleted = activeRun?.status === 'Completed';
  const isOverallCompleted = analysis.overallStatus === 'Completed';
  const isOverallProcessing =
    analysis.overallStatus === 'Processing' || analysis.overallStatus === 'Pending';
  const isOverallFailed = analysis.overallStatus === 'Failed';

  return (
    <div className="space-y-6">
      {/* Top Header Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5 flex-wrap">
            <span>Kết quả phân tích</span>
            {isOverallCompleted && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Hoàn thành
              </span>
            )}
            {isOverallProcessing && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">
                <Clock className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                Đang xử lý ({analysis.completedRunsCount}/{analysis.totalRunsCount})
              </span>
            )}
            {isOverallFailed && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                Thất bại
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Mã phiên: <span className="font-mono text-slate-700">{analysis.analysisId}</span> • Chế độ:{' '}
            <strong className="text-slate-700">{analysis.mode}</strong>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isExportingPdf}
            onClick={handleDownloadReport}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200/90 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50"
          >
            <Download className={`w-4 h-4 text-blue-600 ${isExportingPdf ? 'animate-bounce' : ''}`} />
            <span>{isExportingPdf ? 'Đang xuất PDF...' : 'Tải báo cáo PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/analyze')}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-blue-600/20 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Phân tích ảnh mới</span>
          </button>
        </div>
      </div>

      {/* Control Bar: Model Switcher + Consensus Mode + Interactive Confidence Slider (F6) */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
        {/* Left: Model Tabs + Consensus Tab */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 xl:pb-0">
          <span className="text-xs font-bold text-slate-500 px-1 flex items-center gap-1.5 shrink-0">
            <Layers className="w-4 h-4 text-blue-600" />
            <span>Xem kết quả:</span>
          </span>

          {analysis.runs.map((r) => {
            const isTabActive = viewMode === 'single' && r.runId === activeRun?.runId;
            const detCount = (r.detections || []).filter(
              (d) => normalizeConfidence(d.confidenceScore) >= confThreshold
            ).length;

            return (
              <button
                key={r.runId}
                type="button"
                onClick={() => {
                  setViewMode('single');
                  setActiveRunId(r.runId);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-2 ${
                  isTabActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: isTabActive ? '#ffffff' : getModelColor(r.model.modelKey),
                  }}
                />
                <span>{r.model.modelKey}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                    isTabActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {detCount}
                </span>
              </button>
            );
          })}

          {isMultiModel && (
            <button
              type="button"
              onClick={() => setViewMode('consensus')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 border ${
                viewMode === 'consensus'
                  ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Hội chẩn ({consensusBoxes.length})</span>
            </button>
          )}
        </div>

        {/* Right: Interactive Confidence Slider (F6) + Sync Zoom Toggle */}
        <div className="flex flex-wrap items-center gap-4 xl:border-l xl:border-slate-200 xl:pl-4">
          <div className="flex items-center gap-2.5 min-w-[240px]">
            <SlidersHorizontal className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
              Ngưỡng Confidence:
            </span>
            <input
              type="range"
              min={0.15}
              max={0.9}
              step={0.05}
              value={confThreshold}
              onChange={(e) => setConfThreshold(Number(e.target.value))}
              className="w-28 accent-blue-600 cursor-pointer"
            />
            <span className="text-xs font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md tabular-nums">
              {Math.round(confThreshold * 100)}%
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSyncZoom((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
              syncZoom
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-slate-50 text-slate-500 border-slate-200'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Đồng bộ Zoom</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT (8 cols): 2 Synchronized X-Ray Viewers */}
        <div className="lg:col-span-8 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-full">
              <XRayImageViewer
                title="Ảnh X-quang gốc"
                imageUrl={originalImageUrl}
                showDetections={false}
                syncViewport={syncZoom ? sharedViewport : undefined}
                onViewportChange={syncZoom ? setSharedViewport : undefined}
              />
            </div>

            <div className="h-full">
              <XRayImageViewer
                title={
                  viewMode === 'consensus'
                    ? 'Hội chẩn đa mô hình (Consensus)'
                    : `Kết quả phát hiện (${activeRun?.model?.modelKey || 'AI'})`
                }
                imageUrl={originalImageUrl}
                isProcessing={
                  !isRunCompleted && (isOverallProcessing || activeRun?.status === 'Processing')
                }
                overlayLayers={overlayLayers}
                highlightedDetectionId={highlightedDetectionId}
                onHoverDetection={setHighlightedDetectionId}
                syncViewport={syncZoom ? sharedViewport : undefined}
                onViewportChange={syncZoom ? setSharedViewport : undefined}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-medium px-2 pt-1 border-t border-slate-100">
            <span>
              File: <strong className="text-slate-600">{analysis.originalImage?.fileName || `image_${analysis.imageId.slice(0, 8)}`}</strong>
            </span>
            <span>
              Trạng thái lượt chạy:{' '}
              <strong className="text-slate-600">{activeRun?.status || '-'}</strong>
            </span>
          </div>

          {activeRun?.status === 'Failed' && activeRun.errorMessage && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Mô hình gặp lỗi khi suy luận: {activeRun.errorMessage}</span>
            </div>
          )}
        </div>

        {/* RIGHT (4 cols): Consensus Summary, Detections Table, Comparison Table, Model Info */}
        <div className="lg:col-span-4 space-y-5">
          {/* Multi-Model Consensus Summary Card (F5) */}
          {isMultiModel && (
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  <span>Hội chẩn đa mô hình</span>
                </h3>
                <span className="text-[11px] font-semibold text-slate-500">
                  {consensusBoxes.length} cụm vùng
                </span>
              </div>

              {consensusBoxes.length === 0 ? (
                <p className="text-xs text-slate-500 bg-emerald-50/70 border border-emerald-200/70 rounded-xl p-3">
                  Không có mô hình nào phát hiện vùng nghi ngờ ở ngưỡng ≥{' '}
                  {Math.round(confThreshold * 100)}%.
                </p>
              ) : (
                <div className="space-y-2">
                  {consensusBoxes.map((c, idx) => (
                    <div
                      key={c.id}
                      onMouseEnter={() => setHighlightedDetectionId(c.id)}
                      onMouseLeave={() => setHighlightedDetectionId(null)}
                      onClick={() => setViewMode('consensus')}
                      className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                        c.level === 'high'
                          ? 'bg-rose-50/70 border-rose-200 hover:bg-rose-50'
                          : c.level === 'moderate'
                          ? 'bg-orange-50/70 border-orange-200 hover:bg-orange-50'
                          : 'bg-amber-50/60 border-amber-200 hover:bg-amber-50'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span
                          className={
                            c.level === 'high'
                              ? 'text-rose-800'
                              : c.level === 'moderate'
                              ? 'text-orange-800'
                              : 'text-amber-800'
                          }
                        >
                          Vùng #{idx + 1} • Đồng thuận {c.agreementCount}/{c.totalModels}
                        </span>
                        <span className="font-mono text-slate-700">
                          {(c.averageConfidence * 100).toFixed(1)}%
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1">
                        {c.level === 'high'
                          ? 'Mức nghi ngờ Rất cao — toàn bộ mô hình đồng thuận.'
                          : c.level === 'moderate'
                          ? 'Mức nghi ngờ Trung bình — đa số mô hình phát hiện.'
                          : 'Chỉ 1 mô hình báo — cần bác sĩ kiểm tra kỹ.'}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {c.supportingModels.map((m) => (
                          <span
                            key={m.modelKey}
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/80 border border-slate-200 text-slate-700"
                          >
                            {m.modelKey}: {(m.confidence * 100).toFixed(0)}%
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Filtered Detections Table */}
          <DetectionsTable
            detections={filteredActiveDetections}
            highlightedDetectionId={highlightedDetectionId}
            onHoverDetection={setHighlightedDetectionId}
          />

          {/* Multi-Model Real Comparison Table */}
          {isMultiModel && (
            <ModelComparisonTable
              runs={analysis.runs}
              activeRunId={activeRun?.runId || ''}
              onSelectRun={(runId) => {
                setViewMode('single');
                setActiveRunId(runId);
              }}
              confThreshold={confThreshold}
            />
          )}

          {/* Active Model Info */}
          {activeRun && (
            <ModelInfoWidget
              model={activeRun.model}
              processingTimeMs={activeRun.processingTimeMs}
              isMockResult={activeRun.isMockResult}
            />
          )}
        </div>
      </div>
    </div>
  );
};
