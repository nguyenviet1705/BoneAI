import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  Cpu,
  ArrowRight,
  History,
  RefreshCw,
  ShieldAlert,
  Gauge,
  TrendingUp,
  TrendingDown,
  GitCompare,
  Sparkles,
  CheckCircle2,
  Scan,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  Legend,
} from 'recharts';
import { analyticsService, type AnalyticsOverviewDto } from '../api/analyticsService';
import { modelService } from '../api/modelService';
import { imageService } from '../api/imageService';
import { getModelColor } from '../utils/detectionUtils';

type RangeKey = '7d' | '30d' | '90d' | 'all';

const RANGE_OPTIONS: Array<{ key: RangeKey; label: string }> = [
  { key: '7d', label: '7 ngày' },
  { key: '30d', label: '30 ngày' },
  { key: '90d', label: '90 ngày' },
  { key: 'all', label: 'Toàn bộ' },
];

const getTimeAgo = (isoString: string | undefined): string => {
  if (!isoString) return 'Gần đây';
  const parsed = new Date(isoString).getTime();
  if (Number.isNaN(parsed)) return 'Gần đây';
  const diffMin = Math.floor(Math.max(0, Date.now() - parsed) / 60000);
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  return `${Math.floor(diffHour / 24)} ngày trước`;
};

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [range, setRange] = useState<RangeKey>('7d');
  const [data, setData] = useState<AnalyticsOverviewDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async (selectedRange: RangeKey) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await analyticsService.getOverview(selectedRange);
      setData(res);
    } catch (err) {
      console.error('Lỗi tải dữ liệu Analytics:', err);
      setError('Không thể kết nối API thống kê. Hãy kiểm tra Backend Web API.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(range);
  }, [range, loadAnalytics]);

  const handleSyncModels = async () => {
    setIsSyncing(true);
    try {
      await modelService.syncModels();
      await loadAnalytics(range);
    } catch (err) {
      console.error('Đồng bộ AI models thất bại:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  const summary = data?.summary;
  const dailyTrend = data?.dailyTrend || [];
  const modelPerformance = data?.modelPerformance || [];
  const confidenceDist = data?.confidenceDistribution || [];
  const recentAnalyses = data?.recentAnalyses || [];

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Range Selector & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs w-fit">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setRange(opt.key)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                range === opt.key
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <NavLink
            to="/compare"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-600 shadow-xs transition-colors"
          >
            <GitCompare className="w-3.5 h-3.5 text-blue-600" />
            <span>So sánh 3 Model</span>
          </NavLink>

          <NavLink
            to="/analyze"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm shadow-blue-600/25 transition-all"
          >
            <Scan className="w-3.5 h-3.5" />
            <span>Phân tích ảnh mới</span>
          </NavLink>

          <button
            type="button"
            onClick={() => loadAnalytics(range)}
            disabled={isLoading}
            className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-600 shadow-xs transition-colors disabled:opacity-50"
            title="Làm mới số liệu"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Row 1: 4 Clinical KPI Bento Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {/* KPI 1: Tổng phiên phân tích */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-500/30">
              <Activity className="w-5 h-5" />
            </div>
            {summary?.analysesDeltaPercent != null && (
              <span
                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  summary.analysesDeltaPercent >= 0
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                }`}
              >
                {summary.analysesDeltaPercent >= 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {summary.analysesDeltaPercent > 0 ? '+' : ''}
                {summary.analysesDeltaPercent}%
              </span>
            )}
          </div>
          <p className="text-3xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums">
            {isLoading && !summary ? '—' : (summary?.totalAnalyses ?? 0).toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
            Phiên phân tích • {summary?.totalImages ?? 0} ảnh lưu trữ
          </p>
        </div>

        {/* KPI 2: Tỷ lệ phát hiện tổn thương (Positive Rate) */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 text-white flex items-center justify-center shadow-sm shadow-rose-500/30">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 tabular-nums">
              {summary?.positiveAnalyses ?? 0} ca dương tính
            </span>
          </div>
          <p className="text-3xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums">
            {isLoading && !summary ? '—' : `${summary?.positiveRatePercent ?? 0}%`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
            Tỷ lệ phát hiện vùng nghi ngờ gãy xương
          </p>
        </div>

        {/* KPI 3: Độ tin cậy & Tốc độ TB */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm shadow-emerald-500/30">
              <Gauge className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
              {summary?.avgLatencyMs ?? 0} ms/run
            </span>
          </div>
          <p className="text-3xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums">
            {isLoading && !summary ? '—' : `${summary?.avgConfidencePercent ?? 0}%`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
            Độ tin cậy TB • Hoàn tất {summary?.completionRatePercent ?? 0}%
          </p>
        </div>

        {/* KPI 4: Cụm Mô hình AI (Model Fleet) */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 text-white flex items-center justify-center shadow-sm shadow-violet-500/30">
              <Cpu className="w-5 h-5" />
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Đa mô hình
            </span>
          </div>
          <p className="text-3xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums">
            {summary ? `${summary.activeModelsCount} / ${summary.totalModelsCount}` : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
            Mô hình AI sẵn sàng suy luận
          </p>
        </div>
      </div>

      {/* Row 2: Daily Trend (8 cols) + Confidence Distribution (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Stacked Area Chart: Daily Cases */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Xu hướng ca phân tích theo ngày
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Phân tách ca có phát hiện vùng nghi ngờ gãy xương và ca bình thường
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyTrend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradPos" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="gradNeg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.08)',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Area
                  type="monotone"
                  dataKey="positive"
                  name="Phát hiện tổn thương"
                  stroke="#f43f5e"
                  strokeWidth={2.5}
                  fill="url(#gradPos)"
                />
                <Area
                  type="monotone"
                  dataKey="negative"
                  name="Bình thường"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#gradNeg)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Confidence Distribution Histogram */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
              Phân bố độ tin cậy (Confidence)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Nhận diện tỷ lệ vùng phát hiện ở ngưỡng thấp cần bác sĩ kiểm tra kỹ
            </p>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={confidenceDist} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="band" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Số vùng phát hiện" radius={[8, 8, 0, 0]} barSize={32}>
                  {confidenceDist.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: 3-Model Performance Chart (7 cols) + Model Fleet Health (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* 3-Model Comparison Bar Chart */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>So sánh hiệu năng thực tế 3 Mô hình AI</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Độ tin cậy trung bình (%) và Tỷ lệ phát hiện (%) tổng hợp từ các lượt chạy thực tế
              </p>
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelPerformance} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="modelKey" tick={{ fontSize: 12, fill: '#64748b', fontWeight: 700 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="avgConfidencePercent" name="Độ tin cậy TB (%)" fill="#2563eb" radius={[6, 6, 0, 0]} barSize={26} />
                <Bar dataKey="positiveRunRatePercent" name="Tỷ lệ phát hiện (%)" fill="#7c3aed" radius={[6, 6, 0, 0]} barSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Model Fleet Health Panel */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Trạng thái 3 Mô hình AI
              </h3>
              <button
                type="button"
                disabled={isSyncing}
                onClick={handleSyncModels}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 text-slate-600 dark:text-slate-300 hover:text-blue-600 text-[11px] font-bold transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
                <span>Đồng bộ</span>
              </button>
            </div>

            <div className="space-y-3">
              {modelPerformance.map((m) => {
                const isReady = m.isActive && m.isAvailable;
                const color = getModelColor(m.modelKey);
                return (
                  <div
                    key={m.modelId}
                    className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {m.modelKey}{' '}
                          <span className="font-normal text-slate-400">({m.framework})</span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                          {m.completedRuns} lượt • {m.avgLatencyMs} ms • Conf {m.avgConfidencePercent}%
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 border ${
                        isReady
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isReady ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      {isReady ? 'Sẵn sàng' : 'Tắt'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <NavLink
              to="/benchmark"
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-all"
            >
              <span>Chạy Batch Benchmark (mAP@50)</span>
              <ArrowRight className="w-4 h-4" />
            </NavLink>
          </div>
        </div>
      </div>

      {/* Row 4: Recent History */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <History className="w-4 h-4 text-blue-600" />
            <span>Hoạt động phân tích gần đây</span>
          </h3>
          <NavLink
            to="/history"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors"
          >
            Xem toàn bộ lịch sử →
          </NavLink>
        </div>

        {recentAnalyses.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 p-4">
            Chưa có lượt phân tích nào trong khoảng thời gian này.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {recentAnalyses.map((item) => {
              const thumbUrl = item.imageId ? imageService.getImageFileUrl(item.imageId) : '';
              const targetRoute = item.hasGroundTruth
                ? `/compare?analysisId=${item.analysisId}`
                : `/results/${item.analysisId}`;

              return (
                <div
                  key={item.analysisId}
                  onClick={() => navigate(targetRoute)}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 hover:border-blue-300 hover:bg-blue-50/40 dark:hover:bg-slate-800 transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-white font-mono">
                      {thumbUrl ? (
                        <img src={thumbUrl} alt="X-Ray" className="w-full h-full object-cover" />
                      ) : (
                        'RX'
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 truncate">
                        {item.fileName || `Ca #${item.analysisId.slice(0, 8)}`}
                      </p>
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        {item.modelKeys.map((mk) => (
                          <span
                            key={mk}
                            className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          >
                            {mk}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-1">
                    {item.detectionCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                        {item.detectionCount} vùng gãy
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" />
                        Bình thường
                      </span>
                    )}
                    <p className="text-[10px] text-slate-400 font-mono">
                      {getTimeAgo(item.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
