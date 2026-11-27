import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const adminQuestionsApi = {
  getQuestions(params = {}, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAdminQuestions(params));
    return axiosClient.get('/admin/questions', { params, signal }).then((r) => r.data);
  },
  getFilters({ signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAdminQuestionFilters());
    return axiosClient.get('/admin/questions/filters', { signal }).then((r) => r.data);
  },
  getQuestionDetail(id, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAdminQuestionDetail(id));
    return axiosClient.get(`/admin/questions/${id}`, { signal }).then((r) => r.data);
  },
};
