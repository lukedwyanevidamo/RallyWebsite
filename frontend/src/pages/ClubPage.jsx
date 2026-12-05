import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Avatar } from "../components/Placeholders";
import { Face, FaceStack } from "../components/Face";
import GameForm from "../components/GameForm";
import ImagePicker from "../components/ImagePicker";
import { api } from "../services/api";
import { timeAgo } from "../services/format";
import { useAuth } from "../context/AuthContext";

const ICONS = {
  details: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8h.01M11 12h1v5h1" />
    </>
  ),
  members: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M17 14a4 4 0 0 1 4 4v2" />
    </>
  ),
  activities: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4" />
    </>
  ),
};

function Icon({ name }) {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}

const day = (v) => new Date(v).toLocaleDateString("en-US", { weekday: "short" });
const time = (v) => new Date(v).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

function GameStripCard({ g }) {
  return (
    <Link
      to={`/games/${g.id}`}
      className="flex min-w-[290px] max-w-[330px] flex-1 items-stretch rounded-xl border border-[#D7E4F7] bg-white hover:border-[#34D974]"
    >
      <div className="flex w-24 shrink-0 flex-col items-center justify-center border-r border-[#E3ECF8] px-2 py-3 text-center">
        <p className="text-xl font-bold text-[#1F2437]">{day(g.starts_at)}</p>
        <p className="text-xs text-[#5B6478]">{time(g.starts_at)}</p>
      </div>
      <div className="min-w-0 flex-1 px-4 py-3">
        <p className="truncate font-black uppercase text-[#1F2437]">{g.title}</p>
        <p className="mt-1 text-sm text-[#5B6478]">
          {g.joined_count}/{g.slots} Going
                  {g.is_live && (
          <span className="mt-1 mr-1 inline-block rounded bg-[#FDE2DC] px-2 py-0.5 text-[10px] font-bold text-[#C2410C]">
            ● LIVE NOW
          </span>
        )}
        </p>
        {g.payment_mode === "online" && (
          <span className="mt-1 inline-block rounded bg-[#E8E8FB] px-2 py-0.5 text-[10px] font-bold text-[#3B3BDB]">
            REQUEST TO JOIN
          </span>
        )}
      </div>
    </Link>
  );
}

export default function ClubPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const coverRef = useRef(null);

  const [club, setClub] = useState(null);
  const [members, setMembers] = useState([]);
  const [games, setGames] = useState([]);
  const [posts, setPosts] = useState([]);
  const [tab, setTab] = useState("home");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState("");

  const load = useCallback(async () => {
    try {
      const [c, m, g, p] = await Promise.all([
        api.club(id),
        api.clubMembers(id),
        api.games({ club_id: id }),
        api.posts({ club_id: id, limit: 20 }),
      ]);
      setClub(c);
      setMembers(m);
      setGames(g);
      setPosts(p);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load, user]);

  const isOwner = !!user && !!club && (club.owner_id === user.id || user.role === "admin");
  const owner = members.find((m) => m.role === "owner");

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleMembership = () => {
    if (!user) return navigate("/login");
    run(() => (club.is_member ? api.leaveClub(club.id) : api.joinClub(club.id)));
  };

  const changeCover = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    run(async () => {
      const url = await api.uploadImage(file);
      await api.updateClub(club.id, { cover_url: url });
    });
  };

  const submitPost = (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    run(async () => {
      await api.createPost({ body: draft.trim(), club_id: club.id });
      setDraft("");
    });
  };

  if (!club) {
    return (
      <main className="min-h-screen bg-[#F0F6FE] px-4 py-10">
        <div className="mx-auto max-w-3xl">
          {error ? (
            <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
              {error}
            </p>
          ) : (
            <p className="text-[#5B6478]">Loading club...</p>
          )}
        </div>
      </main>
    );
  }

  const tabs = [
    { key: "details", label: "Details" },
    { key: "members", label: "Members" },
    { key: "activities", label: "Activities" },
  ];

  return (
    <main className="min-h-screen bg-[#F0F6FE] pb-16">
      <div className="mx-auto max-w-3xl bg-white shadow-sm">
        {/* Cover */}
        <div
          className="relative h-44 w-full bg-cover bg-center md:h-64"
          style={{
            backgroundImage: club.cover_url ? `url(${club.cover_url})` : "linear-gradient(135deg, #1F2437, #3B3BDB)",
          }}
        >
          {isOwner && (
            <>
              <input ref={coverRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={changeCover} className="hidden" />
              <button
                onClick={() => coverRef.current?.click()}
                disabled={busy}
                className="absolute right-3 top-3 rounded-full bg-black/60 px-4 py-2 text-xs font-bold text-white hover:bg-black/75 disabled:opacity-60"
              >
                {club.cover_url ? "Change cover" : "Add cover photo"}
              </button>
            </>
          )}
        </div>

        {/* Logo + name */}
        <div className="flex flex-wrap items-end gap-4 px-5">
          <div className="relative z-10 -mt-12 shrink-0">
            {isOwner ? (
              <ImagePicker
                label="Logo"
                shape="circle"
                size={96}
                value={club.image_url}
                onChange={(url) => run(() => api.updateClub(club.id, { image_url: url }))}
              />
            ) : (
              <div className="h-24 w-24 overflow-hidden rounded-full bg-white ring-4 ring-white">
                <Avatar kind="club" name={club.name} src={club.image_url || ""} size={96} />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 pb-1 pt-3">
            <h1 className="text-2xl font-black text-[#1F2437]">{club.name}</h1>
            <p className="text-sm font-semibold text-[#8A94AB]">
              {club.sport} • {club.location} • {members.length} members
            </p>
          </div>
          {!isOwner && (
            <button
              onClick={toggleMembership}
              disabled={busy}
              className={`mb-1 rounded-xl px-6 py-2.5 font-bold disabled:opacity-60 ${
                club.is_member
                  ? "border border-[#1F2437] text-[#1F2437] hover:bg-[#F0F6FE]"
                  : "bg-[#3B3BDB] text-white hover:bg-[#2E2EB8]"
              }`}
            >
              {club.is_member ? "Leave club" : "Join club"}
            </button>
          )}
        </div>

        {/* Icon tabs */}
        <div className="mt-5 grid grid-cols-3 px-2 pb-4">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(tab === t.key ? "home" : t.key)}
              className={`flex flex-col items-center gap-1 rounded-xl py-3 text-sm font-semibold ${
                tab === t.key ? "bg-[#E1F9EB] text-[#0A8A66]" : "text-[#1F2437] hover:bg-[#F0F6FE]"
              }`}
            >
              <Icon name={t.key} />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-3xl space-y-5 px-4 pt-5">
        {error && (
          <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}

        {/* ---------- HOME: games strip + posts ---------- */}
        {tab === "home" && (
          <>
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-lg font-black text-[#1F2437]">Upcoming games</h2>
                {games.length > 0 && (
                  <button onClick={() => setTab("activities")} className="text-sm font-semibold text-[#3B3BDB]">
                    See all
                  </button>
                )}
              </div>
              {games.length === 0 ? (
                <p className="rounded-xl border border-[#D7E4F7] bg-white p-5 text-center text-sm text-[#5B6478]">
                  No upcoming games yet.
                </p>
              ) : (
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {games.map((g) => (
                    <GameStripCard key={g.id} g={g} />
                  ))}
                </div>
              )}
            </section>

            {club.is_member && (
              <form onSubmit={submitPost} className="rounded-2xl border border-[#D7E4F7] bg-white p-4">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={2}
                  placeholder={isOwner ? "Post an announcement to your club..." : "Share something with the club..."}
                  className="w-full resize-none rounded-xl border border-[#D7E4F7] px-3 py-2 text-sm text-[#1F2437] outline-none focus:border-[#3B3BDB]"
                />
                <div className="mt-2 text-right">
                  <button
                    type="submit"
                    disabled={busy || !draft.trim()}
                    className="rounded-xl bg-[#34D974] px-5 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#2BC166] disabled:opacity-50"
                  >
                    Post
                  </button>
                </div>
              </form>
            )}

            {posts.length === 0 ? (
              <p className="rounded-2xl border border-[#D7E4F7] bg-white p-6 text-center text-sm text-[#5B6478]">
                No posts in this club yet.
              </p>
            ) : (
              posts.map((p) => (
                <article key={p.id} className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
                  <div className="flex items-center gap-3">
                    <Face name={p.author_name} src={p.author_avatar} size={48} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-[#1F2437]">{p.author_name}</p>
                      <p className="text-xs text-[#5B6478]">
                        {p.user_id === club.owner_id && <span className="font-bold text-[#0A8A66]">Announcement · </span>}
                        {timeAgo(p.created_at)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-line text-[#1F2437]">{p.body}</p>
                  {p.image_url && <img src={p.image_url} alt="" className="mt-3 max-h-80 w-full rounded-xl object-cover" />}
                </article>
              ))
            )}
          </>
        )}

        {/* ---------- DETAILS ---------- */}
        {tab === "details" && (
          <section className="space-y-5 rounded-2xl border border-[#D7E4F7] bg-white p-5">
            <div className="flex items-center gap-3">
              <Face name={owner?.name || club.owner_name} src={owner?.avatar_url} size={48} />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6478]">Club owner</p>
                <p className="font-black text-[#1F2437]">{club.owner_name}</p>
              </div>
            </div>
            <div>
              <h2 className="mb-1 text-lg font-black text-[#1F2437]">About</h2>
              <p className="whitespace-pre-line text-sm text-[#5B6478]">{club.description || "No description yet."}</p>
            </div>
            {club.rules && (
              <div>
                <h2 className="mb-1 text-lg font-black text-[#1F2437]">Club rules</h2>
                <p className="whitespace-pre-line text-sm text-[#5B6478]">{club.rules}</p>
              </div>
            )}
          </section>
        )}

        {/* ---------- MEMBERS ---------- */}
        {tab === "members" && (
          <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
            <div className="mb-4 flex items-center gap-3">
              <FaceStack people={members} max={6} size={36} />
              <span className="text-sm font-semibold text-[#5B6478]">{members.length} members</span>
            </div>
            <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
              {members.map((m) => (
                <li key={m.id} className="flex flex-col items-center text-center">
                    <Link to={`/users/${m.id}`}>
                    <Face name={m.name} src={m.avatar_url} size={72} />
                  </Link>
                  <Link to={`/users/${m.id}`} className="mt-2 w-full truncate text-sm font-bold text-[#1F2437] hover:underline">
                    {m.name}
                  </Link>
                  {m.role === "owner" ? (
                    <span className="mt-1 rounded bg-[#1F2437] px-2 py-0.5 text-[10px] font-bold text-white">OWNER</span>
                  ) : (
                    <span className="mt-1 text-xs capitalize text-[#5B6478]">{m.level}</span>
                  )}
                  {isOwner && m.role !== "owner" && (
                    <button
                      onClick={() => {
                        if (window.confirm(`Remove ${m.name} from the club?`)) run(() => api.removeMember(club.id, m.id));
                      }}
                      disabled={busy}
                      className="mt-1 text-[11px] font-semibold text-[#E0562B] hover:underline disabled:opacity-60"
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ---------- ACTIVITIES ---------- */}
        {tab === "activities" && (
          <section className="space-y-4">
            {isOwner && (
              <div className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
                {!showForm ? (
                  <button
                    onClick={() => setShowForm(true)}
                    className="w-full rounded-xl bg-[#3B3BDB] py-3 font-bold text-white hover:bg-[#2E2EB8]"
                  >
                    + Host a game
                  </button>
                ) : (
                  <GameForm
                    club={club}
                    onCancel={() => setShowForm(false)}
                    onDone={(gameId) => {
                      setShowForm(false);
                      if (gameId) navigate(`/games/${gameId}`);
                      else load();
                    }}
                  />
                )}
              </div>
            )}

            {games.length === 0 ? (
              <p className="rounded-2xl border border-[#D7E4F7] bg-white p-6 text-center text-[#5B6478]">
                No upcoming games for this club yet.
              </p>
            ) : (
              <div className="grid gap-3">
                {games.map((g) => (
                  <div key={g.id} className="flex items-center gap-3 rounded-xl border border-[#D7E4F7] bg-white p-3">
                    <div className="min-w-0 flex-1">
                      <GameStripCard g={g} />
                    </div>
                    {g.my_status && (
                      <span className="rounded bg-[#E1F9EB] px-2 py-1 text-[11px] font-bold capitalize text-[#0A8A66]">
                        {g.my_status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}