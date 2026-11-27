import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const examinerExamsApi = {
  getExams(params = {}, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerExams(params));
    return axiosClient.get('/examiner/exams', { params, signal }).then((r) => r.data);
  },
  createExam(payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.createExaminerExam(payload));
    return axiosClient.post('/examiner/exams', payload).then((r) => r.data);
  },
  deleteExam(id) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.deleteExaminerExam(id));
    return axiosClient.delete(`/examiner/exams/${id}`).then((r) => r.data);
  },
  getExam(id, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerExam(id));
    return axiosClient.get(`/examiner/exams/${id}`, { signal }).then((r) => r.data);
  },
  updateExam(id, payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.updateExaminerExam(id, payload));
    return axiosClient.put(`/examiner/exams/${id}`, payload).then((r) => r.data);
  },
  updateExamQuestions(id, payload) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.updateExaminerExamQuestions(id, payload));
    }
    return axiosClient.put(`/examiner/exams/${id}/questions`, payload).then((r) => r.data);
  },
  getCandidates(id, params = {}, { signal } = {}) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.getExaminerExamCandidates(id, params));
    }
    return axiosClient.get(`/examiner/exams/${id}/candidates`, { params, signal }).then((r) => r.data);
  },
  lookupCandidates(id, search = '', { signal } = {}) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.lookupExaminerCandidates(id, search));
    }
    return axiosClient
      .get(`/examiner/exams/${id}/candidate-lookup`, { params: { search }, signal })
      .then((r) => r.data);
  },
  enrollCandidates(id, payload) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.enrollExaminerCandidates(id, payload));
    }
    return axiosClient.post(`/examiner/exams/${id}/candidates`, payload).then((r) => r.data);
  },
  removeCandidate(id, candidateId) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.removeExaminerCandidate(id, candidateId));
    }
    return axiosClient.delete(`/examiner/exams/${id}/candidates/${candidateId}`).then((r) => r.data);
  },
  getReview(id, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerExamReview(id));
    return axiosClient.get(`/examiner/exams/${id}/review`, { signal }).then((r) => r.data);
  },
  publishExam(id) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.publishExaminerExam(id));
    return axiosClient.post(`/examiner/exams/${id}/publish`).then((r) => r.data);
  },
  unpublishExam(id) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.unpublishExaminerExam(id));
    return axiosClient.post(`/examiner/exams/${id}/unpublish`).then((r) => r.data);
  },
  createSandbox(id) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.createExaminerSandbox(id));
    return axiosClient.post(`/examiner/exams/${id}/sandbox`).then((r) => r.data);
  },
  getAudit(id, { page = 1, signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerExamAudit(id, { page }));
    return axiosClient.get(`/examiner/exams/${id}/audit`, { params: { page }, signal }).then((r) => r.data);
  },
};
