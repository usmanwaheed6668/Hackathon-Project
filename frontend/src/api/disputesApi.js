import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const disputesApi = {
  getMyDisputes() {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getMyDisputes());
    return axiosClient.get('/my/disputes').then((r) => r.data);
  },
  createDispute(attemptId, payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.createDispute(attemptId, payload));
    return axiosClient.post(`/attempts/${attemptId}/disputes`, payload).then((r) => r.data);
  },
};
