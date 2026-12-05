
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { Face } from "../components/Face";
import { api } from "../services/api";

function Tile({ label, value, tone = "text-[#0A8A66]" }) {
  return (
    <div className="min-w-0 rounded-2xl border border-[#D7E4F7] bg-white p-4 text-center">
      <p className={`break-words text-3xl font-black ${tone}`}>
        {value}
      </p>
      <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-[#5B6478]">
        {label}
      </p>
    </div>
  );
}

export default function StatsPage() {
  const [s, setS] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.stats().then(setS).catch((e) => setError(e.message));
  }, []);

  if (!s) {
    return (
      <main className="min-h-screen bg-[#F0F6FE]">
        <PageHeader title="Statistics" subtitle="Your activity on Rally" />

        <div className="mx-auto max-w-3xl px-4 py-8">
          {error ? (
            <p
              role="alert"
              className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]"
            >
              {error}
            </p>
          ) : (
            <p className="text-center text-[#5B6478]">Loading...</p>
          )}
        </div>
      </main>
    );
  }

  const maxMonth = Math.max(1, ...s.by_month.map((m) => m.n));
  const maxSport = Math.max(1, ...s.by_sport.map((m) => m.n));
  const empty = s.games.played === 0;

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <PageHeader title="Statistics" subtitle="Your activity on Rally" />

      <div className="mx-auto max-w-3xl space-y-6 px-4 pb-24 pt-5">

        {/* Personal statistics */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile
            label="Attendance"
            value={
              s.attendance?.rate != null
                ? `${s.attendance.rate}%`
                : "–"
            }
          />

          <Tile
            label="Match record"
            value={`${s.record?.wins ?? 0}W ${s.record?.losses ?? 0}L`}
            tone="text-[#3B3BDB]"
          />

          <Tile
            label="Player rating"
            value={s.rating?.count ? `★ ${s.rating.avg}` : "–"}
            tone="text-[#F5B300]"
          />

          <Link
            to="/leaderboard"
            className="flex min-w-0 flex-col items-center justify-center rounded-2xl bg-[#1F2437] p-4 text-center text-white transition hover:bg-[#2E3454]"
          >
            <span className="text-2xl">🏆</span>
            <span className="mt-1 text-xs font-bold uppercase tracking-wide">
              Leaderboard
            </span>
          </Link>
        </section>

        {/* Game statistics */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile
            label="Games played"
            value={s.games.played}
          />

          <Tile
            label="Upcoming"
            value={s.games.upcoming}
            tone="text-[#3B3BDB]"
          />

          <Tile
            label="Hosted"
            value={s.games.hosted}
            tone="text-[#3B3BDB]"
          />

          <Tile
            label="Clubs"
            value={s.clubs.joined}
          />
        </section>

        {/* Games per month */}
        <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
          <h2 className="text-lg font-black text-[#1F2437]">
            Games per month
          </h2>

          <div className="mt-4 flex h-44 items-end gap-3">
            {s.by_month.map((m) => (
              <div
                key={m.ym}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              >
                <span className="mb-1 text-xs font-bold text-[#1F2437]">
                  {m.n || ""}
                </span>

                <div
                  style={{
                    height: `${(m.n / maxMonth) * 100}%`,
                    minHeight: m.n ? 6 : 2,
                  }}
                  className={`w-full rounded-t-lg ${
                    m.n ? "bg-[#3B3BDB]" : "bg-[#E3ECF8]"
                  }`}
                />

                <span className="mt-2 text-xs font-semibold text-[#5B6478]">
                  {m.label}
                </span>
              </div>
            ))}
          </div>

          {empty && (
            <p className="mt-3 text-center text-sm text-[#5B6478]">
              Play your first game and it will show up here.
            </p>
          )}
        </section>

        {/* Sport and club statistics */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
            <h2 className="text-lg font-black text-[#1F2437]">
              By sport
            </h2>

            {s.by_sport.length === 0 ? (
              <p className="mt-3 text-sm text-[#5B6478]">
                Nothing yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {s.by_sport.map((r) => (
                  <li key={r.sport}>
                    <div className="mb-1 flex justify-between text-sm font-semibold text-[#1F2437]">
                      <span>{r.sport}</span>
                      <span>{r.n}</span>
                    </div>

                    <div className="h-3 rounded-full bg-[#E3ECF8]">
                      <div
                        style={{
                          width: `${(r.n / maxSport) * 100}%`,
                        }}
                        className="h-3 rounded-full bg-[#34D974]"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
            <h2 className="text-lg font-black text-[#1F2437]">
              Most played clubs
            </h2>

            {s.top_clubs.length === 0 ? (
              <p className="mt-3 text-sm text-[#5B6478]">
                Nothing yet.
              </p>
            ) : (
              <ol className="mt-3 space-y-2">
                {s.top_clubs.map((c, i) => (
                  <li
                    key={c.id}
                    className="flex items-center gap-3"
                  >
                    <span className="w-5 text-center text-sm font-black text-[#5B6478]">
                      {i + 1}
                    </span>

                    <Link
                      to={`/clubs/${c.id}`}
                      className="min-w-0 flex-1 truncate font-semibold text-[#1F2437] hover:underline"
                    >
                      {c.name}
                    </Link>

                    <span className="shrink-0 text-sm font-bold text-[#3B3BDB]">
                      {c.n} games
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {/* Teammates */}
        <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
          <h2 className="text-lg font-black text-[#1F2437]">
            Played with the most
          </h2>

          {s.teammates.length === 0 ? (
            <p className="mt-3 text-sm text-[#5B6478]">
              Join some games to meet regulars.
            </p>
          ) : (
            <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
              {s.teammates.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-col items-center text-center"
                >
                  <Link to={`/users/${t.id}`}>
                    <Face
                      name={t.name}
                      src={t.avatar_url}
                      size={56}
                    />
                  </Link>

                  <p className="mt-2 w-full truncate text-sm font-bold text-[#1F2437]">
                    {t.name}
                  </p>

                  <p className="text-xs text-[#5B6478]">
                    {t.n} games
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Activity statistics */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile
            label="Posts"
            value={s.posts.count}
            tone="text-[#1F2437]"
          />

          <Tile
            label="Likes received"
            value={s.posts.likes}
            tone="text-[#1F2437]"
          />

          <Tile
            label="Comments received"
            value={s.posts.comments}
            tone="text-[#1F2437]"
          />

          <Tile
            label="Paid for games"
            value={`₱${s.games.spent.toLocaleString()}`}
            tone="text-[#1F2437]"
          />
        </section>
      </div>
    </main>
  );
}
