import axios from 'axios';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

const ACCESS_TOKEN_KEY = 'reude_access_token';
const REFRESH_TOKEN_KEY = 'reude_refresh_token';
const USER_STORAGE_KEY = 'reude_user';

export const tokenStorage = {
  getAccessToken: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  setTokens: ({ access, refresh }) => {
    if (access) localStorage.setItem(ACCESS_TOKEN_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  },
  getUser: () => {
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setUser: (user) => {
    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  },
  clearAll: () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  },
};

/**
 * Normalize Axios / DRF error responses into a predictable shape.
 */
export function normalizeApiError(error) {
  if (!error) {
    return { status: 0, message: 'An unexpected error occurred.', errors: null };
  }

  if (!error.response) {
    return {
      status: 0,
      message: error.message === 'Network Error'
        ? 'Unable to reach the REUDE server. Please check your connection.'
        : error.message || 'Network error occurred.',
      errors: null,
      raw: error,
    };
  }

  const { status, data } = error.response;
  let message = 'Request failed.';

  const statusFallback = (code) => {
    if (code === 400) return 'Invalid request data (400).';
    if (code === 401) return 'Authentication required or session expired (401).';
    if (code === 403) return 'You do not have permission to perform this action (403).';
    if (code === 404) return 'Requested endpoint or resource was not found (404).';
    if (code >= 500) return `Server error occurred (${code}). Please try again or contact support.`;
    return `Request failed with status ${code}.`;
  };

  if (typeof data === 'string') {
    const trimmed = data.trim();
    const isHtml =
      trimmed.startsWith('<') ||
      /<!doctype\s+html|<html[\s>]/i.test(trimmed);
    if (isHtml) {
      message = statusFallback(status);
    } else {
      message = trimmed || statusFallback(status);
    }
  } else if (data?.detail) {
    message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
  } else if (data?.message) {
    message = data.message;
  } else if (data?.non_field_errors?.[0]) {
    message = data.non_field_errors[0];
  } else if (data && typeof data === 'object') {
    const firstKey = Object.keys(data)[0];
    const firstVal = data[firstKey];
    if (Array.isArray(firstVal) && firstVal.length > 0) {
      message = `${firstKey}: ${firstVal[0]}`;
    } else if (typeof firstVal === 'string') {
      message = `${firstKey}: ${firstVal}`;
    } else {
      message = statusFallback(status);
    }
  } else {
    message = statusFallback(status);
  }

  return {
    status,
    message,
    errors: typeof data === 'object' ? data : null,
    raw: error,
  };
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Request interceptor: attach JWT access token
api.interceptors.request.use(
  (config) => {
    const token = tokenStorage.getAccessToken();
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(normalizeApiError(error))
);

// Refresh queue to prevent concurrent refresh storms on 401
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

const AUTH_SKIP_REFRESH_PATHS = ['/auth/login/', '/auth/refresh/', '/auth/token/refresh/'];

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url || '';

    const shouldSkipRefresh = AUTH_SKIP_REFRESH_PATHS.some((path) => requestUrl.includes(path));

    if (status === 401 && originalRequest && !originalRequest._retry && !shouldSkipRefresh) {
      const refreshToken = tokenStorage.getRefreshToken();
      if (!refreshToken) {
        tokenStorage.clearAll();
        window.dispatchEvent(new CustomEvent('reude:auth-logout'));
        return Promise.reject(normalizeApiError(error));
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((newToken) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return api(originalRequest);
          })
          .catch((queueErr) => Promise.reject(normalizeApiError(queueErr)));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshResponse = await axios.post(
          `${API_BASE_URL}/auth/refresh/`,
          { refresh: refreshToken },
          { headers: { 'Content-Type': 'application/json' } }
        );

        const newAccess = refreshResponse.data?.access;
        const newRefresh = refreshResponse.data?.refresh || refreshToken;

        if (!newAccess) {
          throw new Error('Refresh response did not include an access token.');
        }

        tokenStorage.setTokens({ access: newAccess, refresh: newRefresh });
        processQueue(null, newAccess);

        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        tokenStorage.clearAll();
        window.dispatchEvent(new CustomEvent('reude:auth-logout'));
        return Promise.reject(normalizeApiError(refreshError));
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);

export default api;
