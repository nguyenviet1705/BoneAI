import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  History,
  ChevronLeft,
  ChevronRight,
  Eye,
  Trash2,
  ChevronDown,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
  RotateCw,
  Download,
  GitCompare,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import { historyService } from '../api/historyService';
import { modelService } from '../api/modelService';
import { imageService } from '../api/imageService';
import type { AnalysisHistoryItemDto, PaginationMetadataDto } from '../types/history.types';
import type { AIModel } from '../types/model.types';
import { getModelColor } from '../utils/detectionUtils';

export const HistoryPage: React.FC = () => {
  const navigate = useNavigate();

  const [items, setItems] = useState<AnalysisHistoryItemDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMetadataDto>({
    page: 1,
    pageSize: 10,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const [availableModels, setAvailableModels] = useState<AIModel[]>([]);

  // Server-side filters
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [modelFilter, setModelFilter] = useState<string>('');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('');
  const [modeFilter, setModeFilter] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    modelService
      .getModels()
      .then((models) => setAvailableModels(models))
      .catch((err) => console.error('Không thể tải danh sách model:', err));
  }, []);

  const fetchHistory = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await historyService.getHistory({
        page: currentPage,
        pageSize: 10,
        status: statusFilter || undefined,
        modelId: modelFilter || undefined,
        search: debouncedSearch || undefined,
        detectionOutcome: outcomeFilter || undefined,
        mode: modeFilter || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      if (res && res.items) {
        setItems(res.items);
        setPagination(
          res.pagination || {
            page: currentPage,
            pageSize: 10,
            totalItems: res.items.length,
            totalPages: Math.ceil(res.items.length / 10) || 1,
            hasNextPage: false,
            hasPreviousPage: false,
          }
        );
      } else {
        setItems([]);
      }
    } catch (err: unknown) {
      console.error('Lỗi khi tải lịch sử từ API:', err);
      const msg =
        err instanceof Error
          ? err.message
          : 'Không thể kết nối đến máy chủ để lấy dữ liệu lịch sử phân tích.';
      setErrorMessage(msg);
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, statusFilter, modelFilter, debouncedSearch, outcomeFilter, modeFilter]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    setIsDeleting(true);
    try {
      await historyService.deleteHistory(deleteId);
      await fetchHistory();
      setDeleteId(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      alert(`Xóa thất bại: ${msg}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (items.length === 0) return;
    const headers = [
      'AnalysisId',
      'FileName',
      'Mode',
      'Models',
      'Status',
      'TotalDetections',
      'MaxConfidence',
      'TotalProcessingTimeMs',
      'HasGroundTruth',
      'CreatedAt',
    ];
    const rows = items.map((item) => [
      item.analysisId,
      `"${(item.fileName || '').replace(/"/g, '""')}"`,
      item.mode || '',
      `"${(item.modelKeys || []).join('; ')}"`,
      item.status,
      String(item.totalDetections ?? 0),
      item.maxConfidence != null ? `${(item.maxConfidence * 100).toFixed(1)}%` : '',
      item.totalProcessingTimeMs != null ? String(item.totalProcessingTimeMs) : '',
      item.hasGroundTruth ? 'Yes' : 'No',
      item.createdAt,
    ]);

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BoneAI_History_Page${currentPage}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const formatDate = (isoString?: string): string => {
    if (!isoString) return '-';
    try {
      const date = new Date(isoString);
      const pad = (n: number) => n.toString().padStart(2, '0');
      return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(
        date.getHours()
      )}:${pad(date.getMinutes())}`;
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-1">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <History className="w-5 h-5 text-blue-600" />
            <span>Lịch sử phân tích &amp; so sánh</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Tra cứu, lọc theo kết quả phát hiện, chạy lại với mô hình khác hoặc xuất CSV từ cơ sở dữ liệu
          </p>
        </div>

        {/* Filters Group */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Server-side Search Box */}
          <div className="relative min-w-[210px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm tên ảnh, mã phiên..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full bg-white border border-slate-200 text-xs rounded-xl pl-9 pr-3 py-2 text-slate-700 placeholder-slate-400 shadow-xs hover:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          {/* Model Filter */}
          <div className="relative">
            <select
              value={modelFilter}
              onChange={(e) => {
                setModelFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="appearance-none bg-white border border-slate-200 text-xs font-semibold text-slate-700 py-2 pl-3 pr-8 rounded-xl shadow-xs hover:border-blue-300 focus:outline-none cursor-pointer"
            >
              <option value="">Tất cả model</option>
              {availableModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.modelKey}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Detection Outcome Filter */}
          <div className="relative">
            <select
              value={outcomeFilter}
              onChange={(e) => {
                setOutcomeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="appearance-none bg-white border border-slate-200 text-xs font-semibold text-slate-700 py-2 pl-3 pr-8 rounded-xl shadow-xs hover:border-blue-300 focus:outline-none cursor-pointer"
            >
              <option value="">Kết quả: Tất cả</option>
              <option value="positive">Có vùng nghi ngờ gãy</option>
              <option value="negative">Không phát hiện tổn thương</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Mode Filter */}
          <div className="relative">
            <select
              value={modeFilter}
              onChange={(e) => {
                setModeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="appearance-none bg-white border border-slate-200 text-xs font-semibold text-slate-700 py-2 pl-3 pr-8 rounded-xl shadow-xs hover:border-blue-300 focus:outline-none cursor-pointer"
            >
              <option value="">Chế độ: Tất cả</option>
              <option value="SingleModel">1 Mô hình</option>
              <option value="MultiModel">Đa mô hình</option>
              <option value="CompareAll">So sánh tất cả</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Status Filter */}
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="appearance-none bg-white border border-slate-200 text-xs font-semibold text-slate-700 py-2 pl-3 pr-8 rounded-xl shadow-xs hover:border-blue-300 focus:outline-none cursor-pointer"
            >
              <option value="">Trạng thái: Tất cả</option>
              <option value="Completed">Hoàn thành</option>
              <option value="Processing">Đang xử lý</option>
              <option value="PartiallyCompleted">Một phần</option>
              <option value="Failed">Thất bại</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Export CSV */}
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleExportCsv}
            title="Xuất danh sách hiện tại ra file CSV"
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:text-blue-600 hover:border-blue-300 rounded-xl shadow-xs transition-colors disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          {/* Refresh */}
          <button
            type="button"
            onClick={fetchHistory}
            title="Làm mới dữ liệu"
            className="p-2 bg-white border border-slate-200 text-slate-600 hover:text-blue-600 rounded-xl shadow-xs transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={fetchHistory}
            className="px-3 py-1 bg-white border border-rose-200 text-rose-700 font-bold rounded-lg hover:bg-rose-100"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Main Table */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold uppercase text-[10px]">
                <th className="py-3 px-3 w-14">Ảnh</th>
                <th className="py-3 px-3">Tên ảnh / Mã phiên</th>
                <th className="py-3 px-3">Thời gian</th>
                <th className="py-3 px-3">Mô hình AI</th>
                <th className="py-3 px-3">Kết quả phát hiện</th>
                <th className="py-3 px-3">Trạng thái</th>
                <th className="py-3 px-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                    Đang tải lịch sử từ cơ sở dữ liệu...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <History className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-600">
                      Không có lượt phân tích nào khớp bộ lọc.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/analyze')}
                      className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <span>Bắt đầu phân tích ảnh ngay</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const imageUrl = item.originalImageUrl?.startsWith('http')
                    ? item.originalImageUrl
                    : item.imageId
                    ? imageService.getImageFileUrl(item.imageId)
                    : '';

                  const isSuccess = item.status === 'Completed';
                  const isProcessing = item.status === 'Processing' || item.status === 'Pending';
                  const isPartial = item.status === 'PartiallyCompleted';
                  const isFailed = item.status === 'Failed';
                  const detCount = item.totalDetections ?? 0;

                  const targetRoute = item.hasGroundTruth
                    ? `/compare?analysisId=${item.analysisId}`
                    : `/results/${item.analysisId}`;

                  return (
                    <tr
                      key={item.analysisId}
                      className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                      onClick={() => navigate(targetRoute)}
                    >
                      <td className="py-3 px-3">
                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-900 border border-slate-200/80 shadow-inner flex items-center justify-center shrink-0">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt="X-Ray"
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <span className="text-[9px] font-mono text-slate-400">RX</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-slate-800 group-hover:text-blue-600 transition-colors truncate max-w-[200px]">
                              {item.fileName || `Ca chẩn đoán #${item.analysisId.slice(0, 8)}`}
                            </p>
                            {item.hasGroundTruth && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-200">
                                Có GT
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[10px] text-slate-400">
                            ID: {item.analysisId.slice(0, 8)}...
                          </p>
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono text-slate-500 text-[11px] whitespace-nowrap">
                        {formatDate(item.createdAt)}
                      </td>

                      {/* Model Chips */}
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {item.modelKeys && item.modelKeys.length > 0 ? (
                            item.modelKeys.map((mk) => (
                              <span
                                key={mk}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200/70"
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full"
                                  style={{ backgroundColor: getModelColor(mk) }}
                                />
                                {mk}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-500 text-[11px]">
                              {item.modelCount} mô hình
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Detection Outcome */}
                      <td className="py-3 px-3">
                        {isSuccess || isPartial ? (
                          detCount > 0 ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                                <ShieldAlert className="w-3 h-3" />
                                {detCount} vùng nghi ngờ
                              </span>
                              {item.maxConfidence != null && (
                                <p className="text-[10px] font-mono text-slate-400">
                                  Max conf: {(item.maxConfidence * 100).toFixed(1)}%
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              Bình thường
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400 text-[11px]">-</span>
                        )}
                      </td>

                      {/* Status Badge */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isSuccess && (
                          <span className="inline-flex items-center gap-1.5 text-emerald-600 font-bold text-[11px] bg-emerald-50 px-2.5 py-1 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Thành công ({item.completedModelCount}/{item.modelCount})
                          </span>
                        )}
                        {isProcessing && (
                          <span className="inline-flex items-center gap-1.5 text-blue-600 font-bold text-[11px] bg-blue-50 px-2.5 py-1 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                            Đang xử lý
                          </span>
                        )}
                        {isPartial && (
                          <span className="inline-flex items-center gap-1.5 text-amber-600 font-bold text-[11px] bg-amber-50 px-2.5 py-1 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            Một phần ({item.completedModelCount}/{item.modelCount})
                          </span>
                        )}
                        {isFailed && (
                          <span className="inline-flex items-center gap-1.5 text-rose-600 font-bold text-[11px] bg-rose-50 px-2.5 py-1 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            Thất bại
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(targetRoute)}
                            title={item.hasGroundTruth ? 'Xem bảng so sánh GT' : 'Xem chi tiết kết quả'}
                            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
                          >
                            {item.hasGroundTruth ? (
                              <GitCompare className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/analyze?imageId=${item.imageId}`)}
                            title="Chạy lại ảnh này với mô hình khác"
                            className="p-1.5 text-slate-500 hover:text-violet-600 hover:bg-violet-50 rounded-lg transition-colors"
                          >
                            <RotateCw className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteId(item.analysisId)}
                            title="Xóa khỏi lịch sử"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs text-slate-500 font-medium">
          <div>
            Hiển thị{' '}
            <strong className="text-slate-800">
              {items.length > 0 ? (currentPage - 1) * pagination.pageSize + 1 : 0}
            </strong>{' '}
            -{' '}
            <strong className="text-slate-800">
              {Math.min(currentPage * pagination.pageSize, pagination.totalItems)}
            </strong>{' '}
            / <strong className="text-slate-800">{pagination.totalItems}</strong> phiên phân tích
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage <= 1 || !pagination.hasPreviousPage}
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              className="w-8 h-8 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {Array.from({ length: Math.min(Math.max(pagination.totalPages, 1), 7) }, (_, i) => i + 1).map(
              (pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${
                    currentPage === pageNum
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {pageNum}
                </button>
              )
            )}

            <button
              type="button"
              disabled={currentPage >= pagination.totalPages || !pagination.hasNextPage}
              onClick={() => setCurrentPage((p) => Math.min(p + 1, pagination.totalPages))}
              className="w-8 h-8 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Delete Modal */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-800">Xóa lịch sử phân tích?</h3>
              <p className="text-xs text-slate-500">
                Bản ghi này sẽ bị xóa mềm khỏi cơ sở dữ liệu và dọn dẹp ảnh kết quả liên quan.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteId(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-sm"
              >
                {isDeleting ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
