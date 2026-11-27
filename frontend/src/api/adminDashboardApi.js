import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const adminDashboardApi = {
  getDashboard({ signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAdminDashboard());
    return axiosClient.get('/admin/dashboard', { signal }).then((r) => r.data);
  },
};
