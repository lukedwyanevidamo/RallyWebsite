import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

// Tracks your friend status with everyone: "none" | "sent" | "received" | "friends"
export function useFriends() {
  const { user } = useAuth();
  const [map, setMap] = useState({});

  const load = useCallback(async () => {
    if (!user) return setMap({});
    try {
      const [friends, requests] = await Promise.all([api.friends(), api.friendRequests()]);
      const next = {};
      (friends || []).forEach((p) => (next[p.id] = "friends"));
      (requests?.incoming || []).forEach((p) => (next[p.id] = "received"));
      (requests?.outgoing || []).forEach((p) => (next[p.id] = "sent"));
      setMap(next);
    } catch {
      setMap({});
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const statusOf = (id) => map[id] || "none";
  const setStatus = (id, status) => setMap((m) => ({ ...m, [id]: status }));

  return { statusOf, setStatus, reload: load };
}