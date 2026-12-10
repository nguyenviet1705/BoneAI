import React from 'react';
import { GitCompare, CheckCircle2, XCircle, Clock } from 'lucide-react';
import type { AnalysisRunResultDto } from '../../types/analysis.types';
import { getModelColor, normalizeConfidence } from '../../utils/detectionUtils';

interface Props {
  runs: AnalysisRunResultDto[];
  activeRunId: string;
  onSelectRun: (runId: string) => void;
  confThreshold?: number;
}

export const ModelComparisonTable: React.FC<Props> = ({
  runs,
  activeRunId,
  onSelectRun,
  confThreshold = 0.25,
}) => {
  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
          <GitCompare className="w-4 h-4 text-blue-600" />
          <span>So sánh các mô hình đã chạy</span>
        </h3>
        <span className="text-[11px] text-slate-400 font-medium">
          {runs.length} mô hình
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-100 text-slate-400 font-semibold uppercase text-[10px]">
              <th className="py-2 px-2">Mô hình</th>
              <th className="py-2 px-2 text-center">Vùng phát hiện</th>
              <th className="py-2 px-2 text-center">Độ tin cậy TB</th>
              <th className="py-2 px-2 text-right">Thời gian</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {runs.map((run) => {
              const isActive = run.runId === activeRunId;
              const isFailed = run.status === 'Failed';
              const isPending = run.status === 'Pending' || run.status === 'Processing';
              const color = getModelColor(run.model.modelKey);

              const filteredDets = (run.detections || []).filter(
                (d) => normalizeConfidence(d.confidenceScore) >= confThreshold
              );
              const avgConf =
                filteredDets.length > 0
                  ? (
                      (filteredDets.reduce((s, d) => s + normalizeConfidence(d.confidenceScore), 0) /
                        filteredDets.length) *
                      100
                    ).toFixed(1)
                  : null;

              const processingMs =
                run.processingTimeMs != null
                  ? `${run.processingTimeMs} ms`
                  : run.processingTime != null
                  ? `${Math.round(run.processingTime * 1000)} ms`
                  : '-';

              return (
                <tr
                  key={run.runId}
                  onClick={() => onSelectRun(run.runId)}
                  className={`transition-colors cursor-pointer select-none ${
                    isActive
                      ? 'bg-blue-50/70 font-semibold text-blue-900 border-l-4 border-blue-600'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <td className="py-2.5 px-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      {isFailed ? (
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      ) : isPending ? (
                        <Clock className="w-3.5 h-3.5 text-blue-500 animate-spin shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      )}
                      <span className="font-bold truncate max-w-[130px]" title={run.model.modelName}>
                        {run.model.modelKey}
                      </span>
                    </div>
                  </td>

                  <td className="py-2.5 px-2 text-center font-bold tabular-nums">
                    {isFailed ? (
                      <span className="text-rose-500 text-[11px]">Lỗi</span>
                    ) : isPending ? (
                      <span className="text-blue-500 text-[11px]">...</span>
                    ) : (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] ${
                          filteredDets.length > 0
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {filteredDets.length}
                      </span>
                    )}
                  </td>

                  <td className="py-2.5 px-2 text-center font-bold text-slate-800 tabular-nums">
                    {isFailed || isPending ? '-' : avgConf ? `${avgConf}%` : '0%'}
                  </td>

                  <td className="py-2.5 px-2 text-right font-mono text-slate-600 tabular-nums">
                    {isFailed || isPending ? '-' : processingMs}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
