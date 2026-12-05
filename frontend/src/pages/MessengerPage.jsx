import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Face } from "../components/Face";
import { MessageInput, MessageList } from "../components/ChatParts";
import { useThread } from "../hooks/useThread";
import { api } from "../services/api";
import { timeAgo } from "../services/format";
import { useAuth } from "../context/AuthContext";

function Thread({ id, onSent }) {
  const { user: me } = useAuth();
  const navigate = useNavigate();
  const { user: person, messages, error, send } = useThread(id, true);

  const sendAndRefresh = async (body) => {
    await send(body);
    onSent();
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-[#E3ECF8] px-4 py-3">
        <button onClick={() => navigate("/messages")} className="text-xl font-bold text-[#3B3BDB] md:hidden" aria-label="Back">
          ←
        </button>
        {person && <Face name={person.name} src={person.avatar_url} size={40} />}
        <Link to={`/users/${id}`} className="min-w-0 flex-1 truncate font-black text-[#1F2437] hover:underline">
          {person?.name || "Loading..."}
        </Link>
      </div>
      {error && <p className="px-4 pt-3 text-sm font-semibold text-[#8A2F10]">{error}</p>}
      <MessageList messages={messages} meId={me?.id} person={person} size={32} className="flex-1 px-4 py-4" />
      <MessageInput onSend={sendAndRefresh} autoFocus />
    </>
  );
}

export default function MessengerPage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const activeId = userId ? Number(userId) : null;

  const [convos, setConvos] = useState([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [error, setError] = useState("");

  const loadConvos = useCallback(async () => {
    try {
      setConvos(await api.conversations());
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    loadConvos();
    const t = setInterval(loadConvos, 6000);
    return () => clearInterval(t);
  }, [loadConvos]);

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(() => {
      api.searchUsers(q.trim()).then(setResults).catch(() => setResults([]));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const startWith = (id) => {
    setQ("");
    setResults([]);
    navigate(`/messages/${id}`);
  };

  return (
    <main className="mx-auto flex h-[calc(100vh-65px)] max-w-5xl bg-white shadow-sm">
      {/* Conversation list */}
      <aside className={`${activeId ? "hidden md:flex" : "flex"} w-full flex-col border-r border-[#E3ECF8] md:w-80`}>
        <div className="border-b border-[#E3ECF8] p-4">
          <h1 className="text-xl font-black text-[#1F2437]">Messages</h1>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search people to message"
            aria-label="Search people"
            className="mt-3 w-full rounded-full bg-[#F0F6FE] px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3B3BDB]"
          />
        </div>

        <div className="flex-1 overflow-y-auto">
          {error && <p className="p-4 text-sm font-semibold text-[#8A2F10]">{error}</p>}

          {q.trim().length >= 2 ? (
            results.length === 0 ? (
              <p className="p-4 text-sm text-[#5B6478]">Nobody found with that name.</p>
            ) : (
              results.map((r) => (
                <button
                  key={r.id}
                  onClick={() => startWith(r.id)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#F0F6FE]"
                >
                  <Face name={r.name} src={r.avatar_url} size={44} />
                  <span className="truncate font-bold text-[#1F2437]">{r.name}</span>
                </button>
              ))
            )
          ) : convos.length === 0 ? (
            <p className="p-6 text-center text-sm text-[#5B6478]">
              No conversations yet. Search for someone above, or press Message on a profile.
            </p>
          ) : (
            convos.map((c) => (
              <button
                key={c.id}
                onClick={() => navigate(`/messages/${c.id}`)}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#F0F6FE] ${
                  activeId === c.id ? "bg-[#E1F9EB]" : ""
                }`}
              >
                <Face name={c.name} src={c.avatar_url} size={48} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className={`truncate text-[#1F2437] ${c.unread ? "font-black" : "font-bold"}`}>{c.name}</p>
                    <span className="shrink-0 text-[11px] text-[#8A94AB]">{timeAgo(c.last_at)}</span>
                  </div>
                  <p className={`truncate text-sm ${c.unread ? "font-bold text-[#1F2437]" : "text-[#5B6478]"}`}>
                    {c.mine ? "You: " : ""}
                    {c.last_body}
                  </p>
                </div>
                {c.unread > 0 && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#3B3BDB]" />}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Thread */}
      <section className={`${activeId ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
        {activeId ? (
          <Thread key={activeId} id={activeId} onSent={loadConvos} />
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-center text-[#5B6478]">
            Pick a conversation, or search for someone to start a new one.
          </div>
        )}
      </section>
    </main>
  );
}