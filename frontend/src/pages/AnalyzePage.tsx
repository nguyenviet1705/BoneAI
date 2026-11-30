import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Cpu,
  AlertTriangle,
  RefreshCw,
  ImageIcon,
  ShieldCheck,
} from 'lucide-react';
import { DropzoneUpload } from '../components/upload/DropzoneUpload';
import { SelectedImageCard } from '../components/upload/SelectedImageCard';
import { ImageGalleryModal } from '../components/upload/ImageGalleryModal';
import { AnalysisProgressModal } from '../components/analysis/AnalysisProgressModal';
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

const pickPrimaryModel = (models: AIModel[]): AIModel | null => {
  if (!models || models.length === 0) return null;
  return (
    models.find((m) => m.modelKey === 'yolov8m' && m.isActive && m.isAvailable) ||
    models.find((m) => m.modelKey === 'yolov8m') ||
    models.find((m) => m.isActive && m.isAvailable) ||
    models[0]
  );
};

export const AnalyzePage: React.FC = () => {
  const navigate = useNavigate();

  // State ảnh
  const [selectedImage, setSelectedImage] = useState<SelectedImageInfo | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // State mô hình duy nhất của hệ thống
  const [primaryModel, setPrimaryModel] = useState<AIModel | null>(null);
  const [isLoadingModel, setIsLoadingModel] = useState<boolean>(true);
  const [modelError, setModelError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);

  const fetchPrimaryModel = useCallback(async (): Promise<{ model: AIModel | null; error: string | null }> => {
    try {
      let data = await modelService.getModels();
      let resolved = pickPrimaryModel(data);

      if (!resolved) {
        await modelService.syncModels();
        data = await modelService.getModels();
        resolved = pickPrimaryModel(data);
      }

      if (resolved) {
        return { model: resolved, error: null };
      }
      return {
        model: null,
        error: 'Hệ thống AI chưa sẵn sàng. Vui lòng kiểm tra kết nối máy chủ.',
      };
    } catch (err) {
      console.error('Không thể tải thông tin mô hình từ backend:', err);
      return {
        model: null,
        error: 'Không thể kết nối đến máy chủ AI. Vui lòng thử lại.',
      };
    }
  }, []);

  const loadPrimaryModel = useCallback(async () => {
    setIsLoadingModel(true);
    setModelError(null);
    const { model, error } = await fetchPrimaryModel();
    setPrimaryModel(model);
    setModelError(error);
    setIsLoadingModel(false);
  }, [fetchPrimaryModel]);

  useEffect(() => {
    let isMounted = true;
    fetchPrimaryModel().then(({ model, error }) => {
      if (!isMounted) return;
      setPrimaryModel(model);
      setModelError(error);
      setIsLoadingModel(false);
    });
    return () => {
      isMounted = false;
    };
  }, [fetchPrimaryModel]);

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

  const handleStartAnalysis = async () => {
    if (!selectedImage || !primaryModel) return;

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

      const res = await analysisService.submitAnalysis({
        xRayImageId: imageId,
        mode: AnalysisMode.SingleModel,
        aiModelId: primaryModel.id,
        selectedModelIds: [primaryModel.id],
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

  const canAnalyze = Boolean(selectedImage && primaryModel && !isUploading && !isAnalyzing && !isLoadingModel);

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

        {/* ===================== CỘT PHẢI: Ảnh đã chọn & Bắt đầu phân tích ===================== */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-800">
                Thông tin phiên phân tích
              </h2>

              {isLoadingModel ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  Đang kết nối AI...
                </span>
              ) : primaryModel ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {primaryModel.name} sẵn sàng
                </span>
              ) : (
                <button
                  type="button"
                  onClick={loadPrimaryModel}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  Thử kết nối lại
                </button>
              )}
            </div>

            {modelError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{modelError}</span>
                </div>
                <button
                  type="button"
                  onClick={loadPrimaryModel}
                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 shrink-0"
                >
                  Thử lại
                </button>
              </div>
            )}

            {/* Preview ảnh đã chọn hoặc empty state */}
            {selectedImage ? (
              <SelectedImageCard
                image={selectedImage}
                onRemove={handleRemoveImage}
                isUploading={isUploading}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-2">
                <div className="w-11 h-11 rounded-xl bg-white border border-slate-200/80 text-slate-400 flex items-center justify-center mx-auto shadow-xs">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-slate-600">
                  Chưa có ảnh X-quang nào được chọn
                </p>
                <p className="text-[11px] text-slate-400">
                  Hãy tải lên ảnh X-quang cổ tay ở khung bên trái hoặc chọn từ thư viện.
                </p>
              </div>
            )}

            {/* Thông tin pipeline phân tích mặc định (read-only) */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200/60 p-4 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Cpu className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-800 truncate">
                  {primaryModel ? `${primaryModel.name} (${primaryModel.framework})` : 'YOLOv8m Bone Fracture Detector'}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tự động nhận diện vùng nghi ngờ gãy xương cổ tay trên ảnh X-quang (640 × 640)
                </p>
              </div>
            </div>

            {/* Nút hành động Bắt đầu phân tích */}
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <button
                type="button"
                onClick={handleStartAnalysis}
                disabled={!canAnalyze}
                className="w-full py-4 rounded-2xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-base flex items-center justify-center gap-2.5 transition-all duration-200 shadow-md shadow-blue-600/30 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-lg hover:shadow-blue-600/40"
              >
                <span>Bắt đầu phân tích</span>
                <ArrowRight className="w-5 h-5" />
              </button>

              {!selectedImage && (
                <p className="text-center text-xs text-slate-400">
                  * Vui lòng chọn hoặc tải lên một ảnh X-quang để bắt đầu phân tích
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
      <AnalysisProgressModal isOpen={isAnalyzing} model={primaryModel} />
    </div>
  );
};
