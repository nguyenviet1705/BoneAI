import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Activity, CheckCircle2, AlertCircle, Moon, Sun } from 'lucide-react';
import { modelService } from '../../api/modelService';

export const Header: React.FC = () => {
  const location = useLocation();
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('boneai-theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('boneai-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('boneai-theme', 'light');
    }
  }, [isDark]);

  useEffect(() => {
    modelService
      .checkAIServiceHealth()
      .then((res) => setAiReady(res.readiness === 'Ready'))
      .catch(() => setAiReady(false));
  }, []);

  const getPageInfo = () => {
    switch (location.pathname) {
      case '/dashboard':
      case '/':
        return {
          title: 'Dashboard Tổng quan',
          subtitle: 'Phân tích số liệu lâm sàng & hiệu năng thực tế 3 mô hình AI',
          icon: Activity,
        };
      case '/analyze':
        return {
          title: 'Phân tích ảnh X-quang',
          subtitle: 'Chọn 1, 2 hoặc cả 3 mô hình AI để phát hiện và hội chẩn gãy xương',
          icon: Activity,
        };
      case '/compare':
        return {
          title: 'So sánh & Đánh giá với Nhãn gốc',
          subtitle: 'Đối chiếu 3 mô hình với file label YOLO (.txt) qua IoU, Precision, Recall, F1',
          icon: Activity,
        };
      case '/benchmark':
        return {
          title: 'Batch Benchmark (mAP@50)',
          subtitle: 'Chấm điểm hàng loạt tập ảnh X-quang + file label để xếp hạng 3 mô hình',
          icon: Activity,
        };
      case '/models':
        return {
          title: 'Chi tiết & Tham số Mô hình AI',
          subtitle: 'Xem kiến trúc, weights, tham số inference, chỉ số huấn luyện & thống kê vận hành',
          icon: Activity,
        };
      case '/history':
        return {
          title: 'Lịch sử phân tích',
          subtitle: 'Tra cứu, lọc kết quả, chạy lại hoặc xuất dữ liệu phân tích',
          icon: Activity,
        };
      default:
        if (location.pathname.startsWith('/results')) {
          return {
            title: 'Kết quả phân tích',
            subtitle: 'Đọc phim X-quang tương tác, lọc Confidence & hội chẩn đa mô hình',
            icon: Activity,
          };
        }
        return {
          title: 'BoneAI System',
          subtitle: 'Hệ thống hỗ trợ chẩn đoán gãy xương cổ tay',
          icon: Activity,
        };
    }
  };

  const pageInfo = getPageInfo();

  return (
    <header className="h-20 bg-white/85 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-8 flex items-center justify-between sticky top-0 z-30 shadow-xs transition-colors">
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 tracking-tight flex items-center gap-2">
          {pageInfo.title}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-normal mt-0.5">
          {pageInfo.subtitle}
        </p>
      </div>

      <div className="flex items-center gap-3">
        {/* Dark / Light Mode Toggle */}
        <button
          type="button"
          onClick={() => setIsDark((prev) => !prev)}
          title={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối (Radiology Dark Mode)'}
          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-amber-300 hover:border-blue-300 transition-colors shadow-xs"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* AI Health Badge */}
        {aiReady !== null && (
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
              aiReady
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
            }`}
          >
            {aiReady ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>AI Service Sẵn sàng</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>AI Service Ngoại tuyến</span>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
