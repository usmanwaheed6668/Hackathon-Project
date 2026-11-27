import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const candidateApi = {
  getMyExams() {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getMyExams());
    return axiosClient.get('/my/exams').then((r) => r.data);
  },
  getExamDetail(examId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getExamDetail(examId));
    return axiosClient.get(`/my/exams/${examId}`).then((r) => r.data);
  },
  startExam(examId) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.startExam(examId));
    return axiosClient.post(`/my/exams/${examId}/start`).then((r) => r.data);
  },
};
