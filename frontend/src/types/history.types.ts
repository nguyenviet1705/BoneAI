export interface GetHistoryQuery {
  page?: number;
  pageSize?: number;
  status?: string;
  modelId?: string;
  search?: string;
  mode?: string;
  detectionOutcome?: string;
  hasGroundTruth?: boolean;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface AnalysisHistoryItemDto {
  analysisId: string;
  imageId: string;
  fileName?: string;
  originalImageUrl: string;
  mode?: string;
  status: string;
  modelCount: number;
  completedModelCount: number;
  failedModelCount: number;
  modelKeys?: string[];
  totalDetections?: number;
  maxConfidence?: number | null;
  totalProcessingTimeMs?: number | null;
  hasGroundTruth?: boolean;
  createdAt: string;
  completedAt?: string;
}

export interface PaginationMetadataDto {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface AnalysisHistoryResponse {
  items: AnalysisHistoryItemDto[];
  pagination: PaginationMetadataDto;
}
