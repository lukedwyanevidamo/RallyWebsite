
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { api } from "../services/api";

export default function HistoryPage() {
  const [games, setGames] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .history()
      .then(setGames)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const shown = games.filter((g) =>
    filter === "hosted" ? g.is_host : filter === "played" ? !g.is_host : true
  );

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <PageHeader title="My History" subtitle="Games you've played and hosted" />

      <div className="mx-auto max-w-3xl px-4 pb-24">
        <div className="flex gap-2 py-4">
          {[
            ["all", `All (${games.length})`],
            ["played", "Played"],
            ["hosted", "Hosted"],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`rounded-full px-5 py-2 text-sm font-bold ${
                filter === key
                  ? "bg-[#34D974] text-[#1F2437]"
                  : "bg-white text-[#1F2437] hover:bg-[#E1F9EB]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]"
          >
            {error}
          </p>
        )}

        {loading && (
          <p className="py-10 text-center text-[#5B6478]">Loading...</p>
        )}

        {!loading && shown.length === 0 && (
          <p className="rounded-2xl border border-[#D7E4F7] bg-white p-8 text-center text-[#5B6478]">
            No past games yet. Join one from{" "}
            <Link to="/" className="font-semibold text-[#3B3BDB]">
              Home
            </Link>.
          </p>
        )}

        <ul className="space-y-3">
          {shown.map((g) => {
            const d = new Date(g.starts_at);

            return (
              <li key={g.id}>
                <Link
                  to={`/games/${g.id}`}
                  className="flex items-stretch overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white hover:border-[#34D974]"
                >
                  <div className="flex w-20 shrink-0 flex-col items-center justify-center bg-[#F0F6FE] px-2 py-3 text-center">
                    <p className="text-xs font-bold uppercase text-[#5B6478]">
                      {d.toLocaleDateString("en-US", { month: "short" })}
                    </p>
                    <p className="text-2xl font-black text-[#1F2437]">
                      {d.getDate()}
                    </p>
                    <p className="text-[10px] text-[#5B6478]">
                      {d.getFullYear()}
                    </p>
                  </div>

                  <div className="min-w-0 flex-1 p-4">
                    <p className="truncate font-black uppercase text-[#1F2437]">
                      {g.title}
                    </p>

                    <p className="truncate text-sm text-[#5B6478]">
                      {g.club_name}
                      {g.venue ? ` · ${g.venue}` : ""}
                    </p>

                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-bold">
                      {g.is_host && (
                        <span className="rounded bg-[#1F2437] px-2 py-0.5 text-white">
                          HOST
                        </span>
                      )}

                      <span className="rounded bg-[#E3ECF8] px-2 py-0.5 text-[#1F2437]">
                        {g.joined_count}/{g.slots} players
                      </span>

                      {g.fee > 0 && !g.is_host && (
                        <span
                          className={`rounded px-2 py-0.5 ${
                            g.paid
                              ? "bg-[#D9F7E6] text-[#0A8A66]"
                              : "bg-[#FFF1D6] text-[#8A5A00]"
                          }`}
                        >
                          {g.paid ? `Paid ₱${g.fee}` : `₱${g.fee} unpaid`}
                        </span>
                      )}

                      {g.status === "cancelled" && (
                        <span className="rounded bg-[#FDE2DC] px-2 py-0.5 text-[#8A2F10]">
                          Cancelled
                        </span>
                      )}

                      {g.status !== "cancelled" && g.attended === false && (
                        <span className="rounded bg-[#FDE2DC] px-2 py-0.5 text-[#8A2F10]">
                          Marked absent
                        </span>
                      )}

                      {g.status !== "cancelled" &&
                        g.attended === true &&
                        !g.rated && (
                          <span className="rounded bg-[#E8E8FB] px-2 py-0.5 text-[#3B3BDB]">
                            ★ Rate this game
                          </span>
                        )}

                      {g.rated && g.status !== "cancelled" && (
                        <span className="rounded bg-[#D9F7E6] px-2 py-0.5 text-[#0A8A66]">
                          Rated ✓
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
