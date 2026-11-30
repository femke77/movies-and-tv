import axios from 'axios';
import { reportClientError } from './clientErrorLogger';

const TMDBBearerToken = import.meta.env.VITE_TMDB_BEARER_TOKEN;

export const apiClient = axios.create({
  baseURL: '/',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const apiOfflineTV = axios.create({
  baseURL: 'https://api.offlinetv.net/api/',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const TMDBClient = axios.create({
  baseURL: 'https://api.themoviedb.org/3',
  headers: {
    Authorization: `Bearer ${TMDBBearerToken}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

const logApiFailures = (client: typeof apiClient) => {
  client.interceptors.response.use(
    (response) => response,
    (error: unknown) => {
      if (axios.isAxiosError(error)) {
        const config = error.config;
        let endpoint = config?.url ?? 'unknown';
        try {
          endpoint = new URL(
            endpoint,
            config?.baseURL ?? window.location.origin,
          ).pathname;
        } catch {
          endpoint = endpoint.split('?')[0];
        }

        reportClientError('api', error, {
          method: config?.method?.toUpperCase() ?? 'UNKNOWN',
          endpoint,
          status: error.response?.status ?? null,
          code: error.code ?? null,
        });
      } else {
        reportClientError('api', error);
      }

      return Promise.reject(error);
    },
  );
};

logApiFailures(apiClient);
logApiFailures(apiOfflineTV);
logApiFailures(TMDBClient);
