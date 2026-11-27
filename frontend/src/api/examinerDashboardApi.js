import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const examinerDashboardApi = {
  getDashboard({ signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerDashboard());
    return axiosClient.get('/examiner/dashboard', { signal }).then((r) => r.data);
  },
  getAllAudit({ page = 1, signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerAllAudit({ page }));
    return axiosClient.get('/examiner/audit', { params: { page }, signal }).then((r) => r.data);
  },
};
