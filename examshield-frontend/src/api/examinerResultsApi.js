import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const examinerResultsApi = {
  getSummary(examId, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerResultsSummary(examId));
    return axiosClient.get(`/examiner/exams/${examId}/results/summary`, { signal }).then((r) => r.data);
  },
  getCandidates(examId, params = {}, { signal } = {}) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.getExaminerResultsCandidates(examId, params));
    }
    return axiosClient
      .get(`/examiner/exams/${examId}/results/candidates`, { params, signal })
      .then((r) => r.data);
  },
  async exportCsv(examId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.exportExaminerResultsCsv(examId));
    const response = await axiosClient.get(`/examiner/exams/${examId}/results/export`, {
      responseType: 'blob',
    });
    return { blob: response.data, filename: `results-${examId}.csv` };
  },
  async exportPdf(examId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.exportExaminerResultsPdf(examId));
    const response = await axiosClient.get(`/examiner/exams/${examId}/results/pdf`, {
      responseType: 'blob',
    });
    return { blob: response.data, filename: `results-${examId}.pdf` };
  },
  publishResults(examId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.publishExaminerResults(examId));
    return axiosClient.post(`/examiner/exams/${examId}/results/publish`).then((r) => r.data);
  },
  recallResults(examId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.recallExaminerResults(examId));
    return axiosClient.post(`/examiner/exams/${examId}/results/recall`).then((r) => r.data);
  },
  getQuestionAnalytics(examId, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerQuestionAnalytics(examId));
    return axiosClient
      .get(`/examiner/exams/${examId}/analytics/questions`, { signal })
      .then((r) => r.data);
  },
  getDisputes(examId, params = {}, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerDisputes(examId, params));
    return axiosClient
      .get(`/examiner/exams/${examId}/disputes`, { params, signal })
      .then((r) => r.data);
  },
  resolveDispute(disputeId, payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.resolveExaminerDispute(disputeId, payload));
    return axiosClient.post(`/examiner/disputes/${disputeId}/resolve`, payload).then((r) => r.data);
  },
};
