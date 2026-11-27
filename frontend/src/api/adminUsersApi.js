import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const adminUsersApi = {
  getUsers(params = {}, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAdminUsers(params));
    return axiosClient.get('/admin/users', { params, signal }).then((r) => r.data);
  },
  getUserDetail(id, { signal } = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getAdminUserDetail(id));
    return axiosClient.get(`/admin/users/${id}`, { signal }).then((r) => r.data);
  },
  createUser(payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.createAdminUser(payload));
    return axiosClient.post('/admin/users', payload).then((r) => r.data);
  },
  updateUser(id, payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.updateAdminUser(id, payload));
    return axiosClient.put(`/admin/users/${id}`, payload).then((r) => r.data);
  },
  resetPassword(id, payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.resetAdminUserPassword(id, payload));
    return axiosClient.post(`/admin/users/${id}/reset-password`, payload).then((r) => r.data);
  },
  deactivateUser(id) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.deactivateAdminUser(id));
    return axiosClient.post(`/admin/users/${id}/deactivate`).then((r) => r.data);
  },
  activateUser(id) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.activateAdminUser(id));
    return axiosClient.post(`/admin/users/${id}/activate`).then((r) => r.data);
  },
  async exportUsers(params = {}) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.exportAdminUsers(params));
    const response = await axiosClient.get('/admin/users/export', {
      params,
      responseType: 'blob',
    });
    const disposition = response.headers['content-disposition'] || '';
    const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
    const filename = match ? match[1].replace(/['"]/g, '') : 'examshield-users.csv';
    return { blob: response.data, filename };
  },
  importUsers(file, dryRun = true) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.importAdminUsers(file, dryRun));
    const form = new FormData();
    form.append('file', file);
    return axiosClient
      .post(`/admin/users/import?dryRun=${dryRun}`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
};
