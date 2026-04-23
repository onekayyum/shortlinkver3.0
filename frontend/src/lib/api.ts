import axios from 'axios';
import { normalizeApiBaseUrl } from '@/lib/url';

export const API_BASE_URL = normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_URL);

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (config.url?.startsWith('/auth')) {
    console.log('[auth][frontend] Request', { method: config.method, url: config.url });
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.config?.url?.startsWith('/auth')) {
      console.error('[auth][frontend] Request failed', {
        method: error.config.method,
        url: error.config.url,
        status: error.response?.status,
        error: error.response?.data?.error || error.message,
      });
    }
    return Promise.reject(error);
  }
);

export default api;
