import { useEffect, useState } from "react";
import { api } from "../services/api";
import { FORMAT_LABELS, sportConfig, teamLabel } from "../data/sports";

const LEVELS = ["all", "beginner", "intermediate", "advanced", "professional"];
const METHODS = ["GCash", "Maya", "Bank transfer", "Other"];

const input =
  "mt-1 w-full rounded-xl border border-[#D7E4F7] bg-white px-4 py-2.5 text-sm text-[#1F2437] outline-none focus:border-[#34D974]";

const MODES = [
  {
    key: "onsite",
    title: "Pay on site",
    text: "Players join instantly and pay you at the venue.",
  },
  {
    key: "online",
    title: "Pay online first",
    text: "Players send a request, pay by e-wallet or bank, and upload a receipt. You confirm each slot.",
  },
];

// ISO date -> value for <input type="datetime-local"> in the user's time zone
const toLocalInput = (iso) => {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

// club: { id, name, sport }   game: pass an existing game to edit it
export default function GameForm({ club, game, onDone, onCancel }) {
  const editing = !!game;
  const cfg = sportConfig(club.sport);

  const [f, setF] = useState(() => ({
    title: game?.title || "",
    venue: game?.venue || "",
    venue_id: game?.venue_id ? String(game.venue_id) : "",
    starts: game ? toLocalInput(game.starts_at) : "",
    duration_hours: game?.duration_hours ?? 2,
    slots: game?.slots ?? 12,
    fee: game?.fee ?? 100,
    level: game?.level || "all",
    team_size: game?.team_size || cfg.teamSize,
    format: game?.format || cfg.format,
    notes: game?.notes || "",
    payment_mode: game?.payment_mode || "onsite",
    payment_method: game?.payment_method || "GCash",
    payment_account: game?.payment_account || "",
  }));

  const [venues, setVenues] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.venues().then(setVenues).catch(() => {});
  }, []);

  const set = (key) => (e) =>
    setF((v) => ({ ...v, [key]: e.target.value }));

  const paid = Number(f.fee) > 0;
  const online = paid && f.payment_mode === "online";

  const submit = async (e) => {
    e.preventDefault();

    if (!f.starts) {
      return setError("Pick a date and time.");
    }

    const teamSize = Number(f.team_size);
    if (Number(f.slots) < teamSize * 2) {
      return setError(
        `A ${teamSize} vs ${teamSize} match needs at least ${teamSize * 2} slots.`
      );
    }

    if (online && !f.payment_account.trim()) {
      return setError(
        "Add the account number or details players should pay to."
      );
    }

    setBusy(true);
    setError("");

    const body = {
      title: f.title,
      venue: f.venue,
      venue_id: f.venue_id ? Number(f.venue_id) : null,
      starts_at: new Date(f.starts).toISOString(),
      duration_hours: Number(f.duration_hours),
      slots: Number(f.slots),
      fee: Number(f.fee),
      level: f.level,
      team_size: teamSize,
      format: f.format,
      notes: f.notes,
      payment_mode: online ? "online" : "onsite",
      payment_method: online ? f.payment_method : "",
      payment_account: online ? f.payment_account : "",
    };

    try {
      if (editing) {
        await api.updateGame(game.id, body);
        onDone(game.id);
      } else {
        const created = await api.createGame({ club_id: club.id, ...body });
        onDone(created?.id);
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="mt-4 rounded-xl border border-[#D7E4F7] bg-[#F0F6FE] p-4"
    >
      <h3 className="font-black text-[#1F2437]">
        {editing ? "Edit game" : `Host a game for ${club.name}`}
        <span className="ml-2 rounded bg-[#E1F9EB] px-2 py-0.5 text-xs font-bold text-[#0A8A66]">
          {cfg.label}
        </span>
      </h3>

      {editing && (
        <p className="mt-1 text-xs text-[#5B6478]">
          Players who joined are notified when you save.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]"
        >
          {error}
        </p>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="text-sm font-semibold text-[#1F2437]">
            Game title
          </span>
          <input
            value={f.title}
            onChange={set("title")}
            required
            placeholder="Sunday session"
            className={input}
          />
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">
            Venue
          </span>

          <select
            value={f.venue_id}
            onChange={(e) => {
              const id = e.target.value;
              const v = venues.find((x) => String(x.id) === id);

              setF((s) => ({
                ...s,
                venue_id: id,
                venue: v ? v.name : s.venue_id ? "" : s.venue,
              }));
            }}
            className={input}
          >
            <option value="">Other (type it below)</option>

            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.city}
              </option>
            ))}
          </select>

          {!f.venue_id && (
            <input
              value={f.venue}
              onChange={set("venue")}
              placeholder="Type a venue name"
              className={input}
            />
          )}
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">
            Date and time
          </span>
          <input
            type="datetime-local"
            value={f.starts}
            onChange={set("starts")}
            required
            className={input}
          />
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">
            Duration (hours)
          </span>
          <input
            type="number"
            min="1"
            max="12"
            value={f.duration_hours}
            onChange={set("duration_hours")}
            className={input}
          />
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">
            Slots
          </span>
          <input
            type="number"
            min="2"
            max="100"
            value={f.slots}
            onChange={set("slots")}
            required
            className={input}
          />
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">
            Players per side
          </span>
          <select
            value={f.team_size}
            onChange={set("team_size")}
            className={input}
          >
            {cfg.teamSizes.map((n) => (
              <option key={n} value={n}>
                {teamLabel(n)}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">
            Game format
          </span>
          <select
            value={f.format}
            onChange={set("format")}
            className={input}
          >
            {cfg.formats.map((k) => (
              <option key={k} value={k}>
                {FORMAT_LABELS[k] || k}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">
            Fee per player (₱)
          </span>
          <input
            type="number"
            min="0"
            step="10"
            value={f.fee}
            onChange={set("fee")}
            required
            className={input}
          />
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">
            Skill level
          </span>
          <select
            value={f.level}
            onChange={set("level")}
            className={`${input} capitalize`}
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>

        <label className="block sm:col-span-2">
          <span className="text-sm font-semibold text-[#1F2437]">
            Notes (optional)
          </span>
          <input
            value={f.notes}
            onChange={set("notes")}
            placeholder="Anything players should bring or know"
            className={input}
          />
        </label>
      </div>

      {/* Payment mode */}
      <div className="mt-4">
        <p className="text-sm font-semibold text-[#1F2437]">
          How do players pay?
        </p>

        {!paid ? (
          <p className="mt-1 text-sm text-[#5B6478]">
            This game is free, so players join instantly.
          </p>
        ) : (
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {MODES.map((m) => (
              <button
                type="button"
                key={m.key}
                onClick={() =>
                  setF((v) => ({ ...v, payment_mode: m.key }))
                }
                className={`rounded-xl border-2 p-3 text-left ${
                  f.payment_mode === m.key
                    ? "border-[#3B3BDB] bg-white"
                    : "border-[#D7E4F7] bg-white/60 hover:border-[#B9C4DC]"
                }`}
              >
                <p className="font-black text-[#1F2437]">{m.title}</p>
                <p className="mt-1 text-xs text-[#5B6478]">{m.text}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      {online && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-semibold text-[#1F2437]">
              Payment method
            </span>
            <select
              value={f.payment_method}
              onChange={set("payment_method")}
              className={input}
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-[#1F2437]">
              Account number / details
            </span>
            <input
              value={f.payment_account}
              onChange={set("payment_account")}
              placeholder="09XX XXX XXXX"
              className={input}
            />
          </label>
        </div>
      )}

      <div className="mt-4 flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50"
        >
          {busy ? "Saving..." : editing ? "Save changes" : "Publish game"}
        </button>

        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-[#D7E4F7] px-4 py-2 text-sm font-bold text-[#1F2437] hover:bg-white"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}