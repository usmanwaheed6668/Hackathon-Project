import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const authApi = {
  login(credentials) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.login(credentials));
    return axiosClient.post('/auth/login', credentials).then((r) => r.data);
  },
  refresh() {
    if (USE_MOCKS) return Promise.resolve(null);
    return axiosClient.post('/auth/refresh').then((r) => r.data);
  },
  logout() {
    if (USE_MOCKS) return Promise.resolve();
    return axiosClient.post('/auth/logout').then((r) => r.data);
  },
  me() {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.me());
    return axiosClient.get('/auth/me').then((r) => r.data);
  },
  changePassword(payload) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.changePassword(payload));
    return axiosClient.post('/auth/change-password', payload).then((r) => r.data);
  },
};
