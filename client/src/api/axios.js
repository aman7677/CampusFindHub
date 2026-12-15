// src/api/axios.js
// Configured Axios instance for all API calls to the backend

import axios from 'axios';

// Create Axios instance with base URL pointing to the Express server
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Let the browser set the multipart boundary for image uploads.
api.interceptors.request.use((config) => {
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    delete config.headers['Content-Type'];
    delete config.headers['content-type'];
  }
  return config;
});

// ─── Response Interceptor ─────────────────────────────────────────────────────
// Handle 401 Unauthorized globally (expired/invalid token)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      console.warn('⚠️ Unauthorized — session is unavailable or expired');
    }
    return Promise.reject(error);
  }
);

export default api;
