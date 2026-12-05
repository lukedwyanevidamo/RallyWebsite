import { useState } from "react";
import ImagePicker from "./ImagePicker";
import { api } from "../services/api";

export const VENUE_SPORTS = ["Badminton", "Basketball", "Volleyball", "Pickleball", "Futsal", "Tennis", "Table Tennis", "Chess"];

const input =
  "mt-1 w-full rounded-xl border border-[#D7E4F7] bg-white px-4 py-2.5 text-sm text-[#1F2437] outline-none focus:border-[#34D974]";

export default function VenueForm({ venue, onDone, onCancel }) {
  const editing = !!venue;
  const [f, setF] = useState({
    name: venue?.name || "",
    city: venue?.city || "",
    address: venue?.address || "",
    sports: venue?.sports || [],
    courts: venue?.courts ?? "",
    rate_per_hour: venue?.rate_per_hour ?? "",
    rate_notes: venue?.rate_notes || "",
    contact: venue?.contact || "",
    description: venue?.description || "",
    image_url: venue?.image_url || "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (e) => setF((v) => ({ ...v, [key]: e.target.value }));

  const toggleSport = (s) =>
    setF((v) => ({ ...v, sports: v.sports.includes(s) ? v.sports.filter((x) => x !== s) : [...v.sports, s] }));

  const submit = async (e) => {
    e.preventDefault();
    if (!f.sports.length) return setError("Pick at least one sport played here.");
    setBusy(true);
    setError("");
    const body = {
      ...f,
      courts: f.courts === "" ? null : Number(f.courts),
      rate_per_hour: f.rate_per_hour === "" ? null : Number(f.rate_per_hour),
    };
    try {
      if (editing) {
        await api.updateVenue(venue.id, body);
        onDone(venue.id);
      } else {
        const r = await api.createVenue(body);
        onDone(r.id);
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
      <h2 className="text-lg font-black text-[#1F2437]">{editing ? "Edit venue" : "List a venue"}</h2>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
          {error}
        </p>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">Venue name</span>
          <input value={f.name} onChange={set("name")} required placeholder="Lotus Central Mall Courts" className={input} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">City</span>
          <input value={f.city} onChange={set("city")} required placeholder="Quezon City" className={input} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-sm font-semibold text-[#1F2437]">Address</span>
          <input value={f.address} onChange={set("address")} required placeholder="Street, barangay" className={input} />
        </label>

        <div className="sm:col-span-2">
          <span className="text-sm font-semibold text-[#1F2437]">Sports played here</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {VENUE_SPORTS.map((s) => {
              const on = f.sports.includes(s);
              return (
                <button
                  type="button"
                  key={s}
                  onClick={() => toggleSport(s)}
                  aria-pressed={on}
                  className={`rounded-full px-4 py-1.5 text-sm font-bold ${
                    on ? "bg-[#34D974] text-[#1F2437]" : "bg-[#F0F6FE] text-[#5B6478] hover:bg-[#E3ECF8]"
                  }`}
                >
                  {on ? "✓ " : ""}
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">Court rate per hour (₱)</span>
          <input type="number" min="0" step="10" value={f.rate_per_hour} onChange={set("rate_per_hour")} placeholder="350" className={input} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">Number of courts</span>
          <input type="number" min="1" max="100" value={f.courts} onChange={set("courts")} placeholder="4" className={input} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">Rate notes (optional)</span>
          <input value={f.rate_notes} onChange={set("rate_notes")} placeholder="₱400/hr after 5 PM, weekends" className={input} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">Contact (optional)</span>
          <input value={f.contact} onChange={set("contact")} placeholder="0917 XXX XXXX or FB page" className={input} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-sm font-semibold text-[#1F2437]">Description (optional)</span>
          <textarea value={f.description} onChange={set("description")} rows={3} placeholder="Parking, showers, aircon..." className={input} />
        </label>
        <div className="sm:col-span-2">
          <span className="text-sm font-semibold text-[#1F2437]">Photo (optional)</span>
          <div className="mt-1">
            <ImagePicker label="Choose photo" value={f.image_url} onChange={(url) => setF((v) => ({ ...v, image_url: url }))} />
          </div>
        </div>
      </div>

      <div className="mt-5 flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-[#3B3BDB] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50"
        >
          {busy ? "Saving..." : editing ? "Save changes" : "List venue"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-[#D7E4F7] px-5 py-2.5 text-sm font-bold text-[#1F2437] hover:bg-[#F0F6FE]"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}