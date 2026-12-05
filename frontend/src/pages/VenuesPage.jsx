import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import VenueForm, { VENUE_SPORTS } from "../components/VenueForm";
import { api } from "../services/api";

export default function VenuesPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [sport, setSport] = useState("");
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [canAdd, setCanAdd] = useState(false);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    api.canAddVenue().then((r) => setCanAdd(!!r.can_add)).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .venues({ q: search, sport })
      .then((rows) => alive && (setVenues(rows), setError("")))
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [search, sport]);

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <section className="bg-[#1F2437] px-4 pb-16 pt-8">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-3xl font-black uppercase text-white">Venues</h1>
              <p className="mt-1 text-sm text-[#B9C4DC]">Courts and facilities, with rates and upcoming games.</p>
            </div>
            {canAdd && !adding && (
              <button
                onClick={() => setAdding(true)}
                className="flex items-center gap-2 rounded-xl bg-[#34D974] px-4 py-2.5 text-sm font-bold text-[#1F2437] hover:bg-[#2BC166]"
              >
                <Icon name="plus" size={16} /> List a venue
              </button>
            )}
          </div>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8A94AB]">
                <Icon name="search" size={20} />
              </span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by name, address or city"
                aria-label="Search venues"
                className="w-full rounded-2xl bg-white py-3.5 pl-12 pr-4 text-sm text-[#1F2437] outline-none ring-2 ring-transparent focus:ring-[#34D974]"
              />
            </div>
            <select
              value={sport}
              onChange={(e) => setSport(e.target.value)}
              aria-label="Sport"
              className="rounded-2xl bg-white px-4 py-3.5 text-sm font-semibold text-[#1F2437] outline-none"
            >
              <option value="">All sports</option>
              {VENUE_SPORTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="mx-auto -mt-8 max-w-5xl space-y-5 px-4 pb-16">
        {adding && (
          <VenueForm onCancel={() => setAdding(false)} onDone={(id) => navigate(`/venues/${id}`)} />
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-2xl bg-white" />
            ))}
          </div>
        ) : venues.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#C9D8EE] bg-white p-10 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-[#F0F6FE] text-[#8A94AB]">
              <Icon name="pin" size={24} />
            </span>
            <p className="mt-3 text-sm text-[#5B6478]">
              {search || sport ? "No venues match your search." : "No venues listed yet."}
              {canAdd && !search && !sport && " Be the first to list one."}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {venues.map((v) => (
              <Link
                key={v.id}
                to={`/venues/${v.id}`}
                className="overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white transition hover:-translate-y-0.5 hover:border-[#34D974] hover:shadow-md"
              >
                <div
                  className="relative h-32 bg-gradient-to-br from-[#1F2437] to-[#0A8A66] bg-cover bg-center"
                  style={v.image_url ? { backgroundImage: `url(${v.image_url})` } : undefined}
                >
                  {v.upcoming_games > 0 && (
                    <span className="absolute right-3 top-3 rounded-full bg-[#34D974] px-2.5 py-1 text-[11px] font-bold text-[#1F2437]">
                      {v.upcoming_games} upcoming game{v.upcoming_games === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
                <div className="p-4">
                  <p className="truncate font-black text-[#1F2437]">{v.name}</p>
                  <p className="mt-1 flex items-start gap-1.5 text-xs text-[#5B6478]">
                    <Icon name="pin" size={14} className="mt-px" />
                    <span className="line-clamp-2">
                      {v.address}, {v.city}
                    </span>
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {v.sports.map((s) => (
                      <span key={s} className="rounded-md bg-[#E1F9EB] px-2 py-0.5 text-[11px] font-bold text-[#0A8A66]">
                        {s}
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#E3ECF8] pt-3 text-sm">
                    <span className="font-black text-[#1F2437]">
                      {v.rate_per_hour !== null ? `₱${v.rate_per_hour}/hr` : "Rate on request"}
                    </span>
                    {v.courts && <span className="text-xs text-[#5B6478]">{v.courts} courts</span>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}