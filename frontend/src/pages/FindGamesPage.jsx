import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "../components/Placeholders";
import Icon from "../components/Icon";
import { api } from "../services/api";
import { SPORT_NAMES } from "../data/sports";

const SPORTS = SPORT_NAMES;
const LEVELS = [
  ["", "Any level"],
  ["beginner", "Beginner"],
  ["intermediate", "Intermediate"],
  ["advanced", "Advanced"],
  ["professional", "Professional"],
];
const DATES = [
  ["", "Any date"],
  ["today", "Today"],
  ["weekend", "This weekend"],
  ["week", "Next 7 days"],
  ["date", "Pick a date"],
];
const FEES = [
  ["", "Any fee"],
  ["0", "Free"],
  ["100", "Up to ₱100"],
  ["200", "Up to ₱200"],
  ["300", "Up to ₱300"],
];

const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

// Returns [from, to] for the chosen date filter
function dateRange(preset, picked) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (preset === "today") return [today, addDays(today, 1)];
  if (preset === "week") return [today, addDays(today, 7)];
  if (preset === "weekend") {
    const day = today.getDay(); // 0 = Sunday
    const sat = day === 0 ? addDays(today, -1) : addDays(today, 6 - day);
    return [sat, addDays(sat, 2)];
  }
  if (preset === "date" && picked) {
    const d = new Date(`${picked}T00:00`);
    return [d, addDays(d, 1)];
  }
  return [null, null];
}

const select =
  "rounded-xl border border-[#D7E4F7] bg-white px-3 py-2.5 text-sm font-semibold text-[#1F2437] outline-none focus:border-[#34D974]";

function DateTile({ value }) {
  const d = new Date(value);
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

export default function FindGamesPage() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState(""); // debounced q
  const [sport, setSport] = useState("");
  const [level, setLevel] = useState("");
  const [datePreset, setDatePreset] = useState("");
  const [picked, setPicked] = useState("");
  const [maxFee, setMaxFee] = useState("");
  const [openOnly, setOpenOnly] = useState(false);

  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Wait until the user stops typing
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const params = useMemo(() => {
    const [from, to] = dateRange(datePreset, picked);
    const p = {};
    if (search) p.q = search;
    if (sport) p.sport = sport;
    if (level) p.level = level;
    if (from) p.from = from.toISOString();
    if (to) p.to = to.toISOString();
    if (maxFee !== "") p.max_fee = maxFee;
    if (openOnly) p.open = 1;
    return p;
  }, [search, sport, level, datePreset, picked, maxFee, openOnly]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .games(params)
      .then((rows) => {
        if (!alive) return;
        setGames(rows);
        setError("");
      })
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [params]);

  const activeCount = Object.keys(params).length;
  const clearAll = () => {
    setQ("");
    setSport("");
    setLevel("");
    setDatePreset("");
    setPicked("");
    setMaxFee("");
    setOpenOnly(false);
  };

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <section className="bg-[#1F2437] px-4 pb-16 pt-8">
        <div className="mx-auto max-w-5xl">
          <h1 className="text-3xl font-black uppercase text-white">Find a game</h1>
          <p className="mt-1 text-sm text-[#B9C4DC]">Open sessions from every club, filtered your way.</p>
          <div className="relative mt-5">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8A94AB]">
              <Icon name="search" size={20} />
            </span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by game, venue, club or city (e.g. Quezon City)"
              aria-label="Search games"
              className="w-full rounded-2xl border-0 bg-white py-4 pl-12 pr-4 text-sm text-[#1F2437] outline-none ring-2 ring-transparent focus:ring-[#34D974]"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto -mt-8 max-w-5xl space-y-5 px-4 pb-16">
        {/* Filters */}
        <section className="rounded-2xl border border-[#D7E4F7] bg-white p-4 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select value={sport} onChange={(e) => setSport(e.target.value)} aria-label="Sport" className={select}>
              <option value="">All sports</option>
              {SPORTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Skill level" className={select}>
              {LEVELS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select value={datePreset} onChange={(e) => setDatePreset(e.target.value)} aria-label="Date" className={select}>
              {DATES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select value={maxFee} onChange={(e) => setMaxFee(e.target.value)} aria-label="Fee" className={select}>
              {FEES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            {datePreset === "date" && (
              <input
                type="date"
                value={picked}
                onChange={(e) => setPicked(e.target.value)}
                aria-label="Pick a date"
                className={select}
              />
            )}
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#1F2437]">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => setOpenOnly(e.target.checked)}
                className="h-4 w-4 accent-[#34D974]"
              />
              Only games with open slots
            </label>
            {activeCount > 0 && (
              <button onClick={clearAll} className="ml-auto text-sm font-semibold text-[#3B3BDB] hover:underline">
                Clear filters ({activeCount})
              </button>
            )}
          </div>
        </section>

        {error && (
          <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}

        <p className="text-sm font-semibold text-[#5B6478]">
          {loading ? "Searching..." : `${games.length} game${games.length === 1 ? "" : "s"} found`}
        </p>

        {/* Results */}
        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-2xl bg-white" />
            ))}
          </div>
        ) : games.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#C9D8EE] bg-white p-10 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-[#F0F6FE] text-[#8A94AB]">
              <Icon name="calendar" size={24} />
            </span>
            <p className="mt-3 text-sm text-[#5B6478]">No games match these filters.</p>
            {activeCount > 0 && (
              <button onClick={clearAll} className="mt-3 text-sm font-bold text-[#3B3BDB] hover:underline">
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {games.map((g) => {
              const full = g.joined_count >= g.slots;
              const left = Math.max(0, g.slots - g.joined_count);
              const pct = Math.min(100, Math.round((g.joined_count / Math.max(1, g.slots)) * 100));
              const online = g.payment_mode === "online";
              return (
                <Link
                  key={g.id}
                  to={`/games/${g.id}`}
                  className="flex flex-col rounded-2xl border border-[#D7E4F7] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#34D974] hover:shadow-md"
                >
                  <div className="flex gap-4">
                    <DateTile value={g.starts_at} />
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-lg font-black uppercase text-[#1F2437]">{g.title}</h2>
                      <div className="mt-1 flex items-center gap-2">
                        <div className="h-5 w-5 overflow-hidden rounded-full">
                          <Avatar kind="club" name={g.club_name} src={g.club_image || ""} size={20} />
                        </div>
                        <p className="truncate text-sm font-semibold text-[#1F2437]">{g.club_name}</p>
                      </div>
                      <div className="mt-2 space-y-1 text-xs text-[#5B6478]">
                        <p className="flex items-center gap-1.5">
                          <Icon name="clock" size={14} />
                          {new Date(g.starts_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                          {g.duration_hours ? ` · ${g.duration_hours} hrs` : ""}
                        </p>
                        <span className="truncate">{[g.venue_name || g.venue, g.venue_city || g.club_location].filter(Boolean).join(" · ")}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
                    {g.sport && <span className="rounded-md bg-[#E1F9EB] px-2 py-1 text-[#0A8A66]">{g.sport}</span>}
                    <span className="rounded-md bg-[#E3ECF8] px-2 py-1 capitalize text-[#1F2437]">
                      {!g.level || g.level === "all" ? "All levels" : g.level}
                    </span>
                    <span className="rounded-md bg-[#E3ECF8] px-2 py-1 text-[#1F2437]">{g.fee > 0 ? `₱${g.fee}` : "Free"}</span>
                    {g.fee > 0 && (
                      <span className={`rounded-md px-2 py-1 ${online ? "bg-[#E8E8FB] text-[#3B3BDB]" : "bg-[#FFF1D6] text-[#8A5A00]"}`}>
                        {online ? "Pay online first" : "Pay on site"}
                      </span>
                    )}
                    {g.my_status === "joined" && <span className="rounded-md bg-[#D9F7E6] px-2 py-1 text-[#0A8A66]">You're in ✓</span>}
                    {g.my_status === "requested" && <span className="rounded-md bg-[#FFF1D6] px-2 py-1 text-[#8A5A00]">Request sent</span>}
                    {g.my_status === "waitlist" && <span className="rounded-md bg-[#FFF1D6] px-2 py-1 text-[#8A5A00]">On waitlist</span>}
                  </div>

                  <div className="mt-4">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-[#1F2437]">
                        {g.joined_count}/{g.slots} going
                      </span>
                      <span className={full ? "text-[#C2410C]" : "text-[#0A8A66]"}>
                        {full ? "Full · waitlist open" : `${left} spot${left === 1 ? "" : "s"} left`}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#E3ECF8]">
                      <div className={`h-full rounded-full ${full ? "bg-[#E0562B]" : "bg-[#34D974]"}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}