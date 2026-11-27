import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const examinerQuestionsApi = {
  getQuestions(params = {}, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerQuestions(params));
    return axiosClient.get('/examiner/questions', { params, signal }).then((r) => r.data);
  },
  getQuestion(id, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerQuestion(id));
    return axiosClient.get(`/examiner/questions/${id}`, { signal }).then((r) => r.data);
  },
  createQuestion(payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.createExaminerQuestion(payload));
    return axiosClient.post('/examiner/questions', payload).then((r) => r.data);
  },
  updateQuestion(id, payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.updateExaminerQuestion(id, payload));
    return axiosClient.put(`/examiner/questions/${id}`, payload).then((r) => r.data);
  },
  duplicateQuestion(id) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.duplicateExaminerQuestion(id));
    return axiosClient.post(`/examiner/questions/${id}/duplicate`).then((r) => r.data);
  },
  archiveQuestion(id) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.archiveExaminerQuestion(id));
    return axiosClient.post(`/examiner/questions/${id}/archive`).then((r) => r.data);
  },
  getCategories({ signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExaminerCategories());
    return axiosClient.get('/examiner/categories', { signal }).then((r) => r.data);
  },
  createCategory(payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.createExaminerCategory(payload));
    return axiosClient.post('/examiner/categories', payload).then((r) => r.data);
  },
};
