import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getToken, saveSession, clearSession } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());
  const [unread, setUnread] = useState(0);

  // Restore the session on page load
  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then(setUser)
      .catch(() => clearSession())
      .finally(() => setLoading(false));
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!getToken()) {
      setUnread(0);
      return;
    }
    try {
      const data = await api.unreadCount();
      setUnread(data.unread);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    refreshUnread();
  }, [user, refreshUnread]);

  const login = async (email, password) => {
    const session = await api.login({ email, password });
    saveSession(session);
    setUser(session.user);
  };

  const register = async (form) => {
    const session = await api.register(form);
    saveSession(session);
    setUser(session.user);
  };

  // Call after editing the profile so the whole app shows the new name and photo
  const updateUser = (next) => {
    setUser(next);
    try {
      localStorage.setItem("rally_user", JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const logout = () => {
    clearSession();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, unread, refreshUnread, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);