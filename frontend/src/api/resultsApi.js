import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const resultsApi = {
  getMyResults() {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getMyResults());
    return axiosClient.get('/my/results').then((r) => r.data);
  },
  getResultDetail(attemptId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getResultDetail(attemptId));
    return axiosClient.get(`/my/results/${attemptId}`).then((r) => r.data);
  },
  getAttemptAudit(attemptId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAttemptAudit(attemptId));
    return axiosClient.get(`/attempts/${attemptId}/audit`).then((r) => r.data);
  },
};
