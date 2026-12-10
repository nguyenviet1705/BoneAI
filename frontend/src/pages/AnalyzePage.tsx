import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  AlertTriangle,
  ImageIcon,
  ShieldCheck,
} from 'lucide-react';
import { DropzoneUpload } from '../components/upload/DropzoneUpload';
import { SelectedImageCard } from '../components/upload/SelectedImageCard';
import { ImageGalleryModal } from '../components/upload/ImageGalleryModal';
import { AnalysisProgressModal } from '../components/analysis/AnalysisProgressModal';
import { ModelSelectorPanel } from '../components/analysis/ModelSelectorPanel';
import { imageService } from '../api/imageService';
import { modelService } from '../api/modelService';
import { analysisService } from '../api/analysisService';
import { AnalysisMode } from '../types/analysis.types';
import type { SelectedImageInfo, ImageResponse } from '../types/image.types';
import type { AIModel } from '../types/model.types';

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

export const AnalyzePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // State ảnh
  const [selectedImage, setSelectedImage] = useState<SelectedImageInfo | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // State danh sách & chọn nhiều mô hình AI (1, 2, hoặc 3 mô hình)
  const [models, setModels] = useState<AIModel[]>([]);
  const [selectedModelIds, setSelectedModelIds] = useState<string[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState<boolean>(true);
  const [isSyncingModels, setIsSyncingModels] = useState<boolean>(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);

  const loadModels = useCallback(async (forceSync = false) => {
    if (forceSync) {
      setIsSyncingModels(true);
    } else {
      setIsLoadingModels(true);
    }
    setModelError(null);

    try {
      let data = forceSync ? [] : await modelService.getModels();
      if (forceSync || data.length < 3) {
        try {
          await modelService.syncModels();
          data = await modelService.getModels();
        } catch (syncErr) {
          console.warn('Đồng bộ AI Service không thành công, dùng dữ liệu DB hiện tại:', syncErr);
          if (data.length === 0) {
            data = await modelService.getModels();
          }
        }
      }

      setModels(data);

      const eligible = data.filter((m) => m.isActive && m.isAvailable);
      setSelectedModelIds((prev) => {
        const validPrev = prev.filter((id) => eligible.some((m) => m.id === id));
        if (validPrev.length > 0) return validPrev;
        // Mặc định chọn yolov8m nếu có, hoặc model sẵn sàng đầu tiên
        const defaultModel =
          eligible.find((m) => m.modelKey.toLowerCase().includes('yolov8m')) || eligible[0];
        return defaultModel ? [defaultModel.id] : [];
      });

      if (data.length === 0) {
        setModelError('Hệ thống AI chưa có mô hình nào sẵn sàng. Vui lòng kiểm tra AI Service.');
      }
    } catch (err) {
      console.error('Không thể tải danh sách mô hình:', err);
      setModelError('Không thể kết nối đến máy chủ AI. Vui lòng kiểm tra trạng thái dịch vụ.');
    } finally {
      setIsLoadingModels(false);
      setIsSyncingModels(false);
    }
  }, []);

  useEffect(() => {
    loadModels(false);
  }, [loadModels]);

  // Hỗ trợ Re-run từ trang Lịch sử thông qua query ?imageId=...
  useEffect(() => {
    const preselectImageId = searchParams.get('imageId');
    if (!preselectImageId) return;

    imageService
      .getImageById(preselectImageId)
      .then((img) => {
        if (img) {
          handleSelectFromGallery(img);
        }
      })
      .catch((err) => {
        console.warn('Không thể nạp sẵn ảnh từ imageId:', err);
      });
  }, [searchParams]);

  const handleToggleModel = (modelId: string) => {
    setSelectedModelIds((prev) =>
      prev.includes(modelId) ? prev.filter((id) => id !== modelId) : [...prev, modelId]
    );
  };

  const handleSelectAllModels = () => {
    const eligibleIds = models.filter((m) => m.isActive && m.isAvailable).map((m) => m.id);
    const allSelected =
      eligibleIds.length > 0 && eligibleIds.every((id) => selectedModelIds.includes(id));

    if (allSelected) {
      // Giữ lại model đầu tiên thay vì bỏ trống hoàn toàn
      setSelectedModelIds(eligibleIds.length > 0 ? [eligibleIds[0]] : []);
    } else {
      setSelectedModelIds(eligibleIds);
    }
  };

  const handleFileSelected = async (file: File) => {
    setUploadError(null);
    setIsUploading(true);

    const previewUrl = URL.createObjectURL(file);

    const imgElement = new Image();
    imgElement.src = previewUrl;
    imgElement.onload = () => {
      setSelectedImage({
        file,
        previewUrl,
        fileName: file.name,
        fileSizeFormatted: formatFileSize(file.size),
        fileSizeBytes: file.size,
        width: imgElement.naturalWidth,
        height: imgElement.naturalHeight,
        isUploaded: false,
      });
    };

    try {
      const uploaded = await imageService.uploadImage(file);
      setSelectedImage((prev) =>
        prev
          ? {
              ...prev,
              id: uploaded.id,
              isUploaded: true,
            }
          : null
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Lỗi tải ảnh lên máy chủ.';
      setUploadError(message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectFromGallery = (image: ImageResponse) => {
    setUploadError(null);
    const previewUrl = imageService.getImageFileUrl(image.id);

    const imgElement = new Image();
    imgElement.src = previewUrl;
    imgElement.onload = () => {
      setSelectedImage({
        id: image.id,
        fileName: image.fileName,
        previewUrl,
        fileSizeFormatted: formatFileSize(image.fileSize),
        fileSizeBytes: image.fileSize,
        width: imgElement.naturalWidth,
        height: imgElement.naturalHeight,
        isUploaded: true,
      });
    };
  };

  const handleRemoveImage = () => {
    if (selectedImage?.previewUrl && selectedImage.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(selectedImage.previewUrl);
    }
    setSelectedImage(null);
    setUploadError(null);
  };

  const selectedModels = useMemo(
    () => models.filter((m) => selectedModelIds.includes(m.id)),
    [models, selectedModelIds]
  );

  const handleStartAnalysis = async () => {
    if (!selectedImage || selectedModelIds.length === 0) return;

    setUploadError(null);
    setIsAnalyzing(true);

    try {
      let imageId = selectedImage.id;
      if (!imageId && selectedImage.file) {
        const uploaded = await imageService.uploadImage(selectedImage.file);
        imageId = uploaded.id;
        setSelectedImage((prev) =>
          prev ? { ...prev, id: uploaded.id, isUploaded: true } : null
        );
      }

      if (!imageId) {
        throw new Error('Ảnh X-quang chưa được lưu trữ trên hệ thống. Vui lòng thử tải lại ảnh.');
      }

      const eligibleModels = models.filter((m) => m.isActive && m.isAvailable);
      let mode: AnalysisMode;
      if (selectedModelIds.length === 1) {
        mode = AnalysisMode.SingleModel;
      } else if (
        eligibleModels.length >= 2 &&
        selectedModelIds.length === eligibleModels.length
      ) {
        mode = AnalysisMode.CompareAll;
      } else {
        mode = AnalysisMode.MultiModel;
      }

      const res = await analysisService.submitAnalysis({
        xRayImageId: imageId,
        mode,
        aiModelId: selectedModelIds.length === 1 ? selectedModelIds[0] : undefined,
        selectedModelIds,
      });

      if (!res || !res.analysisId) {
        throw new Error('Máy chủ không trả về mã phiên phân tích hợp lệ.');
      }

      navigate(`/results/${res.analysisId}`);
    } catch (err: unknown) {
      console.error('Lỗi khi gửi yêu cầu phân tích:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Không thể thực hiện phân tích. Vui lòng kiểm tra trạng thái máy chủ AI.';
      setUploadError(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const canAnalyze = Boolean(
    selectedImage &&
      selectedModelIds.length > 0 &&
      !isUploading &&
      !isAnalyzing &&
      !isLoadingModels
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* ===================== CỘT TRÁI: Upload ảnh X-quang ===================== */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">
                Ảnh X-quang đầu vào
              </h2>
              {selectedImage && (
                <button
                  type="button"
                  onClick={() => setIsGalleryOpen(true)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors"
                >
                  Đổi từ thư viện
                </button>
              )}
            </div>

            <DropzoneUpload
              onImageSelected={handleFileSelected}
              onOpenGallery={() => setIsGalleryOpen(true)}
              disabled={isUploading || isAnalyzing}
            />

            {uploadError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{uploadError}</span>
              </div>
            )}
          </div>
        </div>

        {/* ===================== CỘT PHẢI: Ảnh đã chọn, Chọn Model & Bắt đầu ===================== */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-800">
                Cấu hình phiên phân tích
              </h2>
              <span className="text-[11px] font-semibold text-slate-400">
                Hỗ trợ chọn 1, 2 hoặc cả 3 mô hình
              </span>
            </div>

            {/* Preview ảnh đã chọn hoặc empty state */}
            {selectedImage ? (
              <SelectedImageCard
                image={selectedImage}
                onRemove={handleRemoveImage}
                isUploading={isUploading}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center space-y-2">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 text-slate-400 flex items-center justify-center mx-auto shadow-xs">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-slate-600">
                  Chưa có ảnh X-quang nào được chọn
                </p>
                <p className="text-[11px] text-slate-400">
                  Hãy tải lên ảnh X-quang ở khung bên trái hoặc chọn từ thư viện.
                </p>
              </div>
            )}

            {/* Multi-Model Selector (1/3, 2/3, hoặc 3/3) */}
            <ModelSelectorPanel
              models={models}
              selectedModelIds={selectedModelIds}
              onToggleModel={handleToggleModel}
              onSelectAll={handleSelectAllModels}
              onSyncModels={() => loadModels(true)}
              isLoading={isLoadingModels}
              isSyncing={isSyncingModels}
              error={modelError}
              disabled={isAnalyzing}
            />

            {/* Nút hành động Bắt đầu phân tích */}
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <button
                type="button"
                onClick={handleStartAnalysis}
                disabled={!canAnalyze}
                className="w-full py-4 rounded-2xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-base flex items-center justify-center gap-2.5 transition-all duration-200 shadow-md shadow-blue-600/30 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-lg hover:shadow-blue-600/40"
              >
                <span>
                  {selectedModelIds.length > 1
                    ? `Bắt đầu phân tích (${selectedModelIds.length} mô hình)`
                    : 'Bắt đầu phân tích'}
                </span>
                <ArrowRight className="w-5 h-5" />
              </button>

              {!selectedImage && (
                <p className="text-center text-xs text-slate-400">
                  * Vui lòng chọn hoặc tải lên một ảnh X-quang để bắt đầu phân tích
                </p>
              )}

              {selectedImage && selectedModelIds.length === 0 && (
                <p className="text-center text-xs text-amber-600 font-medium">
                  * Vui lòng chọn ít nhất 1 mô hình AI để chạy phân tích
                </p>
              )}

              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3.5 py-2.5 flex items-center gap-2.5 text-[11px] text-emerald-900">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Kết quả AI chỉ mang tính hỗ trợ, không thay thế chẩn đoán của bác sĩ.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Thư viện ảnh X-quang */}
      <ImageGalleryModal
        isOpen={isGalleryOpen}
        onClose={() => setIsGalleryOpen(false)}
        onSelectImage={handleSelectFromGallery}
        selectedImageId={selectedImage?.id}
      />

      {/* Modal tiến trình phân tích AI */}
      <AnalysisProgressModal isOpen={isAnalyzing} models={selectedModels} />
    </div>
  );
};
