import { create } from "zustand";

type Role = "ADMIN" | "TRAINER";

type User = {
  role: Role;
  accessId: string;
  email?: string;
  name?: string;
};

type RegisterPayload = {
  accessId?: string;
  email: string;
  password: string;
  name: string;
  gymName?: string;
  phone?: string;
};

type AuthState = {
  user: User | null;
  isLoading: boolean;
  isCheckingAuth: boolean;
  error: string | null;
  loginAdmin: (accessId: string, password: string) => Promise<void>;
  loginTrainer: (identifier: string, password: string) => Promise<void>;
  registerTrainer: (payload: RegisterPayload) => Promise<void>;
  checkAuth: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4010/api";

const request = async <T>(
  path: string,
  body?: Record<string, unknown>,
  method: "POST" | "GET" = "POST"
): Promise<T> => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    credentials: "include"
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || "Request failed");
  }

  return response.json();
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: false,
  isCheckingAuth: false,
  error: null,
  loginAdmin: async (accessId, password) => {
    set({ isLoading: true, error: null });
    try {
      const data = await request<{ user: User }>("/auth/admin/login", { accessId, password });
      set({ user: data.user, isLoading: false });
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
      throw error;
    }
  },
  loginTrainer: async (identifier, password) => {
    set({ isLoading: true, error: null });
    try {
      const data = await request<{ user: User }>("/auth/trainer/login", { identifier, password });
      set({ user: data.user, isLoading: false });
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
      throw error;
    }
  },
  registerTrainer: async (payload) => {
    set({ isLoading: true, error: null });
    try {
      const data = await request<{ user: User }>("/auth/trainer/register", payload);
      set({ user: data.user, isLoading: false });
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
      throw error;
    }
  },
  checkAuth: async () => {
    set({ isCheckingAuth: true, error: null });
    try {
      const data = await request<{ user: User }>("/auth/me", undefined, "GET");
      set({ user: data.user ?? null, isCheckingAuth: false });
    } catch {
      set({ user: null, isCheckingAuth: false });
    }
  },
  logout: async () => {
    await request("/auth/logout", {});
    set({ user: null });
  },
  clearError: () => set({ error: null })
}));
