import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const examinerMonitorApi = {
  getMonitor(examId, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerMonitor(examId));
    return axiosClient.get(`/examiner/exams/${examId}/monitor`, { signal }).then((r) => r.data);
  },
  sendAnnouncement(examId, payload) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.sendExaminerAnnouncement(examId, payload));
    }
    return axiosClient.post(`/examiner/exams/${examId}/announcements`, payload).then((r) => r.data);
  },
  getTimeGrantInfo(attemptId, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getTimeGrantInfo(attemptId));
    return axiosClient.get(`/examiner/attempts/${attemptId}/time-grant-info`, { signal }).then((r) => r.data);
  },
  extendTime(attemptId, payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.extendAttemptTime(attemptId, payload));
    return axiosClient.post(`/examiner/attempts/${attemptId}/extend-time`, payload).then((r) => r.data);
  },
};
