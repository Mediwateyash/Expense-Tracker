import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

// Track active requests (excluding silent background health pre-warm) for global cold-start loader
let activeRequests = 0;
const listeners = new Set();

function notifyLoading() {
  for (const fn of listeners) {
    fn(activeRequests);
  }
}

export function subscribeApiLoading(fn) {
  listeners.add(fn);
  fn(activeRequests);
  return () => listeners.delete(fn);
}

function trackStart(config) {
  if (!config?.skipGlobalLoader) {
    activeRequests += 1;
    notifyLoading();
  }
}

function trackEnd(config) {
  if (!config?.skipGlobalLoader && activeRequests > 0) {
    activeRequests -= 1;
    notifyLoading();
  }
}

api.interceptors.request.use(
  (config) => {
    trackStart(config);
    const token = localStorage.getItem('porter_tracker_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    trackEnd(error?.config);
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    trackEnd(response?.config);
    return response;
  },
  (error) => {
    trackEnd(error?.config);
    if (error.response?.status === 401) {
      const isLoginRequest = error.config?.url?.includes('/auth/login');
      if (!isLoginRequest) {
        localStorage.removeItem('porter_tracker_token');
        window.dispatchEvent(new Event('auth:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  return err?.response?.data?.message || err?.message || fallback;
}
