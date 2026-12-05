import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { Face } from "../components/Face";
import { api } from "../services/api";
import { timeAgo } from "../services/format";
import { useAuth } from "../context/AuthContext";

export default function NotificationsPage() {
  const { refreshUnread } = useAuth();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [activity, clubs] = await Promise.all([api.inbox("activity"), api.inbox("clubs")]);
      const merged = [...activity, ...clubs].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      setItems(merged);
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = async (n) => {
    if (n.is_read) return;
    try {
      await api.markMessage(n.id, { is_read: true });
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      refreshUnread();
    } catch (e) {
      setError(e.message);
    }
  };

  const readAll = async () => {
    try {
      await api.readAll();
      setItems((list) => list.map((x) => ({ ...x, is_read: true })));
      refreshUnread();
    } catch (e) {
      setError(e.message);
    }
  };

  const shown = filter === "unread" ? items.filter((n) => !n.is_read) : items;
  const unreadCount = items.filter((n) => !n.is_read).length;

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <PageHeader title="Notifications" subtitle="Game updates, new members and club news" />
      <div className="mx-auto max-w-3xl px-4 pb-24">
        <div className="flex flex-wrap items-center justify-between gap-2 py-4">
          <div className="flex gap-2">
            {[
              ["all", "All"],
              ["unread", `Unread (${unreadCount})`],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`rounded-full px-5 py-2 text-sm font-bold ${
                  filter === key ? "bg-[#34D974] text-[#1F2437]" : "bg-white text-[#1F2437] hover:bg-[#E1F9EB]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={readAll}
            disabled={unreadCount === 0}
            className="text-sm font-semibold text-[#3B3BDB] hover:underline disabled:opacity-40"
          >
            Mark all as read
          </button>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}
        {loading && <p className="py-10 text-center text-[#5B6478]">Loading...</p>}
        {!loading && shown.length === 0 && (
          <p className="rounded-2xl border border-[#D7E4F7] bg-white p-8 text-center text-[#5B6478]">
            {filter === "unread" ? "You're all caught up." : "No notifications yet."}
          </p>
        )}

        <ul className="space-y-3">
          {shown.map((n) => (
            <li
              key={n.id}
              onClick={() => open(n)}
              className={`flex cursor-pointer gap-3 rounded-2xl border p-4 ${
                n.is_read ? "border-[#D7E4F7] bg-white" : "border-[#34D974] bg-[#F3FDF7]"
              }`}
            >
              <Face name={n.sender_name || "Rally"} src={n.sender_avatar} size={44} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-[#1F2437]">{n.subject}</p>
                  <span className="shrink-0 text-xs text-[#5B6478]">{timeAgo(n.created_at)}</span>
                </div>
                <p className="mt-0.5 text-sm text-[#5B6478]">{n.body}</p>
                {n.club_id && (
                  <Link
                    to={`/clubs/${n.club_id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-1 inline-block text-xs font-semibold text-[#3B3BDB] hover:underline"
                  >
                    Open {n.club_name || "club"}
                  </Link>
                )}
              </div>
              {!n.is_read && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-[#34D974]" />}
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}