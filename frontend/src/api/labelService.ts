import { apiClient } from './apiClient';

export type LabelFormatKey = 'yolov5' | 'pascalvoc' | 'supervisely';

export interface DatasetLabelFileItem {
  format: LabelFormatKey;
  formatDisplay: string;
  fileName: string;
  sizeBytes: number;
  isExactMatch: boolean;
}

export interface LabelSearchResponse {
  rootPath: string;
  exists: boolean;
  baseName: string;
  searchTerm?: string;
  exactMatches: DatasetLabelFileItem[];
  items: DatasetLabelFileItem[];
}

export interface LabelContentResponse {
  format: LabelFormatKey;
  fileName: string;
  content: string;
}

export const labelService = {
  async searchLabels(params: {
    imageName?: string;
    q?: string;
    format?: 'all' | LabelFormatKey;
    limit?: number;
  }): Promise<LabelSearchResponse> {
    const response = await apiClient.get<LabelSearchResponse>('/labels/search', {
      params,
    });
    return response.data;
  },

  async getLabelContent(
    format: LabelFormatKey,
    fileName: string
  ): Promise<LabelContentResponse> {
    const response = await apiClient.get<LabelContentResponse>('/labels/content', {
      params: { format, fileName },
    });
    return response.data;
  },
};
