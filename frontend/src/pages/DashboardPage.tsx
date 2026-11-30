import React, { useEffect, useState, useMemo } from 'react';
import {
  Scan,
  Activity,
  Cpu,
  CheckCircle2,
  ArrowRight,
  History,
  RefreshCw,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { historyService } from '../api/historyService';
import { modelService } from '../api/modelService';
import { imageService } from '../api/imageService';
import type { AnalysisHistoryItemDto } from '../types/history.types';
import type { AIModel } from '../types/model.types';

const pickPrimaryModel = (models: AIModel[]): AIModel | null => {
  if (!models || models.length === 0) return null;
  return (
    models.find((m) => m.modelKey === 'yolov8m' && m.isActive && m.isAvailable) ||
    models.find((m) => m.modelKey === 'yolov8m') ||
    models.find((m) => m.isActive && m.isAvailable) ||
    models[0]
  );
};

const getTimeAgo = (isoString: string | undefined, nowMs: number): string => {
  if (!isoString) return 'Gần đây';
  const parsed = new Date(isoString).getTime();
  if (Number.isNaN(parsed)) return 'Gần đây';

  const diffMs = Math.max(0, nowMs - parsed);
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  return `${Math.floor(diffHour / 24)} ngày trước`;
};

const formatDayKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDayLabel = (date: Date): string => {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
};

const getStatusBadge = (status: string) => {
  switch (status) {
    case 'Completed':
      return {
        label: 'Hoàn thành',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dotClass: 'bg-emerald-500',
      };
    case 'Failed':
      return {
        label: 'Thất bại',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        dotClass: 'bg-rose-500',
      };
    case 'PartiallyCompleted':
      return {
        label: 'Một phần',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        dotClass: 'bg-amber-500',
      };
    default:
      return {
        label: 'Đang xử lý',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
        dotClass: 'bg-blue-500 animate-pulse',
      };
  }
};

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [historyItems, setHistoryItems] = useState<AnalysisHistoryItemDto[]>([]);
  const [totalAnalyses, setTotalAnalyses] = useState<number>(0);
  const [totalImages, setTotalImages] = useState<number>(0);
  const [primaryModel, setPrimaryModel] = useState<AIModel | null>(null);
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchDashboardData = async () => {
    const [historyRes, modelsRes, imagesRes, healthRes] = await Promise.allSettled([
      historyService.getHistory({ page: 1, pageSize: 100, sortBy: 'createdAt', sortOrder: 'desc' }),
      modelService.getModels(),
      imageService.getImages(1, 1),
      modelService.checkAIServiceHealth(),
    ]);

    return { historyRes, modelsRes, imagesRes, healthRes, fetchedAt: Date.now() };
  };

  useEffect(() => {
    let isMounted = true;

    fetchDashboardData()
      .then(({ historyRes, modelsRes, imagesRes, healthRes, fetchedAt }) => {
        if (!isMounted) return;

        if (historyRes.status === 'fulfilled') {
          const items = historyRes.value.items || [];
          setHistoryItems(items);
          setTotalAnalyses(historyRes.value.pagination?.totalItems ?? items.length);
        }

        if (modelsRes.status === 'fulfilled') {
          setPrimaryModel(pickPrimaryModel(modelsRes.value || []));
        }

        if (imagesRes.status === 'fulfilled') {
          setTotalImages(imagesRes.value.totalCount || 0);
        }

        if (healthRes.status === 'fulfilled') {
          setAiReady(healthRes.value.readiness === 'Ready');
        } else {
          setAiReady(false);
        }

        setNowMs(fetchedAt);
      })
      .catch((err) => {
        console.error('Lỗi khi tải dữ liệu dashboard:', err);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleRefresh = async () => {
    setIsLoading(true);
    try {
      const { historyRes, modelsRes, imagesRes, healthRes, fetchedAt } = await fetchDashboardData();
      if (historyRes.status === 'fulfilled') {
        const items = historyRes.value.items || [];
        setHistoryItems(items);
        setTotalAnalyses(historyRes.value.pagination?.totalItems ?? items.length);
      }
      if (modelsRes.status === 'fulfilled') {
        setPrimaryModel(pickPrimaryModel(modelsRes.value || []));
      }
      if (imagesRes.status === 'fulfilled') {
        setTotalImages(imagesRes.value.totalCount || 0);
      }
      if (healthRes.status === 'fulfilled') {
        setAiReady(healthRes.value.readiness === 'Ready');
      } else {
        setAiReady(false);
      }
      setNowMs(fetchedAt);
    } finally {
      setIsLoading(false);
    }
  };

  // Thống kê trạng thái thực tế từ các phiên phân tích
  const statusStats = useMemo(() => {
    let completed = 0;
    let failed = 0;
    let processing = 0;

    for (const item of historyItems) {
      if (item.status === 'Completed') completed += 1;
      else if (item.status === 'Failed') failed += 1;
      else processing += 1;
    }

    const sampleTotal = historyItems.length;
    const completionRate = sampleTotal > 0 ? Math.round((completed / sampleTotal) * 100) : 0;

    return { completed, failed, processing, sampleTotal, completionRate };
  }, [historyItems]);

  // Thống kê 7 ngày gần nhất từ dữ liệu thực
  const dailyActivity = useMemo(() => {
    const days: Array<{ key: string; label: string; total: number; completed: number }> = [];
    const baseDate = new Date(nowMs);
    baseDate.setHours(0, 0, 0, 0);

    const bucketMap = new Map<string, { total: number; completed: number }>();

    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() - offset);
      const key = formatDayKey(d);
      bucketMap.set(key, { total: 0, completed: 0 });
      days.push({ key, label: formatDayLabel(d), total: 0, completed: 0 });
    }

    for (const item of historyItems) {
      if (!item.createdAt) continue;
      const created = new Date(item.createdAt);
      if (Number.isNaN(created.getTime())) continue;
      const key = formatDayKey(created);
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.total += 1;
        if (item.status === 'Completed') {
          bucket.completed += 1;
        }
      }
    }

    for (const day of days) {
      const bucket = bucketMap.get(day.key);
      if (bucket) {
        day.total = bucket.total;
        day.completed = bucket.completed;
      }
    }

    const maxCount = Math.max(4, ...days.map((d) => d.total));
    return { days, maxCount };
  }, [historyItems, nowMs]);

  const recentItems = historyItems.slice(0, 4);

  // Tính chu vi cho Donut Chart trạng thái (r = 38 => circumference ~ 238.76)
  const circumference = 2 * Math.PI * 38;
  const donutSegments = useMemo(() => {
    const total = statusStats.sampleTotal;
    if (total === 0) {
      return { completedLen: 0, processingLen: 0, failedLen: 0 };
    }
    const completedLen = (statusStats.completed / total) * circumference;
    const processingLen = (statusStats.processing / total) * circumference;
    const failedLen = (statusStats.failed / total) * circumference;
    return { completedLen, processingLen, failedLen };
  }, [statusStats, circumference]);

  const isModelReady = Boolean(aiReady && primaryModel?.isAvailable);

  return (
    <div className="space-y-7 relative">
      {/* Quick Refresh Row */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-slate-500 font-medium">
            Số liệu tổng hợp trực tiếp từ cơ sở dữ liệu và hệ thống suy luận YOLOv8m
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200/90 text-xs font-semibold text-slate-600 hover:text-blue-600 hover:border-blue-200 shadow-xs transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Top 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Tổng ảnh X-quang */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
            <Scan className="w-5 h-5" />
          </div>
          <p className="text-2xl font-black text-slate-800 tracking-tight">
            {totalImages.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Ảnh X-quang đã lưu trữ
          </p>
        </div>

        {/* Card 2: Tổng phiên phân tích */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
            <Activity className="w-5 h-5" />
          </div>
          <p className="text-2xl font-black text-slate-800 tracking-tight">
            {totalAnalyses.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Phiên phân tích đã chạy
          </p>
        </div>

        {/* Card 3: Tỷ lệ hoàn thành */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <p className="text-2xl font-black text-slate-800 tracking-tight">
            {statusStats.completed.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {statusStats.sampleTotal > 0
              ? `Hoàn tất (${statusStats.completionRate}% gần đây)`
              : 'Phiên phân tích hoàn tất'}
          </p>
        </div>

        {/* Card 4: Trạng thái mô hình AI duy nhất */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Cpu className="w-5 h-5" />
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                aiReady === null
                  ? 'bg-slate-50 text-slate-500 border-slate-200'
                  : isModelReady
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  aiReady === null
                    ? 'bg-slate-400'
                    : isModelReady
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
              />
              {aiReady === null ? 'Đang kiểm tra' : isModelReady ? 'Sẵn sàng' : 'Ngoại tuyến'}
            </span>
          </div>
          <p className="text-xl font-black text-slate-800 tracking-tight truncate">
            {primaryModel?.name || 'YOLOv8m'}
          </p>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Mô hình phát hiện gãy xương
          </p>
        </div>
      </div>

      {/* Row 2: Charts Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Hoạt động 7 ngày qua từ DB */}
        <div className="lg:col-span-8 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <div>
              <h3 className="text-base font-bold text-slate-800">
                Hoạt động phân tích 7 ngày qua
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Số lượng phiên phân tích theo ngày từ cơ sở dữ liệu
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-blue-600">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                Tổng phiên ({dailyActivity.days.reduce((sum, d) => sum + d.total, 0)})
              </span>
              <span className="flex items-center gap-1.5 text-emerald-600">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Hoàn thành ({dailyActivity.days.reduce((sum, d) => sum + d.completed, 0)})
              </span>
            </div>
          </div>

          <div className="relative w-full pt-2">
            {/* Horizontal grid + 7-day bars */}
            <div className="grid grid-cols-7 gap-3 items-end h-48 border-b border-slate-100 pb-2 px-2">
              {dailyActivity.days.map((day) => {
                const totalHeightPct = Math.round((day.total / dailyActivity.maxCount) * 100);
                const completedHeightPct = Math.round((day.completed / dailyActivity.maxCount) * 100);

                return (
                  <div
                    key={day.key}
                    className="flex flex-col items-center justify-end h-full gap-1.5 group"
                  >
                    <span className="text-[11px] font-bold font-mono text-slate-500 group-hover:text-blue-600 transition-colors">
                      {day.total}
                    </span>

                    <div className="w-full max-w-[44px] h-36 bg-slate-50 rounded-xl flex items-end justify-center gap-1 p-1 border border-slate-100">
                      <div
                        title={`Tổng phiên (${day.label}): ${day.total}`}
                        style={{ height: `${Math.max(day.total > 0 ? 10 : 0, totalHeightPct)}%` }}
                        className="w-3.5 rounded-md bg-blue-500/85 group-hover:bg-blue-600 transition-all duration-300"
                      />
                      <div
                        title={`Hoàn thành (${day.label}): ${day.completed}`}
                        style={{ height: `${Math.max(day.completed > 0 ? 10 : 0, completedHeightPct)}%` }}
                        className="w-3.5 rounded-md bg-emerald-400/90 group-hover:bg-emerald-500 transition-all duration-300"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-7 gap-3 pt-2.5 px-2">
              {dailyActivity.days.map((day) => (
                <div
                  key={`${day.key}-label`}
                  className="text-center text-[11px] font-semibold text-slate-400 font-mono"
                >
                  {day.label}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Phân bố trạng thái phiên phân tích */}
        <div className="lg:col-span-4 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-800">Tỷ lệ trạng thái</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Phân bố kết quả các phiên gần đây
            </p>
          </div>

          <div className="relative w-44 h-44 mx-auto flex items-center justify-center my-3">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              {statusStats.sampleTotal === 0 ? (
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="transparent"
                  stroke="#e2e8f0"
                  strokeWidth="13"
                />
              ) : (
                <>
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="transparent"
                    stroke="#10b981"
                    strokeWidth="13"
                    strokeDasharray={`${donutSegments.completedLen} ${circumference}`}
                    strokeDashoffset="0"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="transparent"
                    stroke="#2563eb"
                    strokeWidth="13"
                    strokeDasharray={`${donutSegments.processingLen} ${circumference}`}
                    strokeDashoffset={-donutSegments.completedLen}
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="transparent"
                    stroke="#f43f5e"
                    strokeWidth="13"
                    strokeDasharray={`${donutSegments.failedLen} ${circumference}`}
                    strokeDashoffset={-(donutSegments.completedLen + donutSegments.processingLen)}
                  />
                </>
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              <span className="text-xl font-black text-slate-800">
                {statusStats.sampleTotal > 0 ? `${statusStats.completionRate}%` : '0'}
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                {statusStats.sampleTotal > 0 ? 'Hoàn thành' : 'Chưa có ca'}
              </span>
            </div>
          </div>

          <div className="space-y-2 text-xs font-semibold pt-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                <span>Hoàn thành</span>
              </span>
              <span className="text-slate-500 font-mono text-[11px]">{statusStats.completed}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0" />
                <span>Đang xử lý / Khác</span>
              </span>
              <span className="text-slate-500 font-mono text-[11px]">{statusStats.processing}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                <span>Thất bại</span>
              </span>
              <span className="text-slate-500 font-mono text-[11px]">{statusStats.failed}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Single Model Info & Recent History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Single Model Card */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-800">Mô hình AI đang sử dụng</h3>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                isModelReady
                  ? 'text-emerald-700 bg-emerald-50'
                  : 'text-amber-700 bg-amber-50'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isModelReady ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {isModelReady ? 'Đang sẵn sàng' : 'Chờ kết nối'}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl bg-slate-900 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
              <div className="text-blue-400 text-xs font-mono text-center p-1">
                [X-Ray Wrist]
              </div>
            </div>

            <div className="space-y-1.5 text-xs min-w-0">
              <p className="font-semibold text-slate-700 truncate">
                Model: <strong className="text-slate-900">{primaryModel?.name || 'YOLOv8m'}</strong>
              </p>
              <p className="font-semibold text-slate-700">
                Framework: <strong className="text-slate-900">{primaryModel?.framework || 'Ultralytics / PyTorch'}</strong>
              </p>
              <p className="font-semibold text-slate-700">
                Phiên bản: <strong className="text-slate-900">v{primaryModel?.version || '1.0.0'}</strong>
              </p>
              <p className="font-semibold text-slate-700">
                Cấu hình: <strong className="text-slate-900 font-mono">640×640 • conf 0.20</strong>
              </p>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <NavLink
              to="/analyze"
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow-sm shadow-blue-500/25"
            >
              <span>Phân tích ảnh ngay</span>
              <ArrowRight className="w-4 h-4" />
            </NavLink>
          </div>
        </div>

        {/* Recent History từ cơ sở dữ liệu */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-800">Lịch sử gần đây</h3>
            <NavLink
              to="/history"
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors"
            >
              Xem tất cả →
            </NavLink>
          </div>

          <div className="space-y-3">
            {isLoading ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                Đang tải dữ liệu gần đây từ DB...
              </div>
            ) : recentItems.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs bg-slate-50 rounded-2xl border border-slate-100 p-4">
                <History className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                <p className="font-semibold text-slate-600">
                  Chưa có lượt phân tích nào trong cơ sở dữ liệu.
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Bấm "Phân tích ảnh ngay" để thực hiện ca chẩn đoán đầu tiên.
                </p>
              </div>
            ) : (
              recentItems.map((item) => {
                const statusInfo = getStatusBadge(item.status);
                const thumbUrl = item.imageId ? imageService.getImageFileUrl(item.imageId) : '';

                return (
                  <div
                    key={item.analysisId}
                    onClick={() => navigate(`/results/${item.analysisId}`)}
                    className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/70 border border-slate-100 hover:bg-blue-50/40 hover:border-blue-100 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-slate-900 overflow-hidden flex items-center justify-center text-[10px] text-white font-mono shadow-xs shrink-0">
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt="X-Ray"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          'RX'
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors truncate">
                          {item.fileName || `Ca #${item.analysisId.slice(0, 8)}`}
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono truncate">
                          Ảnh: {item.imageId.slice(0, 8)}...
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusInfo.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotClass}`} />
                        {statusInfo.label}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {getTimeAgo(item.createdAt, nowMs)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
