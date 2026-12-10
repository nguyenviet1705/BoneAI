import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  GitCompare,
  Upload,
  FileText,
  Play,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Trophy,
  Layers,
  LayoutGrid,
  SlidersHorizontal,
  ShieldAlert,
  Link2,
  X,
} from 'lucide-react';
import { imageService } from '../api/imageService';
import { analysisService } from '../api/analysisService';
import { modelService } from '../api/modelService';
import { AnalysisMode, type AnalysisResultDto } from '../types/analysis.types';
import {
  XRayImageViewer,
  type OverlayLayer,
  type ViewportState,
} from '../components/results/XRayImageViewer';
import {
  computeConsensusBoxes,
  evaluateModelAgainstGroundTruth,
  getModelColor,
  normalizeConfidence,
  parseYoloLabels,
  type GroundTruthBox,
} from '../utils/detectionUtils';

export const ComparePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const imageInputRef = useRef<HTMLInputElement>(null);
  const labelInputRef = useRef<HTMLInputElement>(null);

  // Input state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploadedImageId, setUploadedImageId] = useState<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string>('');
  const [imageFileName, setImageFileName] = useState<string>('');
  const [imageDims, setImageDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const [labelFileName, setLabelFileName] = useState<string>('');
  const [rawLabelText, setRawLabelText] = useState<string>('');
  const [gtBoxes, setGtBoxes] = useState<GroundTruthBox[]>([]);
  const [labelErrors, setLabelErrors] = useState<string[]>([]);

  // Execution state
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResultDto | null>(null);

  // Interactive comparison controls
  const [confThreshold, setConfThreshold] = useState<number>(0.25);
  const [iouThreshold, setIouThreshold] = useState<number>(0.5);
  const [displayMode, setDisplayMode] = useState<'grid' | 'overlay'>('grid');
  const [syncZoom, setSyncZoom] = useState<boolean>(true);
  const [sharedViewport, setSharedViewport] = useState<ViewportState>({ scale: 1, x: 0, y: 0 });
  const [visibleLayers, setVisibleLayers] = useState<Record<string, boolean>>({
    gt: true,
    consensus: false,
  });

  // Load existing comparison analysis if ?analysisId=... is provided
  useEffect(() => {
    const existingId = searchParams.get('analysisId');
    if (!existingId) return;

    setIsRunning(true);
    analysisService
      .getAnalysisResult(existingId)
      .then((res) => {
        setAnalysis(res);
        setUploadedImageId(res.imageId);
        setImageFileName(res.originalImage?.fileName || `image_${res.imageId.slice(0, 8)}`);
        setImagePreviewUrl(imageService.getImageFileUrl(res.imageId));
        setLabelFileName(res.groundTruthFileName || '');
        if (res.groundTruthAnnotations && res.groundTruthAnnotations.length > 0) {
          setGtBoxes(
            res.groundTruthAnnotations.map((g, idx) => ({
              id: g.id || `gt-${idx + 1}`,
              classId: 0,
              classLabel: g.classLabel || 'fracture',
              boundingBox: g.boundingBox,
            }))
          );
        }
        const layerInit: Record<string, boolean> = { gt: true, consensus: false };
        res.runs.forEach((r) => {
          layerInit[r.runId] = true;
        });
        setVisibleLayers(layerInit);
      })
      .catch((err) => {
        console.error('Lỗi tải phiên so sánh:', err);
        setError('Không thể tải phiên so sánh đã lưu.');
      })
      .finally(() => setIsRunning(false));
  }, [searchParams]);

  // Re-parse YOLO label whenever rawLabelText or imageDims change
  useEffect(() => {
    if (!rawLabelText || imageDims.w <= 0 || imageDims.h <= 0) return;
    const { boxes, errors } = parseYoloLabels(rawLabelText, imageDims.w, imageDims.h);
    setGtBoxes(boxes);
    setLabelErrors(errors);
  }, [rawLabelText, imageDims]);

  // Poll analysis until all 3 models complete
  useEffect(() => {
    if (!analysis) return;
    if (analysis.overallStatus !== 'Pending' && analysis.overallStatus !== 'Processing') {
      setIsRunning(false);
      return;
    }

    let isMounted = true;
    const timer = setTimeout(async () => {
      try {
        const updated = await analysisService.getAnalysisResult(analysis.analysisId);
        if (!isMounted) return;
        setAnalysis(updated);
        if (updated.overallStatus !== 'Pending' && updated.overallStatus !== 'Processing') {
          setIsRunning(false);
        }
      } catch (err) {
        console.error('Lỗi polling kết quả so sánh:', err);
        if (isMounted) setIsRunning(false);
      }
    }, 1500);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [analysis]);

  const handleImagePicked = async (file: File) => {
    setError(null);
    setAnalysis(null);
    setImageFile(file);
    setImageFileName(file.name);
    const url = URL.createObjectURL(file);
    setImagePreviewUrl(url);

    const img = new Image();
    img.src = url;
    img.onload = () => {
      setImageDims({ w: img.naturalWidth, h: img.naturalHeight });
    };

    setIsUploading(true);
    try {
      const uploaded = await imageService.uploadImage(file);
      setUploadedImageId(uploaded.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Lỗi tải ảnh X-quang lên máy chủ.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleLabelPicked = async (file: File) => {
    setError(null);
    setLabelFileName(file.name);
    try {
      const text = await file.text();
      setRawLabelText(text);
    } catch {
      setError('Không thể đọc nội dung file label.');
    }
  };

  const handleRunComparison = async () => {
    if (!uploadedImageId && !imageFile) {
      setError('Vui lòng chọn ảnh X-quang gốc trước.');
      return;
    }

    setError(null);
    setIsRunning(true);

    try {
      // Ensure models are synced
      const models = await modelService.getModels();
      if (models.filter((m) => m.isActive && m.isAvailable).length < 3) {
        try {
          await modelService.syncModels();
        } catch {
          // ignore if already synced
        }
      }

      let imgId = uploadedImageId;
      if (!imgId && imageFile) {
        const uploaded = await imageService.uploadImage(imageFile);
        imgId = uploaded.id;
        setUploadedImageId(uploaded.id);
      }
      if (!imgId) throw new Error('Không tìm thấy ID ảnh X-quang.');

      const submitted = await analysisService.submitAnalysis({
        xRayImageId: imgId,
        mode: AnalysisMode.CompareAll,
        groundTruthFileName: labelFileName || undefined,
        groundTruthAnnotations: gtBoxes.map((b) => ({
          className: b.classLabel,
          x: b.boundingBox.x,
          y: b.boundingBox.y,
          width: b.boundingBox.width,
          height: b.boundingBox.height,
        })),
      });

      const detail = await analysisService.getAnalysisResult(submitted.analysisId);
      setAnalysis(detail);
      const layerInit: Record<string, boolean> = { gt: true, consensus: false };
      detail.runs.forEach((r) => {
        layerInit[r.runId] = true;
      });
      setVisibleLayers(layerInit);
    } catch (err: unknown) {
      console.error('Lỗi khi chạy so sánh 3 mô hình:', err);
      setError(err instanceof Error ? err.message : 'Không thể chạy so sánh 3 mô hình.');
      setIsRunning(false);
    }
  };

  // Compute evaluation metrics for each model vs Ground Truth
  const evaluations = useMemo(() => {
    if (!analysis) return [];
    return analysis.runs.map((run) =>
      evaluateModelAgainstGroundTruth(run, gtBoxes, iouThreshold, confThreshold)
    );
  }, [analysis, gtBoxes, iouThreshold, confThreshold]);

  // Identify winners per metric
  const bestStats = useMemo(() => {
    const completed = evaluations.filter((e) => e.status === 'Completed');
    if (completed.length === 0) return { bestF1: -1, bestIoU: -1, fastestMs: Infinity };
    return {
      bestF1: Math.max(...completed.map((e) => e.f1Score)),
      bestIoU: Math.max(...completed.map((e) => e.meanIoU)),
      fastestMs: Math.min(
        ...completed.map((e) => (e.processingTimeMs != null ? e.processingTimeMs : Infinity))
      ),
    };
  }, [evaluations]);

  // Consensus boxes across models
  const consensusBoxes = useMemo(() => {
    if (!analysis || analysis.runs.length < 2) return [];
    return computeConsensusBoxes(analysis.runs, confThreshold, 0.45);
  }, [analysis, confThreshold]);

  // Ground Truth layer
  const gtLayer: OverlayLayer = useMemo(
    () => ({
      id: 'gt',
      name: 'Ground Truth (Bản gốc)',
      color: '#10b981', // emerald-500
      visible: visibleLayers.gt !== false,
      boxes: gtBoxes.map((b, i) => ({
        id: b.id,
        label: b.classLabel,
        boundingBox: b.boundingBox,
        badgeText: `GT #${i + 1}`,
      })),
    }),
    [gtBoxes, visibleLayers.gt]
  );

  // Combined overlay layers for Overlay mode
  const combinedOverlayLayers: OverlayLayer[] = useMemo(() => {
    const layers: OverlayLayer[] = [gtLayer];

    if (analysis) {
      analysis.runs.forEach((run) => {
        const filtered = (run.detections || []).filter(
          (d) => normalizeConfidence(d.confidenceScore) >= confThreshold
        );
        layers.push({
          id: run.runId,
          name: run.model.modelKey,
          color: getModelColor(run.model.modelKey),
          visible: visibleLayers[run.runId] !== false,
          boxes: filtered.map((d) => ({
            id: d.detectionId,
            label: run.model.modelKey,
            confidence: d.confidenceScore,
            boundingBox: d.boundingBox,
          })),
        });
      });

      if (visibleLayers.consensus) {
        layers.push({
          id: 'consensus',
          name: 'Hội chẩn (Consensus)',
          color: '#dc2626',
          dashed: true,
          visible: true,
          boxes: consensusBoxes.map((c) => ({
            id: c.id,
            label: 'Consensus',
            boundingBox: c.boundingBox,
            badgeText: `Hội chẩn ${c.agreementCount}/${c.totalModels}`,
          })),
        });
      }
    }

    return layers;
  }, [gtLayer, analysis, confThreshold, visibleLayers, consensusBoxes]);

  const toggleLayer = (id: string) => {
    setVisibleLayers((prev) => ({ ...prev, [id]: prev[id] === false ? true : false }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <GitCompare className="w-5 h-5 text-blue-600" />
            <span>So sánh 3 Mô hình với Bản gốc (Ground Truth)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Tải lên 1 ảnh X-quang gốc và file label YOLO (.txt) để chạy đồng thời YOLOv8m, YOLOv8s và Faster R-CNN, đối chiếu độ khớp IoU &amp; F1-Score.
          </p>
        </div>
      </div>

      {/* Step 1: Upload Image + Label Card */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Upload X-Ray Image */}
          <div className="rounded-2xl border-2 border-dashed border-slate-200 hover:border-blue-400 bg-slate-50/60 p-5 transition-colors flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-800">1. Chọn ảnh X-quang gốc</p>
                <p className="text-xs text-slate-500 mt-0.5">Hỗ trợ JPEG, PNG (tối đa 10 MB)</p>
                {imageFileName && (
                  <p className="text-xs font-mono text-blue-700 mt-2 truncate bg-blue-50 px-2 py-1 rounded-lg border border-blue-100">
                    ✓ {imageFileName}{' '}
                    {imageDims.w > 0 && `(${imageDims.w}×${imageDims.h})`}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImagePicked(f);
                }}
              />
              <button
                type="button"
                disabled={isUploading || isRunning}
                onClick={() => imageInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-bold text-slate-700 hover:text-blue-600 shadow-xs transition-colors disabled:opacity-50"
              >
                {isUploading ? 'Đang tải ảnh...' : imageFileName ? 'Đổi ảnh khác' : 'Chọn file ảnh'}
              </button>
            </div>
          </div>

          {/* Upload YOLO Label (.txt) */}
          <div className="rounded-2xl border-2 border-dashed border-slate-200 hover:border-emerald-400 bg-slate-50/60 p-5 transition-colors flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-800">
                  2. Chọn file Label gốc (YOLO .txt)
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Định dạng mỗi dòng: <code className="font-mono text-slate-700">class_id xc yc w h</code> (chuẩn hóa 0–1)
                </p>
                {labelFileName && (
                  <div className="flex items-center justify-between gap-2 mt-2 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                    <span className="text-xs font-mono text-emerald-800 truncate">
                      ✓ {labelFileName} ({gtBoxes.length} nhãn gãy xương)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setLabelFileName('');
                        setRawLabelText('');
                        setGtBoxes([]);
                        setLabelErrors([]);
                      }}
                      className="text-emerald-600 hover:text-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={labelInputRef}
                type="file"
                accept=".txt,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleLabelPicked(f);
                }}
              />
              <button
                type="button"
                disabled={isRunning}
                onClick={() => labelInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 text-xs font-bold text-slate-700 hover:text-emerald-700 shadow-xs transition-colors disabled:opacity-50"
              >
                {labelFileName ? 'Đổi file label' : 'Chọn file .txt'}
              </button>
            </div>
          </div>
        </div>

        {/* Label parse warnings */}
        {labelErrors.length > 0 && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Cảnh báo định dạng file label:
            </p>
            <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
              {labelErrors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Action Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="text-xs text-slate-500">
            Hệ thống sẽ chạy đồng thời <strong className="text-slate-700">YOLOv8m</strong>,{' '}
            <strong className="text-slate-700">YOLOv8s</strong> và{' '}
            <strong className="text-slate-700">Faster R-CNN</strong> trên ảnh này và lưu vào lịch sử.
          </div>

          <button
            type="button"
            disabled={!imagePreviewUrl || isUploading || isRunning}
            onClick={handleRunComparison}
            className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-blue-600/25 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isRunning ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Đang chạy 3 mô hình...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>Chạy so sánh cả 3 mô hình</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Preview Ground Truth before running */}
      {imagePreviewUrl && !analysis && (
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <XRayImageViewer
            title={`Xem trước ảnh gốc ${labelFileName ? `+ Ground Truth (${gtBoxes.length} nhãn)` : ''}`}
            imageUrl={imagePreviewUrl}
            overlayLayers={gtBoxes.length > 0 ? [gtLayer] : []}
            onImageDimensionsLoaded={(w, h) => setImageDims({ w, h })}
          />
        </div>
      )}

      {/* Results & Comparison Section */}
      {analysis && (
        <>
          {/* Interactive Sliders & View Mode Switcher */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-semibold text-slate-600">Confidence:</span>
                <input
                  type="range"
                  min={0.15}
                  max={0.9}
                  step={0.05}
                  value={confThreshold}
                  onChange={(e) => setConfThreshold(Number(e.target.value))}
                  className="w-24 accent-blue-600 cursor-pointer"
                />
                <span className="text-xs font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md tabular-nums">
                  {Math.round(confThreshold * 100)}%
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">Ngưỡng IoU khớp GT:</span>
                <input
                  type="range"
                  min={0.3}
                  max={0.75}
                  step={0.05}
                  value={iouThreshold}
                  onChange={(e) => setIouThreshold(Number(e.target.value))}
                  className="w-24 accent-emerald-600 cursor-pointer"
                />
                <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md tabular-nums">
                  {iouThreshold.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSyncZoom((p) => !p)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  syncZoom
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Đồng bộ Zoom</span>
              </button>

              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setDisplayMode('grid')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    displayMode === 'grid'
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>4 Khung song song</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayMode('overlay')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    displayMode === 'overlay'
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Chồng lớp (Overlay)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Visual Comparison Area */}
          {displayMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {/* Panel 1: Ground Truth */}
              <div className="bg-white rounded-3xl p-3 border border-emerald-200 shadow-xs">
                <XRayImageViewer
                  title="Bản gốc (Ground Truth)"
                  subtitle={labelFileName ? `${gtBoxes.length} vùng gãy gốc` : 'Chưa kèm file label'}
                  imageUrl={imagePreviewUrl}
                  overlayLayers={[gtLayer]}
                  compact
                  syncViewport={syncZoom ? sharedViewport : undefined}
                  onViewportChange={syncZoom ? setSharedViewport : undefined}
                />
              </div>

              {/* Panels 2..4: Each AI Model */}
              {analysis.runs.map((run) => {
                const evalItem = evaluations.find((e) => e.runId === run.runId);
                const color = getModelColor(run.model.modelKey);
                const filtered = (run.detections || []).filter(
                  (d) => normalizeConfidence(d.confidenceScore) >= confThreshold
                );

                return (
                  <div
                    key={run.runId}
                    className="bg-white rounded-3xl p-3 border border-slate-200/80 shadow-xs"
                  >
                    <XRayImageViewer
                      title={run.model.modelKey}
                      subtitle={
                        run.status === 'Completed'
                          ? gtBoxes.length > 0 && evalItem
                            ? `F1: ${(evalItem.f1Score * 100).toFixed(1)}% • IoU: ${(evalItem.meanIoU * 100).toFixed(1)}%`
                            : `${filtered.length} vùng • ${run.processingTimeMs ?? '-'} ms`
                          : run.status
                      }
                      imageUrl={imagePreviewUrl}
                      isProcessing={run.status === 'Pending' || run.status === 'Processing'}
                      overlayLayers={[
                        ...(gtBoxes.length > 0
                          ? [{ ...gtLayer, dashed: true, visible: true }]
                          : []),
                        {
                          id: run.runId,
                          name: run.model.modelKey,
                          color,
                          visible: true,
                          boxes: filtered.map((d) => ({
                            id: d.detectionId,
                            label: d.classLabel || 'fracture',
                            confidence: d.confidenceScore,
                            boundingBox: d.boundingBox,
                          })),
                        },
                      ]}
                      compact
                      syncViewport={syncZoom ? sharedViewport : undefined}
                      onViewportChange={syncZoom ? setSharedViewport : undefined}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
              {/* Layer toggles */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-500 mr-1">Bật/tắt lớp:</span>
                <button
                  type="button"
                  onClick={() => toggleLayer('gt')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                    visibleLayers.gt !== false
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-slate-50 text-slate-400 border-slate-200 line-through'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Ground Truth ({gtBoxes.length})
                </button>

                {analysis.runs.map((run) => {
                  const active = visibleLayers[run.runId] !== false;
                  const color = getModelColor(run.model.modelKey);
                  return (
                    <button
                      key={run.runId}
                      type="button"
                      onClick={() => toggleLayer(run.runId)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                        active
                          ? 'bg-white text-slate-800 border-slate-300 shadow-xs'
                          : 'bg-slate-50 text-slate-400 border-slate-200 line-through'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                      {run.model.modelKey}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => toggleLayer('consensus')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                    visibleLayers.consensus
                      ? 'bg-rose-50 text-rose-800 border-rose-300'
                      : 'bg-slate-50 text-slate-500 border-slate-200'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                  Hội chẩn ({consensusBoxes.length})
                </button>
              </div>

              <XRayImageViewer
                title="Chế độ chồng lớp đa mô hình & Ground Truth"
                imageUrl={imagePreviewUrl}
                overlayLayers={combinedOverlayLayers}
              />
            </div>
          )}

          {/* Detailed Quantitative Comparison Table */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <span>Bảng so sánh định lượng: Bản gốc vs 3 Mô hình AI</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Đánh giá tại ngưỡng Confidence ≥ {Math.round(confThreshold * 100)}% và IoU ≥{' '}
                  {iouThreshold.toFixed(2)}
                </p>
              </div>
              {gtBoxes.length === 0 && (
                <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                  Chưa có file label — chỉ hiển thị số vùng, độ tin cậy &amp; thời gian
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 font-semibold uppercase text-[10px]">
                    <th className="py-3 px-3">Nguồn / Mô hình</th>
                    <th className="py-3 px-3 text-center">Số vùng</th>
                    <th className="py-3 px-3 text-center">TP / FP / FN</th>
                    <th className="py-3 px-3 text-center">Precision</th>
                    <th className="py-3 px-3 text-center">Recall</th>
                    <th className="py-3 px-3 text-center">F1-Score</th>
                    <th className="py-3 px-3 text-center">Mean IoU</th>
                    <th className="py-3 px-3 text-center">Confidence TB</th>
                    <th className="py-3 px-3 text-right">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium tabular-nums">
                  {/* Baseline Ground Truth Row */}
                  <tr className="bg-emerald-50/60 text-emerald-950 font-bold">
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <span>Bản gốc (Ground Truth)</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-center">{gtBoxes.length}</td>
                    <td className="py-3.5 px-3 text-center text-emerald-700">Chuẩn đối chiếu</td>
                    <td className="py-3.5 px-3 text-center">100%</td>
                    <td className="py-3.5 px-3 text-center">100%</td>
                    <td className="py-3.5 px-3 text-center">100%</td>
                    <td className="py-3.5 px-3 text-center">100%</td>
                    <td className="py-3.5 px-3 text-center">-</td>
                    <td className="py-3.5 px-3 text-right font-mono">-</td>
                  </tr>

                  {/* Model Rows */}
                  {evaluations.map((ev) => {
                    const color = getModelColor(ev.modelKey);
                    const isBestF1 = gtBoxes.length > 0 && ev.status === 'Completed' && ev.f1Score === bestStats.bestF1 && ev.f1Score > 0;
                    const isBestIoU = gtBoxes.length > 0 && ev.status === 'Completed' && ev.meanIoU === bestStats.bestIoU && ev.meanIoU > 0;
                    const isFastest = ev.status === 'Completed' && ev.processingTimeMs != null && ev.processingTimeMs === bestStats.fastestMs;

                    return (
                      <tr key={ev.runId} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <div>
                              <p className="font-bold text-slate-800">{ev.modelKey}</p>
                              <p className="text-[10px] text-slate-400">{ev.framework}</p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-center font-bold text-slate-800">
                          {ev.status === 'Completed' ? ev.predictedCount : ev.status}
                        </td>

                        <td className="py-3.5 px-3 text-center font-mono">
                          {ev.status !== 'Completed' || gtBoxes.length === 0 ? (
                            <span className="text-slate-400">-</span>
                          ) : (
                            <span>
                              <span className="text-emerald-600 font-bold">{ev.tp}</span> /{' '}
                              <span className="text-amber-600 font-bold">{ev.fp}</span> /{' '}
                              <span className="text-rose-600 font-bold">{ev.fn}</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          {ev.status !== 'Completed' || gtBoxes.length === 0
                            ? '-'
                            : `${(ev.precision * 100).toFixed(1)}%`}
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          {ev.status !== 'Completed' || gtBoxes.length === 0
                            ? '-'
                            : `${(ev.recall * 100).toFixed(1)}%`}
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          {ev.status !== 'Completed' || gtBoxes.length === 0 ? (
                            '-'
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold ${
                                isBestF1
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'text-slate-800'
                              }`}
                            >
                              {isBestF1 && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                              {(ev.f1Score * 100).toFixed(1)}%
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          {ev.status !== 'Completed' || gtBoxes.length === 0 ? (
                            '-'
                          ) : (
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold ${
                                isBestIoU ? 'bg-blue-100 text-blue-800' : 'text-slate-700'
                              }`}
                            >
                              {(ev.meanIoU * 100).toFixed(1)}%
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-center font-semibold text-slate-700">
                          {ev.status === 'Completed'
                            ? `${(ev.averageConfidence * 100).toFixed(1)}%`
                            : '-'}
                        </td>

                        <td className="py-3.5 px-3 text-right font-mono">
                          {ev.processingTimeMs != null ? (
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold ${
                                isFastest ? 'bg-violet-100 text-violet-800' : 'text-slate-600'
                              }`}
                            >
                              {ev.processingTimeMs} ms
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
