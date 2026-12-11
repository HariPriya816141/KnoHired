import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { AuthContext } from "./AuthContextValue";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.get("/auth/me")
      .then(({ data }) => { if (active) setUser(data.user); })
      .catch(() => { if (active) setUser(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    async login(credentials) {
      const { data } = await api.post("/auth/login", credentials);
      setUser(data.user);
      return data.user;
    },
    async signup(details) {
      const { data } = await api.post("/auth/signup", details);
      return data;
    },
    async refreshUser() {
      const { data } = await api.get("/auth/me");
      setUser(data.user);
      return data.user;
    },
    clearUser() {
      setUser(null);
    },
    async logout() {
      try { await api.post("/auth/logout"); } finally { setUser(null); }
    },
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
