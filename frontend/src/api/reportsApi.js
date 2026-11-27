import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const reportsApi = {
  async downloadReportPdf(attemptId) {
    if (USE_MOCKS) {
      return runWithMockMetrics(() => mockHandlers.downloadReportPdf(attemptId));
    }
    const response = await axiosClient.get(`/reports/attempts/${attemptId}/pdf`, {
      responseType: 'blob',
    });
    const disposition = response.headers['content-disposition'] || '';
    const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
    const filename = match ? match[1].replace(/['"]/g, '') : `result-${attemptId}.pdf`;
    return { blob: response.data, filename };
  },
  verifyCode(code) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.verifyCode(code));
    return axiosClient.get(`/verify/${encodeURIComponent(code)}`).then((r) => r.data);
  },
};
