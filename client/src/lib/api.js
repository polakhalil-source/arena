import axios from 'axios';
import { useAuthStore } from '../store/auth.js';

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing = null;

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status !== 401 || original._retry) {
      return Promise.reject(error);
    }
    const refresh = useAuthStore.getState().refreshToken;
    if (!refresh) {
      useAuthStore.getState().clear();
      return Promise.reject(error);
    }
    original._retry = true;
    try {
      refreshing =
        refreshing ||
        axios.post('/api/v1/auth/refresh', { refreshToken: refresh }).finally(() => {
          refreshing = null;
        });
      const { data } = await refreshing;
      useAuthStore.getState().setTokens(data.accessToken, data.refreshToken);
      original.headers.Authorization = `Bearer ${data.accessToken}`;
      return api(original);
    } catch (e) {
      useAuthStore.getState().clear();
      return Promise.reject(e);
    }
  }
);
