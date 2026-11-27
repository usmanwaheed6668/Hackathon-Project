import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const examinerImportApi = {
  async downloadTemplate(name) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.downloadImportTemplate(name));
    const response = await axiosClient.get(`/examiner/import/templates/${name}`, {
      responseType: 'blob',
    });
    return { blob: response.data, filename: name };
  },
  importQuestions(file, dryRun = true) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.importQuestions(file, dryRun));
    const form = new FormData();
    form.append('file', file);
    return axiosClient
      .post(`/examiner/import/questions?dryRun=${dryRun}`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  importCandidates(file, examId, dryRun = true) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.importCandidates(file, examId, dryRun));
    const form = new FormData();
    form.append('file', file);
    return axiosClient
      .post(`/examiner/import/candidates?examId=${encodeURIComponent(examId)}&dryRun=${dryRun}`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
};
