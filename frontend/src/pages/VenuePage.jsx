import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Avatar } from "../components/Placeholders";
import Icon from "../components/Icon";
import VenueForm from "../components/VenueForm";
import { api } from "../services/api";

export default function VenuePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [venue, setVenue] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      setVenue(await api.venue(id));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async () => {
    if (!window.confirm(`Delete ${venue.name}? Games here keep the venue name but lose the link.`)) return;
    try {
      await api.deleteVenue(venue.id);
      navigate("/venues");
    } catch (e) {
      setError(e.message);
    }
  };

  if (!venue) {
    return (
      <main className="min-h-screen bg-[#F0F6FE] px-4 py-10">
        <div className="mx-auto max-w-3xl">
          {error ? (
            <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
              {error}
            </p>
          ) : (
            <p className="text-[#5B6478]">Loading venue...</p>
          )}
        </div>
      </main>
    );
  }

  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${venue.name}, ${venue.address}, ${venue.city}`
  )}`;

  return (
    <main className="min-h-screen bg-[#F0F6FE] pb-16">
      <div
        className="relative h-48 bg-gradient-to-br from-[#1F2437] to-[#0A8A66] bg-cover bg-center md:h-64"
        style={venue.image_url ? { backgroundImage: `url(${venue.image_url})` } : undefined}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-[#1F2437]/80 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-3xl px-4 pb-5">
          <Link to="/venues" className="text-sm font-semibold text-[#34D974]">
            ← All venues
          </Link>
          <h1 className="mt-1 text-3xl font-black text-white">{venue.name}</h1>
        </div>
      </div>

      <div className="mx-auto mt-5 max-w-3xl space-y-5 px-4">
        {error && (
          <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}

        {editing ? (
          <VenueForm
            venue={venue}
            onCancel={() => setEditing(false)}
            onDone={async () => {
              setEditing(false);
              await load();
            }}
          />
        ) : (
          <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#5B6478]">Address</p>
                <p className="mt-1 font-semibold text-[#1F2437]">
                  {venue.address}, {venue.city}
                </p>
                <a
                  href={mapUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-[#3B3BDB] hover:underline"
                >
                  <Icon name="pin" size={14} /> Open in Google Maps
                </a>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#5B6478]">Court rate</p>
                <p className="mt-1 text-2xl font-black text-[#1F2437]">
                  {venue.rate_per_hour !== null ? `₱${venue.rate_per_hour}/hr` : "Ask the venue"}
                </p>
                {venue.rate_notes && <p className="text-sm text-[#5B6478]">{venue.rate_notes}</p>}
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#5B6478]">Sports</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {venue.sports.map((s) => (
                    <span key={s} className="rounded-md bg-[#E1F9EB] px-2 py-1 text-xs font-bold text-[#0A8A66]">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#5B6478]">Details</p>
                <p className="mt-1 text-sm text-[#1F2437]">{venue.courts ? `${venue.courts} courts` : "Courts not listed"}</p>
                {venue.contact && <p className="text-sm text-[#1F2437]">Contact: {venue.contact}</p>}
              </div>
            </div>
            {venue.description && (
              <p className="mt-5 whitespace-pre-line border-t border-[#E3ECF8] pt-4 text-sm text-[#5B6478]">{venue.description}</p>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E3ECF8] pt-4">
              <p className="text-xs text-[#8A94AB]">Listed by {venue.created_by_name}</p>
              {venue.can_edit && (
                <div className="flex gap-2">
                  <button
                    onClick={() => setEditing(true)}
                    className="rounded-xl bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8]"
                  >
                    Edit venue
                  </button>
                  <button
                    onClick={remove}
                    className="rounded-xl border border-[#E0562B] px-4 py-2 text-sm font-bold text-[#E0562B] hover:bg-[#FDE2DC]"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-3 text-lg font-black text-[#1F2437]">Upcoming games here ({venue.games.length})</h2>
          {venue.games.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#C9D8EE] bg-white p-6 text-center text-sm text-[#5B6478]">
              No upcoming games at this venue yet.
            </p>
          ) : (
            <div className="space-y-3">
              {venue.games.map((g) => {
                const d = new Date(g.starts_at);
                return (
                  <Link
                    key={g.id}
                    to={`/games/${g.id}`}
                    className="flex items-center gap-4 rounded-2xl border border-[#D7E4F7] bg-white p-3 transition hover:border-[#34D974] hover:shadow-md"
                  >
                    <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-[#1F2437] py-1.5 text-center">
                      <span className="text-[10px] font-bold uppercase text-[#34D974]">
                        {d.toLocaleDateString("en-US", { month: "short" })}
                      </span>
                      <span className="text-xl font-black leading-none text-white">{d.getDate()}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-black uppercase text-[#1F2437]">{g.title}</p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#5B6478]">
                        <div className="h-4 w-4 overflow-hidden rounded-full">
                          <Avatar kind="club" name={g.club_name} src={g.club_image || ""} size={16} />
                        </div>
                        <span className="truncate">
                          {g.club_name} · {d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs">
                      <p className="font-bold text-[#1F2437]">
                        {g.joined_count}/{g.slots}
                      </p>
                      <p className="text-[#5B6478]">{g.fee > 0 ? `₱${g.fee}` : "Free"}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}