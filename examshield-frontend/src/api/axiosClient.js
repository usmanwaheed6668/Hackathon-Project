import axios from 'axios';
import { getOrCreateDeviceId, storage } from '../utils/storage';

export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

const networkListeners = new Set();
const unauthorizedListeners = new Set();
const forbiddenListeners = new Set();

export function onNetworkEvent(listener) {
  networkListeners.add(listener);
  return () => networkListeners.delete(listener);
}

export function emitNetworkMetric({ ok, latencyMs, status }) {
  for (const fn of networkListeners) {
    try {
      fn({ ok, latencyMs, status });
    } catch {
      // ignore listener errors
    }
  }
}

export function onUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function emitUnauthorized() {
  for (const fn of unauthorizedListeners) {
    try {
      fn();
    } catch {
      // ignore
    }
  }
}

export function onForbidden(listener) {
  forbiddenListeners.add(listener);
  return () => forbiddenListeners.delete(listener);
}

function emitForbidden() {
  for (const fn of forbiddenListeners) {
    try {
      fn();
    } catch {
      // ignore
    }
  }
}

export async function runWithMockMetrics(fn) {
  const started = performance.now();
  try {
    const result = await fn();
    const latencyMs = Math.round(performance.now() - started);
    emitNetworkMetric({ ok: true, latencyMs, status: 200 });
    return result;
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    const normalized = err?.normalized || {
      status: 500,
      code: 'UnknownError',
      message: err?.message || 'An unexpected error occurred.',
      errors: null,
    };
    if (normalized.status === 401 && normalized.code !== 'InvalidCredentials') {
      emitUnauthorized();
    } else if (normalized.status === 403) {
      emitForbidden();
    }
    emitNetworkMetric({ ok: normalized.status < 500, latencyMs, status: normalized.status });
    throw normalized;
  }
}

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'https://localhost:7001/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosClient.interceptors.request.use((config) => {
  config.metadata = { startTime: performance.now() };
  const token = storage.getRaw('es_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers['X-Device-Id'] = getOrCreateDeviceId();
  return config;
});

axiosClient.interceptors.response.use(
  (response) => {
    const startTime = response.config?.metadata?.startTime;
    const latencyMs = startTime ? Math.round(performance.now() - startTime) : null;
    emitNetworkMetric({ ok: true, latencyMs, status: response.status });
    return response;
  },
  (error) => {
    const startTime = error.config?.metadata?.startTime;
    const latencyMs = startTime ? Math.round(performance.now() - startTime) : null;

    if (!error.response) {
      emitNetworkMetric({ ok: false, latencyMs, status: 0 });
      return Promise.reject({
        status: 0,
        code: 'NetworkError',
        message: 'Unable to reach the server. Check your internet connection.',
        errors: null,
      });
    }

    const { status, data } = error.response;
    emitNetworkMetric({ ok: status < 500, latencyMs, status });

    const isLoginEndpoint = error.config?.url?.includes('/auth/login');
    if (status === 401 && !isLoginEndpoint) {
      emitUnauthorized();
    } else if (status === 403) {
      emitForbidden();
    }

    return Promise.reject({
      status,
      code: data?.code || `Http${status}`,
      message: data?.message || error.message || 'Request failed.',
      errors: data?.errors || null,
    });
  }
);

export default axiosClient;
