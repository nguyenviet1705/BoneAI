import React, { useEffect, useState, useCallback } from 'react';
import { Search, X, FileText, FolderOpen, CheckCircle2, RefreshCw } from 'lucide-react';
import {
  labelService,
  type DatasetLabelFileItem,
  type LabelFormatKey,
} from '../../api/labelService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  imageFileName?: string;
  onSelectLabelFile: (item: DatasetLabelFileItem) => void;
}

export const DatasetLabelPickerModal: React.FC<Props> = ({
  isOpen,
  onClose,
  imageFileName,
  onSelectLabelFile,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [formatFilter, setFormatFilter] = useState<'all' | LabelFormatKey>('all');
  const [exactMatches, setExactMatches] = useState<DatasetLabelFileItem[]>([]);
  const [items, setItems] = useState<DatasetLabelFileItem[]>([]);
  const [rootPath, setRootPath] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Pre-fill search with the current image's base name whenever opened
  useEffect(() => {
    if (!isOpen) return;
    if (imageFileName) {
      const base = imageFileName.replace(/\.(png|jpg|jpeg)$/i, '');
      setSearchQuery(base);
    } else {
      setSearchQuery('');
    }
  }, [isOpen, imageFileName]);

  const runSearch = useCallback(async () => {
    if (!isOpen) return;
    setIsLoading(true);
    try {
      const res = await labelService.searchLabels({
        imageName: imageFileName || undefined,
        q: searchQuery.trim() || undefined,
        format: formatFilter,
        limit: 40,
      });
      setRootPath(res.rootPath);
      setExactMatches(res.exactMatches || []);
      setItems(res.items || []);
    } catch (err) {
      console.error('Lỗi tìm kiếm file label:', err);
      setExactMatches([]);
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  }, [isOpen, imageFileName, searchQuery, formatFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      runSearch();
    }, 250);
    return () => clearTimeout(t);
  }, [runSearch]);

  if (!isOpen) return null;

  const formatBadge = (fmt: LabelFormatKey) => {
    if (fmt === 'yolov5') return 'bg-blue-100 text-blue-700 border-blue-200';
    if (fmt === 'pascalvoc') return 'bg-amber-100 text-amber-800 border-amber-200';
    return 'bg-violet-100 text-violet-700 border-violet-200';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-emerald-600" />
              <span>Chọn file Label từ thư mục Dataset</span>
            </h3>
            <p className="text-[11px] text-slate-400 font-mono mt-0.5 truncate max-w-lg">
              {rootPath || 'F:\\admin\\Download\\folder_structure'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Format Filter */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Lọc theo tên file ảnh (VD: 0001_1297860435_01_WRI-L2_M014)..."
              className="w-full pl-10 pr-24 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400 hover:text-slate-600"
              >
                Xóa lọc
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'all', label: 'Tất cả định dạng' },
                { key: 'yolov5', label: 'YOLOv5 (.txt)' },
                { key: 'pascalvoc', label: 'Pascal VOC (.xml)' },
                { key: 'supervisely', label: 'Supervisely (.json)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFormatFilter(tab.key)}
                className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${
                  formatFilter === tab.key
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* File List */}
        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {isLoading ? (
            <div className="py-10 text-center text-xs text-slate-400">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
              Đang tìm file label khớp trong thư mục dataset...
            </div>
          ) : (
            <>
              {/* Exact Matches Section */}
              {exactMatches.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Khớp chính xác tên ảnh đang chọn ({exactMatches.length})</span>
                  </p>
                  <div className="space-y-1.5">
                    {exactMatches.map((item) => (
                      <button
                        key={`exact-${item.format}-${item.fileName}`}
                        type="button"
                        onClick={() => {
                          onSelectLabelFile(item);
                          onClose();
                        }}
                        className="w-full text-left p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100/70 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 truncate">
                            {item.fileName}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${formatBadge(
                            item.format
                          )}`}
                        >
                          {item.formatDisplay}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Search Results */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Kết quả lọc ({items.length})
                </p>
                {items.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6 bg-slate-50 dark:bg-slate-800/40 rounded-2xl">
                    Không tìm thấy file label nào khớp từ khóa "{searchQuery}".
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {items.map((item) => (
                      <button
                        key={`${item.format}-${item.fileName}`}
                        type="button"
                        onClick={() => {
                          onSelectLabelFile(item);
                          onClose();
                        }}
                        className="w-full text-left p-2.5 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 hover:border-blue-400 hover:bg-blue-50/40 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="text-xs font-mono text-slate-700 dark:text-slate-200 truncate">
                            {item.fileName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-mono text-slate-400">
                            {(item.sizeBytes / 1024).toFixed(1)} KB
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${formatBadge(
                              item.format
                            )}`}
                          >
                            {item.formatDisplay}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
