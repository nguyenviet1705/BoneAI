import React, { useState, useRef, useEffect } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ImageOff,
  RefreshCw,
  Sun,
  Contrast,
  Eye,
  EyeOff,
  SlidersHorizontal,
  FlipVertical2,
} from 'lucide-react';
import type { BoundingBoxDto, DetectionItemDto } from '../../types/analysis.types';

export interface OverlayBox {
  id: string;
  label: string;
  confidence?: number;
  boundingBox: BoundingBoxDto;
  badgeText?: string;
}

export interface OverlayLayer {
  id: string;
  name: string;
  color: string;
  dashed?: boolean;
  visible?: boolean;
  boxes: OverlayBox[];
}

export interface ViewportState {
  scale: number;
  x: number;
  y: number;
}

interface Props {
  title: string;
  subtitle?: string;
  imageUrl: string;
  fallbackUrl?: string;
  isProcessing?: boolean;
  detections?: DetectionItemDto[];
  overlayLayers?: OverlayLayer[];
  highlightedDetectionId?: string | null;
  onHoverDetection?: (id: string | null) => void;
  showDetections?: boolean;
  enableRadiologyTools?: boolean;
  compact?: boolean;
  syncViewport?: ViewportState;
  onViewportChange?: (viewport: ViewportState) => void;
  onImageDimensionsLoaded?: (width: number, height: number) => void;
}

export const XRayImageViewer: React.FC<Props> = ({
  title,
  subtitle,
  imageUrl,
  fallbackUrl,
  isProcessing = false,
  detections = [],
  overlayLayers,
  highlightedDetectionId,
  onHoverDetection,
  showDetections = true,
  enableRadiologyTools = true,
  compact = false,
  syncViewport,
  onViewportChange,
  onImageDimensionsLoaded,
}) => {
  const [internalViewport, setInternalViewport] = useState<ViewportState>({
    scale: 1,
    x: 0,
    y: 0,
  });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [currentSrc, setCurrentSrc] = useState<string>(imageUrl);
  const [hasError, setHasError] = useState<boolean>(false);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  // Radiology image enhancement controls
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(100);
  const [invert, setInvert] = useState<boolean>(false);
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const [showAdjustPanel, setShowAdjustPanel] = useState<boolean>(false);

  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const viewport = syncViewport ?? internalViewport;

  const updateViewport = (next: ViewportState) => {
    if (onViewportChange) {
      onViewportChange(next);
    } else {
      setInternalViewport(next);
    }
  };

  useEffect(() => {
    setCurrentSrc(imageUrl);
    setHasError(false);
  }, [imageUrl]);

  const handleZoomIn = () =>
    updateViewport({ ...viewport, scale: Math.min(+(viewport.scale + 0.25).toFixed(2), 4) });

  const handleZoomOut = () => {
    const nextScale = Math.max(+(viewport.scale - 0.25).toFixed(2), 0.75);
    updateViewport(
      nextScale <= 1 ? { scale: nextScale, x: 0, y: 0 } : { ...viewport, scale: nextScale }
    );
  };

  const handleReset = () => {
    updateViewport({ scale: 1, x: 0, y: 0 });
    setBrightness(100);
    setContrast(100);
    setInvert(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.shiftKey || viewport.scale > 1 || e.deltaY < 0) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      const nextScale = Math.min(4, Math.max(0.75, +(viewport.scale + delta).toFixed(2)));
      updateViewport(
        nextScale <= 1 ? { scale: nextScale, x: 0, y: 0 } : { ...viewport, scale: nextScale }
      );
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (viewport.scale > 1) {
      setIsDragging(true);
      dragStartRef.current = { x: e.clientX - viewport.x, y: e.clientY - viewport.y };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging && viewport.scale > 1) {
      updateViewport({
        ...viewport,
        x: e.clientX - dragStartRef.current.x,
        y: e.clientY - dragStartRef.current.y,
      });
    }
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleImageError = () => {
    if (fallbackUrl && currentSrc !== fallbackUrl) {
      setCurrentSrc(fallbackUrl);
    } else {
      setHasError(true);
    }
  };

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const w = e.currentTarget.naturalWidth;
    const h = e.currentTarget.naturalHeight;
    if (w > 0 && h > 0) {
      setNaturalSize({ w, h });
      onImageDimensionsLoaded?.(w, h);
    }
  };

  // Resolve active layers: either custom overlayLayers or default detections layer
  const resolvedLayers: OverlayLayer[] = overlayLayers
    ? overlayLayers.filter((l) => l.visible !== false)
    : showDetections && detections.length > 0
    ? [
        {
          id: 'default-detections',
          name: 'AI Detections',
          color: '#3b82f6',
          visible: true,
          boxes: detections.map((d) => ({
            id: d.detectionId,
            label: d.classLabel || 'fracture',
            confidence: d.confidenceScore,
            boundingBox: d.boundingBox,
          })),
        },
      ]
    : [];

  const totalVisibleBoxes = resolvedLayers.reduce((sum, l) => sum + l.boxes.length, 0);
  const strokeUnit = naturalSize.w > 0 ? Math.max(2, naturalSize.w / 240) : 2.5;
  const fontSizeUnit = naturalSize.w > 0 ? Math.max(12, naturalSize.w / 42) : 14;
  const filterCss = `brightness(${brightness}%) contrast(${contrast}%) ${invert ? 'invert(1)' : ''}`.trim();

  return (
    <div className="flex flex-col h-full">
      {/* Title banner */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900 text-slate-200 text-xs font-semibold rounded-t-2xl border-b border-slate-800">
        <div className="min-w-0">
          <span className="truncate block">{title}</span>
          {subtitle && <span className="text-[10px] text-slate-400 font-normal block truncate">{subtitle}</span>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {totalVisibleBoxes > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
              {totalVisibleBoxes} vùng
            </span>
          )}
          {naturalSize.w > 0 && !compact && (
            <span className="text-[10px] font-mono text-slate-500">
              {naturalSize.w}×{naturalSize.h}
            </span>
          )}
        </div>
      </div>

      {/* Main Medical Image View Container */}
      <div
        className={`relative flex-1 ${
          compact ? 'min-h-[260px] max-h-[340px]' : 'min-h-[380px] max-h-[500px]'
        } bg-slate-950 rounded-b-2xl overflow-hidden flex items-center justify-center select-none ${
          viewport.scale > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        } border border-slate-900 shadow-inner`}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {isProcessing && (
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-xs z-30 flex flex-col items-center justify-center gap-2 text-white">
            <RefreshCw className="w-8 h-8 text-blue-500 animate-spin" />
            <p className="text-xs font-semibold">Đang phân tích hình ảnh X-quang...</p>
          </div>
        )}

        {hasError ? (
          <div className="flex flex-col items-center justify-center gap-2 text-slate-500 p-6 text-center">
            <ImageOff className="w-10 h-10 text-slate-600" />
            <p className="text-xs font-medium">Không thể tải file ảnh từ máy chủ</p>
          </div>
        ) : (
          <div
            className="relative transition-transform duration-75 inline-flex items-center justify-center"
            style={{
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`,
            }}
          >
            {/* Base X-Ray Image */}
            <img
              src={currentSrc}
              alt={title}
              onLoad={handleImageLoad}
              onError={handleImageError}
              style={{ filter: filterCss }}
              className={`${
                compact ? 'max-h-[310px]' : 'max-h-[460px]'
              } max-w-full w-auto h-auto object-contain rounded-sm block pointer-events-none`}
            />

            {/* Pixel-Accurate SVG Bounding Box Overlay */}
            {showOverlay && naturalSize.w > 0 && naturalSize.h > 0 && resolvedLayers.length > 0 && (
              <svg
                viewBox={`0 0 ${naturalSize.w} ${naturalSize.h}`}
                preserveAspectRatio="xMidYMid meet"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {resolvedLayers.map((layer) =>
                  layer.boxes.map((box) => {
                    const isHighlighted = highlightedDetectionId === box.id;
                    const { x, y, width, height } = box.boundingBox;

                    const confText =
                      box.badgeText ??
                      (box.confidence !== undefined
                        ? `${box.label} ${(
                            (box.confidence > 1 ? box.confidence : box.confidence * 100)
                          ).toFixed(1)}%`
                        : box.label);

                    const labelHeight = fontSizeUnit * 1.45;
                    const labelWidth = Math.max(confText.length * fontSizeUnit * 0.62, fontSizeUnit * 4);
                    const labelY = y - labelHeight > 0 ? y - labelHeight : y;

                    return (
                      <g
                        key={`${layer.id}-${box.id}`}
                        className="pointer-events-auto cursor-pointer"
                        onMouseEnter={() => onHoverDetection?.(box.id)}
                        onMouseLeave={() => onHoverDetection?.(null)}
                      >
                        <rect
                          x={x}
                          y={y}
                          width={width}
                          height={height}
                          fill={layer.color}
                          fillOpacity={isHighlighted ? 0.28 : 0.12}
                          stroke={layer.color}
                          strokeWidth={isHighlighted ? strokeUnit * 1.8 : strokeUnit}
                          strokeDasharray={layer.dashed ? `${strokeUnit * 3} ${strokeUnit * 2}` : undefined}
                        />
                        <rect
                          x={x}
                          y={labelY}
                          width={labelWidth}
                          height={labelHeight}
                          rx={strokeUnit * 1.2}
                          fill={layer.color}
                          fillOpacity={0.92}
                        />
                        <text
                          x={x + fontSizeUnit * 0.35}
                          y={labelY + fontSizeUnit * 1.05}
                          fill="#ffffff"
                          fontSize={fontSizeUnit}
                          fontWeight="700"
                          fontFamily="ui-sans-serif, system-ui, sans-serif"
                        >
                          {confText}
                        </text>
                      </g>
                    );
                  })
                )}
              </svg>
            )}
          </div>
        )}

        {/* Radiology Adjustment Popover (Brightness / Contrast / Invert) */}
        {enableRadiologyTools && showAdjustPanel && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute bottom-14 right-3 z-20 w-56 p-3 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-slate-700/80 shadow-xl text-slate-200 space-y-2.5 text-[11px]"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-100">Chỉnh phim X-quang</span>
              <button
                type="button"
                onClick={() => {
                  setBrightness(100);
                  setContrast(100);
                  setInvert(false);
                }}
                className="text-[10px] text-blue-400 hover:text-blue-300 font-semibold"
              >
                Mặc định
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="flex items-center gap-1">
                  <Sun className="w-3 h-3" /> Độ sáng
                </span>
                <span className="font-mono text-slate-200">{brightness}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={200}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full accent-blue-500 h-1.5 bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="flex items-center gap-1">
                  <Contrast className="w-3 h-3" /> Tương phản
                </span>
                <span className="font-mono text-slate-200">{contrast}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={200}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-blue-500 h-1.5 bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={() => setInvert((prev) => !prev)}
              className={`w-full py-1.5 px-2.5 rounded-lg font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                invert
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
              <span>{invert ? 'Đang bật Âm bản (Invert)' : 'Đảo màu Âm bản'}</span>
            </button>
          </div>
        )}

        {/* Floating View Controls (Bottom Right) */}
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute bottom-3 right-3 z-20 flex items-center gap-1 p-1 rounded-xl bg-slate-900/85 backdrop-blur-md border border-slate-700/60 shadow-lg text-slate-300"
        >
          {resolvedLayers.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOverlay((prev) => !prev)}
              title={showOverlay ? 'Ẩn khung đánh dấu' : 'Hiện khung đánh dấu'}
              className={`p-1.5 rounded-lg transition-colors ${
                showOverlay ? 'text-blue-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-800'
              }`}
            >
              {showOverlay ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>
          )}

          {enableRadiologyTools && (
            <button
              type="button"
              onClick={() => setShowAdjustPanel((prev) => !prev)}
              title="Chỉnh độ sáng / tương phản / âm bản"
              className={`p-1.5 rounded-lg transition-colors ${
                showAdjustPanel || brightness !== 100 || contrast !== 100 || invert
                  ? 'text-blue-400 bg-slate-800'
                  : 'hover:text-white hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleZoomIn}
            title="Phóng to"
            className="p-1.5 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            title="Thu nhỏ"
            className="p-1.5 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Đặt lại góc nhìn & bộ lọc"
            className="p-1.5 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <span className="px-1.5 text-[10px] font-mono text-slate-400 border-l border-slate-700 select-none">
            {Math.round(viewport.scale * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
};
