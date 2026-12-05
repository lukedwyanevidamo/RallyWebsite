import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { Face } from "../components/Face";
import { Avatar } from "../components/Placeholders";
import Icon from "../components/Icon";
import { SPORTS } from "../components/SportPicker";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const PERIODS = [
  ["all", "All time"],
  ["year", "Last 12 months"],
  ["month", "Last 30 days"],
];
const SORTS = [
  ["games", "Most games"],
  ["wins", "Most wins"],
  ["rating", "Top rated"],
];
const MEDALS = ["bg-[#F5B300] text-[#1F2437]", "bg-[#C9D2E0] text-[#1F2437]", "bg-[#D9925B] text-white"];

const select =
  "rounded-xl border border-[#D7E4F7] bg-white px-3 py-2.5 text-sm font-semibold text-[#1F2437] outline-none focus:border-[#34D974]";

function Rank({ i }) {
  return (
    <span
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-black ${
        i < 3 ? MEDALS[i] : "bg-[#F0F6FE] text-[#5B6478]"
      }`}
    >
      {i + 1}
    </span>
  );
}

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [view, setView] = useState("players");
  const [period, setPeriod] = useState("all");
  const [sport, setSport] = useState("");
  const [sort, setSort] = useState("games");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .leaderboard({ period: period === "all" ? "" : period, sport, sort })
      .then((d) => alive && (setData(d), setError("")))
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [period, sport, sort]);

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <PageHeader title="Leaderboard" subtitle="Top players and clubs on Rally" />
      <div className="mx-auto max-w-3xl space-y-4 px-4 pb-24 pt-5">
        {/* View switch */}
        <div className="grid grid-cols-2 rounded-xl bg-white p-1 text-sm font-bold shadow-sm">
          {[
            ["players", "Players"],
            ["clubs", "Club rankings"],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setView(key)}
              className={`rounded-lg py-2 ${view === key ? "bg-[#1F2437] text-white" : "text-[#5B6478] hover:text-[#1F2437]"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-2">
          <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Period" className={select}>
            {PERIODS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <select value={sport} onChange={(e) => setSport(e.target.value)} aria-label="Sport" className={select}>
            <option value="">All sports</option>
            {SPORTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {view === "players" && (
            <div className="flex overflow-hidden rounded-xl border border-[#D7E4F7] bg-white text-sm font-semibold">
              {SORTS.map(([v, l]) => (
                <button
                  key={v}
                  onClick={() => setSort(v)}
                  className={`px-3 py-2 ${sort === v ? "bg-[#34D974] text-[#1F2437]" : "text-[#5B6478] hover:bg-[#F0F6FE]"}`}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}

        {loading || !data ? (
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-2xl bg-white" />
            ))}
          </div>
        ) : view === "players" ? (
          data.players.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#C9D8EE] bg-white p-10 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-[#F0F6FE] text-[#8A94AB]">
                <Icon name="trophy" size={24} />
              </span>
              <p className="mt-3 text-sm text-[#5B6478]">
                {sort === "rating"
                  ? `No one has ${data.min_ratings}+ teammate ratings yet.`
                  : "No games played in this period yet."}
              </p>
            </div>
          ) : (
            <ol className="overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white">
              {data.players.map((p, i) => (
                <li
                  key={p.id}
                  className={`flex items-center gap-3 border-b border-[#E3ECF8] px-4 py-3 last:border-b-0 ${
                    p.id === user?.id ? "bg-[#E1F9EB]" : ""
                  }`}
                >
                  <Rank i={i} />
                  <Link to={`/users/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Face name={p.name} src={p.avatar_url} size={40} />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#1F2437] hover:underline">
                        {p.name}
                        {p.id === user?.id && <span className="ml-1 text-xs font-semibold text-[#0A8A66]">(you)</span>}
                      </p>
                      <p className="text-xs capitalize text-[#5B6478]">{p.level}</p>
                    </div>
                  </Link>
                  <div className="grid shrink-0 grid-cols-3 gap-3 text-center sm:gap-6">
                    <div>
                      <p className={`font-black ${sort === "games" ? "text-[#3B3BDB]" : "text-[#1F2437]"}`}>{p.games}</p>
                      <p className="text-[10px] font-semibold uppercase text-[#8A94AB]">Games</p>
                    </div>
                    <div>
                      <p className={`font-black ${sort === "wins" ? "text-[#3B3BDB]" : "text-[#1F2437]"}`}>
                        {p.wins}
                        {p.win_rate !== null && <span className="text-xs font-semibold text-[#8A94AB]"> {p.win_rate}%</span>}
                      </p>
                      <p className="text-[10px] font-semibold uppercase text-[#8A94AB]">Wins</p>
                    </div>
                    <div>
                      <p className={`font-black ${sort === "rating" ? "text-[#3B3BDB]" : "text-[#1F2437]"}`}>
                        {p.avg_rating !== null ? `★ ${p.avg_rating}` : "–"}
                      </p>
                      <p className="text-[10px] font-semibold uppercase text-[#8A94AB]">Rating</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )
        ) : data.clubs.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#C9D8EE] bg-white p-10 text-center text-sm text-[#5B6478]">
            No club games in this period yet.
          </p>
        ) : (
          <ol className="overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white">
            {data.clubs.map((c, i) => (
              <li key={c.id} className="flex items-center gap-3 border-b border-[#E3ECF8] px-4 py-3 last:border-b-0">
                <Rank i={i} />
                <Link to={`/clubs/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
                    <Avatar kind="club" name={c.name} src={c.image_url || ""} size={40} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#1F2437] hover:underline">{c.name}</p>
                    <p className="truncate text-xs text-[#5B6478]">
                      {c.sport} · {c.location}
                    </p>
                  </div>
                </Link>
                <div className="grid shrink-0 grid-cols-3 gap-3 text-center sm:gap-6">
                  <div>
                    <p className="font-black text-[#3B3BDB]">{c.games}</p>
                    <p className="text-[10px] font-semibold uppercase text-[#8A94AB]">Games</p>
                  </div>
                  <div>
                    <p className="font-black text-[#1F2437]">{c.players}</p>
                    <p className="text-[10px] font-semibold uppercase text-[#8A94AB]">Players</p>
                  </div>
                  <div>
                    <p className="font-black text-[#1F2437]">{c.avg_rating !== null ? `★ ${c.avg_rating}` : "–"}</p>
                    <p className="text-[10px] font-semibold uppercase text-[#8A94AB]">Rating</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </main>
  );
}