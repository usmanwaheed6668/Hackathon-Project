import axiosClient, { USE_MOCKS, runWithMockMetrics } from './axiosClient';
import { mockHandlers } from '../mocks/mockHandlers';

export const preferencesApi = {
  getPreferences() {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.getPreferences());
    return axiosClient.get('/my/preferences').then((r) => r.data);
  },
  updatePreferences(prefs) {
    if (USE_MOCKS) return runWithMockMetrics(() => mockHandlers.updatePreferences(prefs));
    return axiosClient.put('/my/preferences', prefs).then((r) => r.data);
  },
};
