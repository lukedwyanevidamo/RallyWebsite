import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Avatar } from "../components/Placeholders";
import Icon from "../components/Icon";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const timeOf = (v) => new Date(v).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

function DateTile({ value }) {
  const d = new Date(value);
  if (isNaN(d)) return null;
  return (
    <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-[#1F2437] py-2 text-center">
      <span className="text-[10px] font-bold uppercase tracking-wider text-[#34D974]">
        {d.toLocaleDateString("en-US", { month: "short" })}
      </span>
      <span className="text-2xl font-black leading-none text-white">{d.getDate()}</span>
      <span className="mt-0.5 text-[10px] font-semibold uppercase text-[#B9C4DC]">
        {d.toLocaleDateString("en-US", { weekday: "short" })}
      </span>
    </div>
  );
}

function SectionHeader({ icon, title, to, linkLabel }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="flex items-center gap-2 text-xl font-black text-[#1F2437]">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#E1F9EB] text-[#0A8A66]">
          <Icon name={icon} size={18} />
        </span>
        {title}
      </h2>
      {to && (
        <Link to={to} className="group flex items-center gap-1 text-sm font-semibold text-[#3B3BDB]">
          {linkLabel}
          <Icon name="arrowRight" size={16} className="transition group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}

function EmptyState({ icon, children }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#C9D8EE] bg-white p-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-[#F0F6FE] text-[#8A94AB]">
        <Icon name={icon} size={24} />
      </span>
      <div className="mt-3 text-sm text-[#5B6478]">{children}</div>
    </div>
  );
}

const Skeleton = ({ className }) => <div className={`animate-pulse rounded-2xl bg-white ${className}`} />;

const chip = "rounded-md px-2 py-1 text-[11px] font-bold";

export default function HomePage() {
  const { user, unread } = useAuth();
  const navigate = useNavigate();
  const [myClubs, setMyClubs] = useState([]);
  const [discover, setDiscover] = useState([]);
  const [games, setGames] = useState([]);
  const [postCount, setPostCount] = useState(0);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyGame, setBusyGame] = useState(null);

  // Makes a whole box act like a link (mouse and keyboard)
  const clickable = (path) => ({
    role: "link",
    tabIndex: 0,
    onClick: () => navigate(path),
    onKeyDown: (e) => {
      if (e.key === "Enter" && e.target === e.currentTarget) navigate(path);
    },
  });

  const load = useCallback(async () => {
    try {
      const [clubs, upcoming] = await Promise.all([api.clubs(), api.games()]);
      setDiscover(clubs.filter((c) => !c.is_member).slice(0, 6));
      setGames(upcoming.filter((g) => g.status === "open").slice(0, 6));

      if (user) {
        const [mine, profile, matches] = await Promise.all([
          api.myClubs(),
          api.user(user.id),
          api.recentMatches().catch(() => []),
        ]);
        setMyClubs(mine);
        setPostCount(profile.post_count);
        setRecent(matches);
      } else {
        setMyClubs([]);
        setPostCount(0);
        setRecent([]);
      }

      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const join = async (id) => {
    if (!user) return navigate("/login");
    try {
      await api.joinClub(id);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const rsvp = async (game) => {
    if (!user) return navigate("/login");
    // Live games and pay-online games are handled on the game page
    if (game.is_live) return navigate(`/games/${game.id}`);
    if (game.payment_mode === "online") return navigate(`/games/${game.id}`);
    setBusyGame(game.id);
    try {
      if (game.my_status) await api.leaveGame(game.id);
      else await api.joinGame(game.id);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyGame(null);
    }
  };

  const rsvpLabel = (g) => {
    if (g.is_live) return g.my_status === "joined" ? "Open live session" : "Watch live";
    if (g.payment_mode === "online") {
      if (g.my_status === "joined") return "View game";
      if (g.my_status === "requested") return "Pending · view";
      return "Request to join";
    }
    if (g.my_status === "joined") return "Leave game";
    if (g.my_status === "waitlist") return "Leave waitlist";
    if (g.joined_count >= g.slots) return "Join waitlist";
    return "Join game";
  };

  const stats = [
    { label: "Clubs", value: myClubs.length, icon: "clubs", to: "/my-clubs" },
    { label: "Posts", value: postCount, icon: "feed", to: "/profile" },
    { label: "Unread", value: unread || 0, icon: "inbox", to: "/inbox" },
  ];

  const firstName = user?.name?.split(" ")[0];

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      {/* ---------------- Hero ---------------- */}
      <section className="relative overflow-hidden bg-[#1F2437] px-4 pb-20 pt-10">
        {/* Court lines decoration */}
        <svg
          className="pointer-events-none absolute -right-16 top-1/2 hidden h-[280px] -translate-y-1/2 opacity-[0.13] md:block"
          viewBox="0 0 440 200"
          fill="none"
          stroke="#34D974"
          strokeWidth="3"
          aria-hidden="true"
        >
          <rect x="4" y="4" width="432" height="192" rx="4" />
          <path d="M220 4v192M4 30h432M4 170h432M120 30v140M320 30v140M120 100h200" />
        </svg>
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#3B3BDB] opacity-20 blur-3xl" />

        <div className="relative mx-auto max-w-5xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#34D974]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D974]" />
            {user ? `Welcome back, ${firstName}` : "Welcome to Rally"}
          </p>
          <h1 className="mt-3 text-4xl font-black uppercase leading-[1.05] text-white md:text-6xl">
            Find your club.
            <br />
            <span className="text-[#34D974]">Rally your game.</span>
          </h1>
          <p className="mt-3 max-w-md text-sm text-[#B9C4DC] md:text-base">
            Join clubs near you, book a slot in open games and keep up with your crew.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            {user ? (
              <>
                <Link
                  to="/my-clubs"
                  className="flex items-center gap-2 rounded-xl bg-[#34D974] px-5 py-3 font-bold text-[#1F2437] hover:bg-[#2BC166]"
                >
                  <Icon name="clubs" /> My Clubs
                </Link>
                <Link
                  to="/feed"
                  className="flex items-center gap-2 rounded-xl border border-white/25 px-5 py-3 font-bold text-white hover:bg-white/10"
                >
                  <Icon name="feed" /> Open Feed
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/signup"
                  className="flex items-center gap-2 rounded-xl bg-[#34D974] px-5 py-3 font-bold text-[#1F2437] hover:bg-[#2BC166]"
                >
                  <Icon name="plus" /> Sign up free
                </Link>
                <Link
                  to="/login"
                  className="rounded-xl border border-white/25 px-5 py-3 font-bold text-white hover:bg-white/10"
                >
                  Log in
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <div className={`relative mx-auto max-w-5xl space-y-8 px-4 pb-16 ${user ? "-mt-12" : "mt-8"}`}>
        {error && (
          <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}

        {/* ---------------- Stats ---------------- */}
        {user && (
          <section className="grid grid-cols-3 gap-3">
            {stats.map((s) => (
              <Link
                key={s.label}
                to={s.to}
                className="group flex flex-col items-center gap-2 rounded-2xl border border-[#D7E4F7] bg-white p-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:border-[#34D974] hover:shadow-md sm:flex-row sm:text-left"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#E1F9EB] text-[#0A8A66] transition group-hover:bg-[#34D974] group-hover:text-[#1F2437]">
                  <Icon name={s.icon} size={22} />
                </span>
                <span>
                  <span className="block text-2xl font-black leading-none text-[#1F2437]">{s.value}</span>
                  <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wide text-[#5B6478]">
                    {s.label}
                  </span>
                </span>
              </Link>
            ))}
          </section>
        )}

        {/* ---------------- Your clubs ---------------- */}
        {user && (
          <section>
            <SectionHeader icon="clubs" title="Your clubs" to="/my-clubs" linkLabel="See all" />
            {loading ? (
              <div className="flex gap-3 overflow-hidden">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-36 w-56 shrink-0" />
                ))}
              </div>
            ) : myClubs.length === 0 ? (
              <EmptyState icon="clubs">You haven't joined a club yet. Pick one from Discover below.</EmptyState>
            ) : (
              <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
                {myClubs.map((club) => (
                  <Link
                    key={club.id}
                    to={`/clubs/${club.id}`}
                    className="w-56 shrink-0 snap-start overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white transition hover:border-[#34D974] hover:shadow-md"
                  >
                    <div
                      className="h-16 bg-cover bg-center"
                      style={{
                        backgroundImage: club.cover_url
                          ? `url(${club.cover_url})`
                          : "linear-gradient(135deg, #1F2437, #3B3BDB)",
                      }}
                    />
                    <div className="px-4 pb-4">
                      <div className="-mt-7 inline-block rounded-full bg-white p-1">
                        <div className="h-12 w-12 overflow-hidden rounded-full">
                          <Avatar kind="club" name={club.name} src={club.image_url || ""} size={48} />
                        </div>
                      </div>
                      <p className="truncate font-bold text-[#1F2437]">{club.name}</p>
                      <p className="truncate text-xs text-[#5B6478]">
                        {club.sport ? `${club.sport} · ` : ""}
                        {club.member_count} members
                      </p>
                    </div>
                  </Link>
                ))}
                <Link
                  to="/my-clubs"
                  className="flex w-40 shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#C9D8EE] text-sm font-bold text-[#3B3BDB] hover:border-[#3B3BDB] hover:bg-white"
                >
                  <Icon name="search" size={22} />
                  Find clubs
                </Link>
              </div>
            )}
          </section>
        )}

        {/* ---------------- Upcoming games ---------------- */}
        <section>
          <SectionHeader icon="calendar" title="Upcoming games" to="/my-clubs" linkLabel="Manage" />
          {loading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[0, 1].map((i) => (
                <Skeleton key={i} className="h-60" />
              ))}
            </div>
          ) : games.length === 0 ? (
            <EmptyState icon="calendar">No upcoming games yet. Club owners can host one from their club page.</EmptyState>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {games.map((g) => {
                const full = g.joined_count >= g.slots;
                const left = Math.max(0, g.slots - g.joined_count);
                const pct = Math.min(100, Math.round((g.joined_count / Math.max(1, g.slots)) * 100));
                const online = g.payment_mode === "online";

                return (
                  <article
                    key={g.id}
                    {...clickable(`/games/${g.id}`)}
                    className="flex cursor-pointer flex-col rounded-2xl border border-[#D7E4F7] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#34D974] hover:shadow-md"
                  >
                    <div className="flex gap-4">
                      <DateTile value={g.starts_at} />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-lg font-black uppercase text-[#1F2437]">{g.title}</h3>
                        <div className="mt-1 flex items-center gap-2">
                          <div className="h-5 w-5 overflow-hidden rounded-full">
                            <Avatar kind="club" name={g.club_name} src={g.club_image || ""} size={20} />
                          </div>
                          <p className="truncate text-sm font-semibold text-[#1F2437]">{g.club_name}</p>
                        </div>
                        <div className="mt-2 space-y-1 text-xs text-[#5B6478]">
                          <p className="flex items-center gap-1.5">
                            <Icon name="clock" size={14} />
                            {timeOf(g.starts_at)}
                            {g.duration_hours ? ` · ${g.duration_hours} hrs` : ""}
                          </p>
                          {g.venue && (
                            <p className="flex items-center gap-1.5 truncate">
                              <Icon name="pin" size={14} />
                              <span className="truncate">{g.venue}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Chips */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {g.is_live && (
                        <span className={`${chip} animate-pulse bg-[#FDE2DC] text-[#C2410C]`}>● Live now</span>
                      )}
                      <span className={`${chip} bg-[#E3ECF8] capitalize text-[#1F2437]`}>
                        {!g.level || g.level === "all" ? "All levels" : g.level}
                      </span>
                      <span className={`${chip} bg-[#E3ECF8] text-[#1F2437]`}>{g.fee > 0 ? `₱${g.fee}` : "Free"}</span>
                      {g.fee > 0 && (
                        <span className={`${chip} ${online ? "bg-[#E8E8FB] text-[#3B3BDB]" : "bg-[#FFF1D6] text-[#8A5A00]"}`}>
                          {online ? "Pay online first" : "Pay on site"}
                        </span>
                      )}
                      {g.my_status === "joined" && <span className={`${chip} bg-[#D9F7E6] text-[#0A8A66]`}>You're in ✓</span>}
                      {g.my_status === "waitlist" && <span className={`${chip} bg-[#FFF1D6] text-[#8A5A00]`}>On waitlist</span>}
                      {g.my_status === "requested" && <span className={`${chip} bg-[#FFF1D6] text-[#8A5A00]`}>Request sent</span>}
                    </div>

                    {/* Slots bar */}
                    <div className="mt-4">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-[#1F2437]">
                          {g.joined_count}/{g.slots} going
                        </span>
                        <span className={full ? "text-[#C2410C]" : "text-[#0A8A66]"}>
                          {full
                            ? g.waitlist_count > 0
                              ? `Full · ${g.waitlist_count} waitlisted`
                              : "Full"
                            : `${left} spot${left === 1 ? "" : "s"} left`}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#E3ECF8]">
                        <div
                          className={`h-full rounded-full ${full ? "bg-[#E0562B]" : "bg-[#34D974]"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        rsvp(g);
                      }}
                      disabled={busyGame === g.id}
                      className={`mt-4 w-full rounded-xl py-2.5 text-sm font-bold disabled:opacity-60 ${
                        g.my_status
                          ? "border border-[#1F2437] bg-white text-[#1F2437] hover:bg-[#F0F6FE]"
                          : "bg-[#3B3BDB] text-white hover:bg-[#2E2EB8]"
                      }`}
                    >
                      {busyGame === g.id ? "Please wait..." : rsvpLabel(g)}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* ---------------- Discover clubs ---------------- */}
        <section>
          <SectionHeader icon="search" title="Discover clubs" to="/my-clubs" linkLabel="Browse all" />
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
          ) : discover.length === 0 ? (
            <EmptyState icon="search">No new clubs to show right now.</EmptyState>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {discover.map((club) => (
                <div
                  key={club.id}
                  {...clickable(`/clubs/${club.id}`)}
                  className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[#D7E4F7] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#34D974] hover:shadow-md"
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full">
                    <Avatar kind="club" name={club.name} src={club.image_url || ""} size={48} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-[#1F2437]">{club.name}</p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#5B6478]">
                      <Icon name="pin" size={12} />
                      <span className="truncate">{club.location}</span>
                    </p>
                    <div className="mt-1.5 flex gap-1.5">
                      <span className="rounded-md bg-[#E1F9EB] px-1.5 py-0.5 text-[10px] font-bold text-[#0A8A66]">
                        {club.sport}
                      </span>
                      <span className="rounded-md bg-[#F0F6FE] px-1.5 py-0.5 text-[10px] font-bold text-[#5B6478]">
                        {club.member_count} members
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      join(club.id);
                    }}
                    className="flex items-center gap-1 rounded-xl bg-[#34D974] px-3 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#2BC166]"
                  >
                    <Icon name="plus" size={16} />
                    Join
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ---------------- Recent matches ---------------- */}
        {user && (
          <section>
            <SectionHeader icon="trophy" title="Recent matches" to="/leaderboard" linkLabel="Leaderboard" />
            {recent.length === 0 ? (
              <EmptyState icon="trophy">
                No match results yet. Hosts record scores in a game's Results tab once it starts.
              </EmptyState>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white">
                {recent.map((m) => {
                  const aWon = m.team_a_score > m.team_b_score;
                  const bWon = m.team_b_score > m.team_a_score;
                  return (
                    <Link
                      key={m.id}
                      to={`/games/${m.game_id}`}
                      className="flex items-center justify-between gap-4 border-b border-[#E3ECF8] px-5 py-4 last:border-b-0 hover:bg-[#F0F6FE]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#1F2437]">
                          {m.game_title}{" "}
                          <span className="font-normal text-[#5B6478]">
                            · Round {m.round_no}
                            {m.court ? ` · ${m.court}` : ""}
                          </span>
                        </p>
                        <p className="truncate text-sm text-[#5B6478]">
                          <span className={aWon ? "font-bold text-[#0A8A66]" : ""}>{m.team_a.join(" & ")}</span> vs{" "}
                          <span className={bWon ? "font-bold text-[#0A8A66]" : ""}>{m.team_b.join(" & ")}</span>
                        </p>
                        <p className="truncate text-xs text-[#8A94AB]">{m.club_name}</p>
                      </div>
                      <p className="shrink-0 text-lg font-black tabular-nums text-[#3B3BDB]">
                        {m.team_a_score} - {m.team_b_score}
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}