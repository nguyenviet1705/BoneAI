import { apiClient } from './apiClient';
import type { GetHistoryQuery, AnalysisHistoryResponse } from '../types/history.types';
import type { AnalysisResultDto } from '../types/analysis.types';

export const historyService = {
  async getHistory(query: GetHistoryQuery = {}): Promise<AnalysisHistoryResponse> {
    const params = new URLSearchParams();
    if (query.page) params.append('page', query.page.toString());
    if (query.pageSize) params.append('pageSize', query.pageSize.toString());
    if (query.status) params.append('status', query.status);
    if (query.modelId) params.append('modelId', query.modelId);
    if (query.search) params.append('search', query.search);
    if (query.mode) params.append('mode', query.mode);
    if (query.detectionOutcome) params.append('detectionOutcome', query.detectionOutcome);
    if (query.hasGroundTruth !== undefined) {
      params.append('hasGroundTruth', String(query.hasGroundTruth));
    }
    if (query.dateFrom) params.append('dateFrom', query.dateFrom);
    if (query.dateTo) params.append('dateTo', query.dateTo);
    if (query.sortBy) params.append('sortBy', query.sortBy);
    if (query.sortOrder) params.append('sortOrder', query.sortOrder);

    const response = await apiClient.get<AnalysisHistoryResponse>(`/history?${params.toString()}`);
    return response.data;
  },

  async getHistoryDetail(id: string): Promise<AnalysisResultDto> {
    const response = await apiClient.get<AnalysisResultDto>(`/history/${id}`);
    return response.data;
  },

  async deleteHistory(id: string): Promise<void> {
    await apiClient.delete(`/history/${id}`);
  },
};
