import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { User } from "@/types";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (full_name: string, email: string, password: string, role: "admin" | "viewer") => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  loading: true,
  login: async () => {},
  register: async () => {},
  logout: () => {},
  refreshUser: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem("hcops_user");
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("hcops_token"));
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    const stored = localStorage.getItem("hcops_token");
    if (!stored) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<User>("/api/auth/me");
      setUser(me);
      setToken(stored);
      localStorage.setItem("hcops_user", JSON.stringify(me));
    } catch {
      localStorage.removeItem("hcops_token");
      localStorage.removeItem("hcops_user");
      setUser(null);
      setToken(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem("hcops_token", res.access_token);
    localStorage.setItem("hcops_user", JSON.stringify(res.user));
    setToken(res.access_token);
    setUser(res.user);
  };

  const register = async (full_name: string, email: string, password: string, role: "admin" | "viewer") => {
    const res = await apiRequest<{ access_token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ full_name, email, password, role }),
    });
    localStorage.setItem("hcops_token", res.access_token);
    localStorage.setItem("hcops_user", JSON.stringify(res.user));
    setToken(res.access_token);
    setUser(res.user);
  };

  const logout = () => {
    localStorage.removeItem("hcops_token");
    localStorage.removeItem("hcops_user");
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
