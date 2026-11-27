import axios from 'axios';
import { getOrCreateDeviceId } from '../utils/storage';

export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

let inMemoryAccessToken = null;
let refreshPromise = null;

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function getAccessToken() {
  return inMemoryAccessToken;
}

const networkListeners = new Set();
const unauthorizedListeners = new Set();
const forbiddenListeners = new Set();
const passwordChangeRequiredListeners = new Set();
const tokenRefreshedListeners = new Set();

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

export function onPasswordChangeRequired(listener) {
  passwordChangeRequiredListeners.add(listener);
  return () => passwordChangeRequiredListeners.delete(listener);
}

function emitPasswordChangeRequired() {
  for (const fn of passwordChangeRequiredListeners) {
    try {
      fn();
    } catch {
      // ignore
    }
  }
}

export function onTokenRefreshed(listener) {
  tokenRefreshedListeners.add(listener);
  return () => tokenRefreshedListeners.delete(listener);
}

function emitTokenRefreshed(authData) {
  for (const fn of tokenRefreshedListeners) {
    try {
      fn(authData);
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
      if (normalized.code === 'PasswordChangeRequired') {
        emitPasswordChangeRequired();
      } else {
        emitForbidden();
      }
    }
    emitNetworkMetric({ ok: normalized.status < 500, latencyMs, status: normalized.status });
    throw normalized;
  }
}

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosClient.interceptors.request.use((config) => {
  config.metadata = { startTime: performance.now() };
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  config.headers['X-CSRF'] = '1';
  config.headers['X-Device-Id'] = getOrCreateDeviceId();
  return config;
});

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = axiosClient
      .post('/auth/refresh')
      .then((res) => {
        const data = res.data;
        setAccessToken(data?.token || null);
        emitTokenRefreshed(data);
        return data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

axiosClient.interceptors.response.use(
  (response) => {
    const startTime = response.config?.metadata?.startTime;
    const latencyMs = startTime ? Math.round(performance.now() - startTime) : null;
    emitNetworkMetric({ ok: true, latencyMs, status: response.status });
    return response;
  },
  async (error) => {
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
    const url = error.config?.url || '';
    const isAuthBypass = url.includes('/auth/login') || url.includes('/auth/refresh');

    if (status === 401 && !isAuthBypass && !error.config?._retry) {
      error.config._retry = true;
      try {
        await refreshAccessToken();
        return axiosClient(error.config);
      } catch {
        setAccessToken(null);
        emitUnauthorized();
      }
    } else if (status === 401 && !url.includes('/auth/login')) {
      setAccessToken(null);
      emitUnauthorized();
    } else if (status === 403) {
      if (data?.code === 'PasswordChangeRequired') {
        emitPasswordChangeRequired();
      } else {
        emitForbidden();
      }
    }

    emitNetworkMetric({ ok: status < 500, latencyMs, status });

    return Promise.reject({
      status,
      code: data?.code || `Http${status}`,
      message: data?.message || error.message || 'Request failed.',
      errors: data?.errors || null,
    });
  }
);

export default axiosClient;
