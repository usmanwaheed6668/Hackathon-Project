import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const adminExamsApi = {
  getExams(params = {}, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAdminExams(params));
    return axiosClient.get('/admin/exams', { params, signal }).then((r) => r.data);
  },
  getSummary({ signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAdminExamsSummary());
    return axiosClient.get('/admin/exams/summary', { signal }).then((r) => r.data);
  },
  getExamDetail(id, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAdminExamDetail(id));
    return axiosClient.get(`/admin/exams/${id}`, { signal }).then((r) => r.data);
  },
};
