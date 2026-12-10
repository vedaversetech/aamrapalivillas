"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getBackend } from "@/lib/backend-index";
import type { Backend } from "@/lib/backend";
import type { User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  backend: Backend | null;
  loading: boolean;
  signIn: (identifier: string, password: string) => Promise<User>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  backend: null,
  loading: true,
  signIn: async () => {
    throw new Error("Auth not ready");
  },
  signOut: async () => {},
  refreshUser: async () => {},
  setUser: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [backend, setBackend] = useState<Backend | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getBackend()
      .then(async (instance) => {
        setBackend(instance);
        const restored = await instance.restore();
        if (cancelled) return;
        setUserState(restored);
        setLoading(false);
      })
      .catch((error) => {
        console.error("Auth init failed", error);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      if (!backend) throw new Error("Sign-in is still starting. Try again in a moment.");
      const signedIn = await backend.signIn(identifier, password);
      setUserState(signedIn);
      return signedIn;
    },
    [backend],
  );

  const signOut = useCallback(async () => {
    if (backend) await backend.signOut();
    setUserState(null);
  }, [backend]);

  const refreshUser = useCallback(async () => {
    if (!backend || !user) return;
    const fresh = await backend.getUser(user.id);
    if (fresh) setUserState(fresh);
  }, [backend, user]);

  const value = useMemo(
    () => ({ user, backend, loading, signIn, signOut, refreshUser, setUser: setUserState }),
    [user, backend, loading, signIn, signOut, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
