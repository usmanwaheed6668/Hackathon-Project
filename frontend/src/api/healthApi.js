import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const healthApi = {
  getHealth({ signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getHealth());
    return axiosClient.get('/health', { signal }).then((r) => r.data);
  },
};
