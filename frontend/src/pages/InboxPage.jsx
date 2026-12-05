import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Avatar } from "../components/Placeholders";
import { Face } from "../components/Face";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { timeAgo } from "../services/format";
import Icon from "../components/Icon";

const tabs = [
  { label: "Unread messages", key: "unread" },
  { label: "Direct messages", key: "direct" },
  { label: "Activity", key: "activity" },
  { label: "Clubs", key: "clubs" },
  { label: "Support", key: "support" },
  { label: "Archived", key: "archived" },
];

// Turns an API message into what the row needs
function toItem(m) {
  const name =
    m.category === "direct"
      ? m.sender_name || "Rally member"
      : m.category === "support"
      ? m.sender_name || "Rally Support"
      : m.category === "club"
      ? m.club_name || m.subject
      : m.subject || m.sender_name;
  return {
    id: m.id,
    category: m.category,
    kind: m.category === "club" ? "club" : "person",
    name,
    subject: m.subject,
    avatar: m.sender_avatar || "",
    senderId: m.sender_id,
    clubId: m.club_id,
    gameId: m.game_id,
    preview: m.body,
    time: timeAgo(m.created_at),
    unread: m.is_read === false,
    archived: m.is_archived,
  };
}

// Where a message leads, and what the button says
function destinationOf(item) {
  if (item.category === "direct" && item.senderId) {
    return { to: `/messages/${item.senderId}`, label: "Open chat" };
  }
  if (item.gameId) {
    if (item.subject === "How was your game?") {
      return { to: `/games/${item.gameId}?tab=session`, label: "Rate this game" };
    }
    if (item.subject === "Session ended") {
      return { to: `/games/${item.gameId}?tab=session`, label: "View results" };
    }
    return { to: `/games/${item.gameId}`, label: "View game" };
  }
  if (item.subject === "Friend request accepted" && item.senderId) {
    return { to: `/users/${item.senderId}`, label: "View profile" };
  }
  if (item.subject === "Friend request") {
    return { to: "/my-network", label: "Open My Network" };
  }
  if (item.clubId) return { to: `/clubs/${item.clubId}`, label: "Open club" };
  return null;
}

export default function InboxPage() {
  const { user, unread, refreshUnread } = useAuth();
  const navigate = useNavigate();
  const [active, setActive] = useState(tabs[0]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [clubImages, setClubImages] = useState({});
  const [expanded, setExpanded] = useState(null);

  // Club logos, so club messages show the real picture
  useEffect(() => {
    api
      .clubs()
      .then((list) => setClubImages(Object.fromEntries(list.map((c) => [c.id, c.image_url || ""]))))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const data = await api.inbox(active.key);
      setItems(data.map(toItem));
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [user, active]);

  useEffect(() => {
    load();
  }, [load]);

  const switchTab = (tab) => {
    if (tab.key === active.key) return;
    setLoading(true);
    setItems([]);
    setExpanded(null);
    setActive(tab);
  };

  // Marks the message read, then opens it (direct messages go straight to Messenger)
  const open = async (item) => {
    if (item.unread) {
      try {
        await api.markMessage(item.id, { is_read: true });
        setItems((list) => list.map((i) => (i.id === item.id ? { ...i, unread: false } : i)));
        refreshUnread();
      } catch (e) {
        setError(e.message);
        return;
      }
    }

    if (item.category === "direct" && item.senderId) {
      navigate(`/messages/${item.senderId}`);
      return;
    }
    setExpanded((cur) => (cur === item.id ? null : item.id));
  };

  const archive = async (item) => {
    try {
      await api.markMessage(item.id, { is_archived: !item.archived });
      setItems((list) => list.filter((i) => i.id !== item.id));
      refreshUnread();
    } catch (e) {
      setError(e.message);
    }
  };

  const markAllRead = async () => {
    try {
      await api.readAll();
      await load();
      refreshUnread();
    } catch (e) {
      setError(e.message);
    }
  };

  if (!user) {
    return (
      <main className="grid min-h-[60vh] place-items-center bg-[#F0F6FE] p-8">
        <div className="text-center">
          <h1 className="text-2xl font-black uppercase text-[#1F2437]">Inbox</h1>
          <p className="mt-2 text-[#5B6478]">Log in to see your messages.</p>
          <div className="mt-4 flex justify-center gap-3">
            <Link to="/login" state={{ from: "/inbox" }} className="rounded-xl bg-[#3B3BDB] px-6 py-2.5 font-bold text-white hover:bg-[#2E2EB8]">
              Log in
            </Link>
            <Link to="/signup" className="rounded-xl bg-[#34D974] px-6 py-2.5 font-bold text-[#1F2437] hover:bg-[#2BC166]">
              Sign up
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <section className="bg-[#34D974] pt-8">
        <div className="mx-auto max-w-3xl px-4">
          <h1 className="text-center text-2xl font-black uppercase text-[#1F2437]">Inbox</h1>
          <p className="mt-1 text-center text-sm text-[#1F2437]/70">{unread} unread</p>
          <nav className="mt-5 flex gap-1 overflow-x-auto" aria-label="Inbox tabs">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => switchTab(tab)}
                className={`whitespace-nowrap px-4 py-3 text-sm font-semibold ${
                  active.key === tab.key
                    ? "border-b-4 border-[#3B3BDB] font-bold text-[#1F2437]"
                    : "border-b-4 border-transparent text-[#1F2437]/60 hover:text-[#1F2437]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 pb-16">
        <div className="flex items-center justify-between py-4">
          <p className="text-sm font-semibold text-[#5B6478]">
            {items.length} {items.length === 1 ? "conversation" : "conversations"}
          </p>
          <div className="flex items-center gap-4">
            <Link to="/messages" className="text-sm font-semibold text-[#3B3BDB]">
              Open Messenger
            </Link>
            <button onClick={markAllRead} className="text-sm font-semibold text-[#3B3BDB]">
              Mark all as read
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}

        <div className="overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white">
          {loading && <p className="p-10 text-center text-[#5B6478]">Loading...</p>}
          {!loading && items.length === 0 && (
            <p className="p-10 text-center text-[#5B6478]">You're all caught up.</p>
          )}
          {items.map((item) => {
            const dest = destinationOf(item);
            const isOpen = expanded === item.id;
            return (
              <div key={item.id} className="border-b border-[#E3ECF8] last:border-b-0">
                <div className="flex items-center hover:bg-[#F0F6FE]">
                  <button
                    onClick={() => open(item)}
                    className="flex min-w-0 flex-1 items-center gap-4 px-5 py-4 text-left"
                  >
                    <span className={item.unread ? "" : "opacity-60"}>
                      {item.kind === "club" || (!item.senderId && item.clubId) ? (
                        <Avatar kind="club" name={item.name} src={clubImages[item.clubId] || ""} size={48} />
                      ) : item.senderId ? (
                        <Face name={item.name} src={item.avatar} size={48} />
                      ) : (
                        <span className="grid h-12 w-12 place-items-center rounded-full bg-[#E1F9EB] text-[#0A8A66]">
                          <Icon name="inbox" size={22} />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={`truncate text-[#1F2437] ${item.unread ? "font-black" : "font-semibold"}`}>
                          {item.name}
                        </span>
                        <span className="shrink-0 text-xs text-[#5B6478]">{item.time}</span>
                      </span>
                      <span
                        className={`mt-0.5 block text-sm ${
                          isOpen ? "whitespace-pre-wrap break-words" : "truncate"
                        } ${item.unread ? "text-[#1F2437]" : "text-[#5B6478]"}`}
                      >
                        {item.preview}
                      </span>
                    </span>
                    {item.unread && <span className="h-3 w-3 shrink-0 rounded-full bg-[#3B3BDB]" />}
                  </button>
                  <button
                    onClick={() => archive(item)}
                    className="mr-4 shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#5B6478] hover:bg-[#E1F9EB] hover:text-[#0A8A66]"
                  >
                    {item.archived ? "Unarchive" : "Archive"}
                  </button>
                </div>

                {isOpen && dest && (
                  <div className="pb-4 pl-[84px] pr-5">
                    <button
                      onClick={() => navigate(dest.to)}
                      className="rounded-xl bg-[#3B3BDB] px-5 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8]"
                    >
                      {dest.label}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <button
        onClick={() => navigate("/messages")}
        aria-label="New message"
        className="fixed bottom-6 right-6 grid h-14 w-14 place-items-center rounded-full bg-[#3B3BDB] text-3xl text-white shadow-lg hover:bg-[#2E2EB8]"
      >
        +
      </button>
    </main>
  );
}