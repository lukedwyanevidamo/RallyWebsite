import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

// Loads one conversation and refreshes it every few seconds while active
export function useThread(userId, active = true) {
  const { refreshUnread } = useAuth();
  const [data, setData] = useState({ user: null, messages: [] });
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api.thread(userId));
      setError("");
      refreshUnread();
    } catch (e) {
      setError(e.message);
    }
  }, [userId, refreshUnread]);

  useEffect(() => {
    if (!active) return;
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [active, load]);

  const send = async (body) => {
    await api.sendMessage({ recipient_id: userId, body });
    await load();
  };

  return { user: data.user, messages: data.messages, error, send, reload: load };
}