import { apiClient } from './apiClient';
import type { AIModel, AIModelDetail } from '../types/model.types';

export const modelService = {
  /**
   * Lấy danh sách các AI model đang hoạt động từ backend
   */
  async getModels(): Promise<AIModel[]> {
    const response = await apiClient.get<AIModel[]>('/analysis/models');
    return response.data;
  },

  /**
   * Lấy danh sách chi tiết đầy đủ thông số & thống kê cho tất cả mô hình
   */
  async getAllModelDetails(): Promise<AIModelDetail[]> {
    const response = await apiClient.get<AIModelDetail[]>('/models/details');
    return response.data;
  },

  /**
   * Lấy chi tiết đầy đủ thông số & thống kê cho một mô hình cụ thể
   */
  async getModelDetails(id: string): Promise<AIModelDetail> {
    const response = await apiClient.get<AIModelDetail>(`/models/${id}/details`);
    return response.data;
  },

  /**
   * Cập nhật trạng thái kích hoạt (Active/Inactive) của mô hình
   */
  async updateModelStatus(id: string, isActive: boolean): Promise<AIModel> {
    const response = await apiClient.patch<AIModel>(`/models/${id}/status`, { isActive });
    return response.data;
  },

  /**
   * Đồng bộ hóa danh mục mô hình với AI Service
   */
  async syncModels(): Promise<any> {
    const response = await apiClient.post('/models/sync');
    return response.data;
  },

  /**
   * Kiểm tra trạng thái AI Service
   */
  async checkAIServiceHealth(): Promise<{ liveness: string; readiness: string; checkedAt: string }> {
    const response = await apiClient.get<{ liveness: string; readiness: string; checkedAt: string }>('/analysis/ai-service-health');
    return response.data;
  },
};
