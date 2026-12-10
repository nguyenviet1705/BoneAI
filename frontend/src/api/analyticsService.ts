import { apiClient } from './apiClient';

export interface AnalyticsOverviewDto {
  range: string;
  generatedAt: string;
  summary: {
    totalImages: number;
    totalAnalyses: number;
    completedAnalyses: number;
    failedAnalyses: number;
    positiveAnalyses: number;
    positiveRatePercent: number;
    completionRatePercent: number;
    avgConfidencePercent: number;
    avgLatencyMs: number;
    analysesDeltaPercent: number | null;
    activeModelsCount: number;
    totalModelsCount: number;
  };
  dailyTrend: Array<{
    date: string;
    label: string;
    total: number;
    positive: number;
    negative: number;
    failed: number;
  }>;
  modelPerformance: Array<{
    modelId: string;
    modelKey: string;
    modelName: string;
    framework: string;
    version: string;
    isActive: boolean;
    isAvailable: boolean;
    totalRuns: number;
    completedRuns: number;
    failedRuns: number;
    avgLatencyMs: number;
    avgConfidencePercent: number;
    totalDetections: number;
    positiveRunRatePercent: number;
  }>;
  confidenceDistribution: Array<{
    band: string;
    label: string;
    count: number;
    color: string;
  }>;
  recentAnalyses: Array<{
    analysisId: string;
    imageId: string;
    fileName: string;
    status: string;
    mode: string;
    hasGroundTruth: boolean;
    modelKeys: string[];
    detectionCount: number;
    completedRuns: number;
    totalRuns: number;
    createdAt: string;
  }>;
}

export const analyticsService = {
  async getOverview(range: '7d' | '30d' | '90d' | 'all' = '7d'): Promise<AnalyticsOverviewDto> {
    const response = await apiClient.get<AnalyticsOverviewDto>('/analytics/overview', {
      params: { range },
    });
    return response.data;
  },
};
