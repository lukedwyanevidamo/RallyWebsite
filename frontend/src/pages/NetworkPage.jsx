import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Face } from "../components/Face";
import FriendButton from "../components/FriendButton";
import { api } from "../services/api";

const tabs = [
  { key: "friends", label: "Friends" },
  { key: "requests", label: "Requests" },
  { key: "sent", label: "Sent" },
  { key: "find", label: "Find people" },
];

function details(p) {
  return [
    p.shared_clubs ? `${p.shared_clubs} shared ${p.shared_clubs === 1 ? "club" : "clubs"}` : null,
    p.games_together ? `${p.games_together} ${p.games_together === 1 ? "game" : "games"} together` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Row({ person, children }) {
  const navigate = useNavigate();
  const sub = details(person);
  return (
    <div
      onClick={() => navigate(`/users/${person.id}`)}
      className="flex cursor-pointer items-center gap-4 border-b border-[#E3ECF8] px-5 py-4 last:border-b-0 hover:bg-[#F0F6FE]"
    >
      <Face name={person.name} src={person.avatar_url} size={48} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold text-[#1F2437]">{person.name}</p>
        {sub && <p className="truncate text-xs text-[#5B6478]">{sub}</p>}
      </div>
      <div onClick={(e) => e.stopPropagation()} className="flex shrink-0 items-center gap-2">
        {children}
      </div>
    </div>
  );
}

export default function NetworkPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("friends");
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState({ incoming: [], outgoing: [] });
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [f, r] = await Promise.all([api.friends(), api.friendRequests()]);
      setFriends(f || []);
      setRequests({ incoming: r?.incoming || [], outgoing: r?.outgoing || [] });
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

  // Search as you type
  useEffect(() => {
    if (tab !== "find") return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        setResults(await api.searchPeople(q));
        setError("");
      } catch (e) {
        setError(e.message);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query, tab]);

  const resultStatus = (p) => (p.is_friend ? "friends" : p.sent ? "sent" : p.received ? "received" : "none");

  const changeResult = (p, status) => {
    setResults((list) =>
      list.map((x) =>
        x.id === p.id ? { ...x, is_friend: status === "friends", sent: status === "sent", received: status === "received" } : x
      )
    );
    load();
  };

  const incoming = requests.incoming;
  const outgoing = requests.outgoing;
  const counts = { friends: friends.length, requests: incoming.length, sent: outgoing.length };

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <section className="bg-[#34D974] pt-8">
        <div className="mx-auto max-w-3xl px-4">
          <h1 className="text-center text-2xl font-black uppercase text-[#1F2437]">My Network</h1>
          <p className="mt-1 text-center text-sm text-[#1F2437]/70">
            Only people who accepted your request are your friends
          </p>
          <nav className="mt-5 flex gap-1 overflow-x-auto" aria-label="Network tabs">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold ${
                  tab === t.key
                    ? "border-b-4 border-[#3B3BDB] font-bold text-[#1F2437]"
                    : "border-b-4 border-transparent text-[#1F2437]/60 hover:text-[#1F2437]"
                }`}
              >
                {t.label}
                {t.key === "requests" && counts.requests > 0 && (
                  <span className="rounded-full bg-[#3B3BDB] px-2 py-0.5 text-xs font-bold text-white">
                    {counts.requests}
                  </span>
                )}
                {(t.key === "friends" || t.key === "sent") && counts[t.key] > 0 && (
                  <span className="text-xs font-bold text-[#1F2437]/60">{counts[t.key]}</span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 pb-16 pt-4">
        {error && (
          <p role="alert" className="mb-4 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}

        {tab === "find" && (
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people by name..."
            autoFocus
            className="mb-4 w-full rounded-xl border border-[#D7E4F7] bg-white px-4 py-3 text-sm outline-none focus:border-[#34D974]"
          />
        )}

        <div className="overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white">
          {loading && tab !== "find" && <p className="p-10 text-center text-[#5B6478]">Loading...</p>}

          {/* Friends */}
          {!loading && tab === "friends" && (
            <>
              {friends.length === 0 && (
                <div className="p-10 text-center">
                  <p className="text-[#5B6478]">No friends yet. Your network stays empty until you add people.</p>
                  <button
                    onClick={() => setTab("find")}
                    className="mt-4 rounded-xl bg-[#3B3BDB] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#2E2EB8]"
                  >
                    Find people
                  </button>
                </div>
              )}
              {friends.map((p) => (
                <Row key={p.id} person={p}>
                  <button
                    onClick={() => navigate(`/messages/${p.id}`)}
                    className="rounded-full bg-[#3B3BDB] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#2E2EB8]"
                  >
                    Message
                  </button>
                  <FriendButton compact allowUnfriend personId={p.id} status="friends" onChange={() => load()} />
                </Row>
              ))}
            </>
          )}

          {/* Requests I received */}
          {!loading && tab === "requests" && (
            <>
              {incoming.length === 0 && <p className="p-10 text-center text-[#5B6478]">No pending requests.</p>}
              {incoming.map((p) => (
                <Row key={p.id} person={p}>
                  <FriendButton personId={p.id} status="received" onChange={() => load()} />
                </Row>
              ))}
            </>
          )}

          {/* Requests I sent */}
          {!loading && tab === "sent" && (
            <>
              {outgoing.length === 0 && <p className="p-10 text-center text-[#5B6478]">You haven't sent any requests.</p>}
              {outgoing.map((p) => (
                <Row key={p.id} person={p}>
                  <FriendButton compact personId={p.id} status="sent" onChange={() => load()} />
                </Row>
              ))}
            </>
          )}

          {/* Search */}
          {tab === "find" && (
            <>
              {query.trim().length < 2 && (
                <p className="p-10 text-center text-[#5B6478]">Type at least 2 letters to search.</p>
              )}
              {query.trim().length >= 2 && searching && results.length === 0 && (
                <p className="p-10 text-center text-[#5B6478]">Searching...</p>
              )}
              {query.trim().length >= 2 && !searching && results.length === 0 && (
                <p className="p-10 text-center text-[#5B6478]">No one found.</p>
              )}
              {results.map((p) => (
                <Row key={p.id} person={p}>
                  <FriendButton compact personId={p.id} status={resultStatus(p)} onChange={(s) => changeResult(p, s)} />
                </Row>
              ))}
            </>
          )}
        </div>
      </div>
    </main>
  );
}