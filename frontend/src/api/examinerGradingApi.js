import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const examinerGradingApi = {
  getGradingQueue(examId, params = {}, { signal } = {}) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.getExaminerGradingQueue(examId, params));
    }
    return axiosClient.get(`/examiner/exams/${examId}/grading`, { params, signal }).then((r) => r.data);
  },
  getScript(attemptId, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerScript(attemptId));
    return axiosClient.get(`/examiner/attempts/${attemptId}/script`, { signal }).then((r) => r.data);
  },
  gradeQuestion(attemptId, attemptQuestionId, payload) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() =>
        mockHandlers.gradeExaminerQuestion(attemptId, attemptQuestionId, payload)
      );
    }
    return axiosClient
      .put(`/examiner/attempts/${attemptId}/questions/${attemptQuestionId}/grade`, payload)
      .then((r) => r.data);
  },
  finalizeScript(attemptId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.finalizeExaminerScript(attemptId));
    return axiosClient.post(`/examiner/attempts/${attemptId}/finalize`).then((r) => r.data);
  },
};
