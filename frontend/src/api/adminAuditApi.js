import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const adminAuditApi = {
  getAuditLogs(params = {}, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAdminAuditLogs(params));
    return axiosClient.get('/admin/audit-logs', { params, signal }).then((r) => r.data);
  },
};
