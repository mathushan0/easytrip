// ─────────────────────────────────────────────────────────────────────────────
// WEB API CLIENT — Next.js axios client with JWT injection & retry logic
//
// When NEXT_PUBLIC_API_URL is not set the web app has no server to talk to, so
// every call is answered by the browser-local data layer (localBackend.ts).
// Set NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1 to use the real API.
// ─────────────────────────────────────────────────────────────────────────────

import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import type {
  CreateTripPayload,
  Expense,
  ExpenseCategory,
  ItineraryDay,
  Task,
  Trip,
  User,
} from '@/types';
import * as local from './localBackend';

// ─── Local vs remote mode ────────────────────────────────────────────────────
export const LOCAL_MODE = !process.env.NEXT_PUBLIC_API_URL;

// ─── Token storage (localStorage for web) ─────────────────────────────────────
// The same keys the user store reads, so a sign-in survives a refresh.
const TOKEN_KEY = 'easytrip:auth_token';
const REFRESH_TOKEN_KEY = 'easytrip:refresh_token';

const getToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
};

const setToken = (token: string): void => {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
};

const clearToken = (): void => {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
};

// ─── Base URL ─────────────────────────────────────────────────────────────────
const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

// ─── Types ────────────────────────────────────────────────────────────────────
export interface ApiError {
  message: string;
  statusCode: number;
  error?: string;
}

/** Axios-shaped response so pages work the same in local and remote mode. */
const ok = <T>(data: T) => Promise.resolve({ data });

// ─── Create Axios Instance ────────────────────────────────────────────────────
const createAxiosInstance = (): AxiosInstance => {
  const instance = axios.create({
    baseURL: BASE_URL,
    timeout: 15000,
    headers: {
      'Content-Type': 'application/json',
    },
  });

  // Request interceptor: inject JWT token
  instance.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
      const token = getToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  // Response interceptor: retry on 5xx, handle 401
  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const config = error.config as InternalAxiosRequestConfig & { retryCount?: number };

      // Retry on 5xx (except 501)
      if (error.response?.status && error.response.status >= 500 && error.response.status !== 501) {
        const retryCount = (config?.retryCount || 0) + 1;
        if (retryCount <= 3) {
          config.retryCount = retryCount;
          const delay = Math.pow(2, retryCount) * 1000; // Exponential backoff
          await new Promise((resolve) => setTimeout(resolve, delay));
          return instance(config);
        }
      }

      // Handle 401: clear token and redirect to login
      if (error.response?.status === 401) {
        clearToken();
        if (typeof window !== 'undefined') {
          window.location.href = '/auth/signin';
        }
      }

      return Promise.reject(error);
    }
  );

  return instance;
};

export const apiClient = createAxiosInstance();

// ─── API Methods ──────────────────────────────────────────────────────────────

// Auth
export const authAPI = {
  signInWithEmail: (payload: { email: string; otp?: string }) => {
    if (LOCAL_MODE) {
      // Local mode: the email alone is the sign-in.
      const { token, user } = local.localSignIn(payload.email);
      return ok({ token, user });
    }
    return apiClient.post('/auth/signin', payload);
  },
  signInWithGoogle: (payload: { idToken: string }) =>
    apiClient.post('/auth/google', payload),
  signInWithApple: (payload: { idToken: string; user?: { name?: { firstName?: string; lastName?: string }; email?: string } }) =>
    apiClient.post('/auth/apple', payload),
  getProfile: () => {
    if (LOCAL_MODE) {
      const user = local.localGetUser();
      if (!user) return Promise.reject(new Error('Not signed in'));
      return ok(user);
    }
    return apiClient.get<User>('/auth/profile');
  },
  updateProfile: (payload: Partial<User>) => {
    if (LOCAL_MODE) {
      const user = local.localGetUser();
      if (!user) return Promise.reject(new Error('Not signed in'));
      return ok(local.localUpdateUser(user.id, payload));
    }
    return apiClient.patch<User>('/auth/profile', payload);
  },
  logout: () => {
    clearToken();
    if (LOCAL_MODE) local.localSignOut();
    return Promise.resolve();
  },
};

// Trips
export const tripsAPI = {
  list: (params?: { skip?: number; limit?: number; status?: string }) => {
    if (LOCAL_MODE) return ok(local.localListTrips());
    return apiClient.get<{ data: Trip[]; total: number }>('/trips', { params });
  },
  get: (tripId: string) => {
    if (LOCAL_MODE) return ok(local.localGetTrip(tripId));
    return apiClient.get<Trip>(`/trips/${tripId}`);
  },
  create: (payload: CreateTripPayload) => {
    if (LOCAL_MODE) return ok(local.localCreateTrip(payload));
    return apiClient.post<Trip>('/trips', payload);
  },
  update: (tripId: string, payload: Partial<Trip>) => {
    if (LOCAL_MODE) return ok(local.localUpdateTrip(tripId, payload));
    return apiClient.patch<Trip>(`/trips/${tripId}`, payload);
  },
  delete: (tripId: string) => {
    if (LOCAL_MODE) {
      local.localDeleteTrip(tripId);
      return Promise.resolve({ data: null });
    }
    return apiClient.delete(`/trips/${tripId}`);
  },
};

// Itinerary
export const itineraryAPI = {
  getDays: (tripId: string) => {
    if (LOCAL_MODE) return ok(local.localGetDays(tripId));
    return apiClient.get<ItineraryDay[]>(`/trips/${tripId}/itinerary`);
  },
  getDay: (dayId: string) => apiClient.get<ItineraryDay>(`/itinerary-days/${dayId}`),
  addDay: (tripId: string) => {
    if (LOCAL_MODE) return ok(local.localAddDay(tripId));
    return apiClient.post(`/trips/${tripId}/itinerary`, {});
  },
  deleteDay: (dayId: string) => {
    if (LOCAL_MODE) {
      local.localDeleteDay(dayId);
      return Promise.resolve({ data: null });
    }
    return apiClient.delete(`/itinerary-days/${dayId}`);
  },
  generateItinerary: (tripId: string) => {
    if (LOCAL_MODE) {
      local.localGenerateItinerary(tripId);
      return ok({ jobId: 'local', done: true });
    }
    return apiClient.post<{ jobId: string }>(`/trips/${tripId}/generate-itinerary`, {});
  },
};

// Tasks
export const tasksAPI = {
  list: (params?: { dayId?: string; skip?: number; limit?: number }) =>
    apiClient.get<{ data: Task[]; total: number }>('/tasks', { params }),
  get: (taskId: string) => apiClient.get<Task>(`/tasks/${taskId}`),
  create: (payload: {
    dayId: string;
    title: string;
    description?: string;
    category?: Task['category'];
    startTime?: string;
    endTime?: string;
    estimatedCost?: number;
  }) => {
    if (LOCAL_MODE) return ok(local.localCreateTask(payload));
    return apiClient.post<Task>('/tasks', payload);
  },
  update: (taskId: string, payload: Partial<Task>) => {
    if (LOCAL_MODE) return ok(local.localUpdateTask(taskId, payload));
    return apiClient.patch<Task>(`/tasks/${taskId}`, payload);
  },
  delete: (taskId: string) => {
    if (LOCAL_MODE) {
      local.localDeleteTask(taskId);
      return Promise.resolve({ data: null });
    }
    return apiClient.delete(`/tasks/${taskId}`);
  },
  reorder: (dayId: string, taskIds: string[]) => {
    if (LOCAL_MODE) {
      local.localReorderTasks(dayId, taskIds);
      return Promise.resolve({ data: null });
    }
    return apiClient.post(`/itinerary-days/${dayId}/reorder-tasks`, { taskIds });
  },
};

// Budget & expenses
export const budgetAPI = {
  listExpenses: (tripId: string) => {
    if (LOCAL_MODE) return ok(local.localListExpenses(tripId));
    return apiClient.get<Expense[]>(`/trips/${tripId}/expenses`);
  },
  addExpense: (payload: {
    tripId: string;
    amount: number;
    category: ExpenseCategory;
    description?: string;
    loggedAt?: string;
  }) => {
    if (LOCAL_MODE) return ok(local.localCreateExpense(payload));
    return apiClient.post<Expense>('/expenses', payload);
  },
  deleteExpense: (expenseId: string) => {
    if (LOCAL_MODE) {
      local.localDeleteExpense(expenseId);
      return Promise.resolve({ data: null });
    }
    return apiClient.delete(`/expenses/${expenseId}`);
  },
};

// Venues
export const venuesAPI = {
  get: (venueId: string) => apiClient.get(`/venues/${venueId}`),
  search: (params?: { query?: string; location?: string }) =>
    apiClient.get('/venues/search', { params }),
};

// Favorites
export const favoritesAPI = {
  list: () => apiClient.get('/favorites'),
  add: (venueId: string) => apiClient.post('/favorites', { venueId }),
  remove: (venueId: string) => apiClient.delete(`/favorites/${venueId}`),
};

// Social
export const socialAPI = {
  feed: (params?: { skip?: number; limit?: number }) =>
    apiClient.get('/social/feed', { params }),
  post: (payload: any) => apiClient.post('/social/posts', payload),
  searchPosts: (query: string) =>
    apiClient.get('/social/search', { params: { q: query } }),
};

export { getToken, setToken, clearToken };
