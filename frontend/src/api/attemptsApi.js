import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const attemptsApi = {
  getAttempt(attemptId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAttempt(attemptId));
    return axiosClient.get(`/attempts/${attemptId}`).then((r) => r.data);
  },
  saveAnswer(attemptId, attemptQuestionId, payload) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.saveAnswer(attemptId, attemptQuestionId, payload));
    }
    return axiosClient
      .put(`/attempts/${attemptId}/answers/${attemptQuestionId}`, payload)
      .then((r) => r.data);
  },
  syncAttempt(attemptId, payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.syncAttempt(attemptId, payload));
    return axiosClient.post(`/attempts/${attemptId}/sync`, payload).then((r) => r.data);
  },
  heartbeat(attemptId, lastAnnouncementId = '') {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.heartbeat(attemptId, lastAnnouncementId));
    }
    const q = lastAnnouncementId ? `?lastAnnouncementId=${encodeURIComponent(lastAnnouncementId)}` : '';
    return axiosClient.post(`/attempts/${attemptId}/heartbeat${q}`).then((r) => r.data);
  },
  postIncident(attemptId, payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.postIncident(attemptId, payload));
    return axiosClient.post(`/attempts/${attemptId}/incidents`, payload).then((r) => r.data);
  },
  saveScratchpad(attemptId, payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.saveScratchpad(attemptId, payload));
    return axiosClient.put(`/attempts/${attemptId}/scratchpad`, payload).then((r) => r.data);
  },
  submitAttempt(attemptId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.submitAttempt(attemptId));
    return axiosClient.post(`/attempts/${attemptId}/submit`).then((r) => r.data);
  },
};
