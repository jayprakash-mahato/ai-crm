import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { authApi } from "../lib/services";
import { TOKEN_KEY } from "../lib/api";
import { toast } from "sonner";

const AuthContext = createContext(null);

/**
 * Global auth provider. Persists the access JWT and restores sessions through
 * /auth/me; the API client rotates the HttpOnly refresh cookie when needed.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true until session is resolved

  // The API client also attempts refresh-cookie recovery when /me returns 401.
  useEffect(() => {
    authApi
      .me()
      .then((res) => setUser(res.user))
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false));
  }, []);

  const persist = (res) => {
    localStorage.setItem(TOKEN_KEY, res.token);
    setUser(res.user);
    return res.user;
  };

  const login = useCallback(async (credentials) => {
    const res = await authApi.login(credentials);
    return persist(res);
  }, []);

  const register = useCallback(async (data) => {
    const res = await authApi.register(data);
    return persist(res);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      toast.error(
        `Signed out locally, but the server session could not be revoked: ${error.message}`,
      );
    } finally {
      localStorage.removeItem(TOKEN_KEY);
      setUser(null);
    }
  }, []);

  const updateUser = useCallback((patch) => {
    setUser((prev) => ({ ...prev, ...patch }));
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
