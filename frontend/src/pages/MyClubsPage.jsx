import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "../components/Placeholders";
import { Face } from "../components/Face";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import ImagePicker from "../components/ImagePicker";
import GameForm from "../components/GameForm";
import { SPORT_NAMES } from "../data/sports";

const sports = SPORT_NAMES;

const input =
  "mt-1 w-full rounded-xl border border-[#D7E4F7] bg-white px-4 py-2.5 text-sm outline-none focus:border-[#34D974]";
const btnBlue = "rounded-xl bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50";
const btnGreen = "rounded-xl bg-[#34D974] px-4 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#2BC166] disabled:opacity-50";
const btnLine = "rounded-xl border border-[#D7E4F7] px-4 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#F0F6FE]";

function ClubForm({ initial, editing, onSave, onCancel }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSave(form);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mb-6 rounded-2xl border border-[#D7E4F7] bg-white p-5">
      <h2 className="text-lg font-black text-[#1F2437]">{editing ? "Edit club" : "Create a club"}</h2>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
          {error}
        </p>
      )}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">Club name</span>
          <input value={form.name} onChange={set("name")} required className={input} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">Sport</span>
          <select value={form.sport} onChange={set("sport")} className={input}>
            {sports.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-[#1F2437]">Location</span>
          <input value={form.location} onChange={set("location")} required placeholder="Quezon City" className={input} />
        </label>
        <div>
          <span className="text-sm font-semibold text-[#1F2437]">Club picture (optional)</span>
          <div className="mt-1">
            <ImagePicker
              label="Choose photo"
              value={form.image_url}
              onChange={(url) => setForm((f) => ({ ...f, image_url: url }))}
            />
          </div>
        </div>
        <label className="block sm:col-span-2">
          <span className="text-sm font-semibold text-[#1F2437]">Description</span>
          <textarea value={form.description} onChange={set("description")} rows={3} className={input} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-sm font-semibold text-[#1F2437]">Club rules (one per line)</span>
          <textarea value={form.rules} onChange={set("rules")} rows={3} className={input} />
        </label>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={busy} className={btnBlue}>
          {busy ? "Saving..." : editing ? "Save changes" : "Create club"}
        </button>
        <button type="button" onClick={onCancel} className={btnLine}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Members({ club, isOwner, onChanged, onError }) {
  const [list, setList] = useState(null);

  const load = useCallback(() => {
    api.clubMembers(club.id).then(setList).catch((e) => onError(e.message));
  }, [club.id, onError]);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (m) => {
    if (!window.confirm(`Remove ${m.name} from ${club.name}?`)) return;
    try {
      await api.removeMember(club.id, m.id);
      load();
      onChanged();
    } catch (e) {
      onError(e.message);
    }
  };

  if (!list) return <p className="mt-4 text-sm text-[#5B6478]">Loading members...</p>;

  return (
    <ul className="mt-4 divide-y divide-[#E3ECF8] rounded-xl border border-[#E3ECF8]">
      {list.map((m) => (
        <li key={m.id} className="flex items-center gap-3 px-3 py-2">
          <Face name={m.name} src={m.avatar_url} size={32} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#1F2437]">{m.name}</p>
            <p className="text-xs capitalize text-[#5B6478]">{m.level}</p>
          </div>
          {m.role === "owner" ? (
            <span className="rounded bg-[#1F2437] px-2 py-0.5 text-[10px] font-bold text-white">OWNER</span>
          ) : (
            isOwner && (
              <button onClick={() => remove(m)} className="text-xs font-semibold text-[#C2410C] hover:underline">
                Remove
              </button>
            )
          )}
        </li>
      ))}
    </ul>
  );
}

function ClubCard({ club, user, onChanged, onEdit, onError, onNotice }) {
  const [showMembers, setShowMembers] = useState(false);
  const [hosting, setHosting] = useState(false);
  const isOwner = club.owner_id === user.id;

  const run = async (fn, message) => {
    try {
      await fn();
      if (message) onNotice(message);
      await onChanged();
    } catch (e) {
      onError(e.message);
    }
  };

  const remove = () => {
    if (window.confirm(`Delete ${club.name}? Its members and games will be removed.`)) {
      run(() => api.deleteClub(club.id), "Club deleted.");
    }
  };

  return (
    <article className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
      <div className="flex items-center gap-3">
        <Link to={`/clubs/${club.id}`}>
          <Avatar kind="club" name={club.name} src={club.image_url || ""} size={56} />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/clubs/${club.id}`} className="block truncate font-bold text-[#1F2437] hover:underline">
            {club.name}
          </Link>
          <p className="truncate text-xs text-[#5B6478]">
            {club.sport} · {club.location} · {club.member_count} members
          </p>
        </div>
        {isOwner && (
          <span className="rounded bg-[#1F2437] px-2 py-0.5 text-[10px] font-bold text-white">OWNER</span>
        )}
      </div>

      {club.description && <p className="mt-3 line-clamp-2 text-sm text-[#5B6478]">{club.description}</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        {!club.is_member && (
          <button onClick={() => run(() => api.joinClub(club.id), `You joined ${club.name}.`)} className={btnGreen}>
            Join
          </button>
        )}
        {club.is_member && !isOwner && (
          <button onClick={() => run(() => api.leaveClub(club.id), `You left ${club.name}.`)} className={btnLine}>
            Leave
          </button>
        )}
        {club.is_member && (
          <button onClick={() => setShowMembers((v) => !v)} className={btnLine}>
            {showMembers ? "Hide members" : "Members"}
          </button>
        )}
        {isOwner && (
          <>
            <button onClick={() => setHosting((v) => !v)} className={btnBlue}>
              Host a game
            </button>
            <button onClick={() => onEdit(club)} className={btnLine}>
              Edit
            </button>
            <button onClick={remove} className={`${btnLine} text-[#C2410C]`}>
              Delete
            </button>
          </>
        )}
      </div>

      {hosting && (
        <GameForm
          club={club}
          onCancel={() => setHosting(false)}
          onDone={() => {
            setHosting(false);
            onNotice("Game published. Club members were notified.");
          }}
        />
      )}
      {showMembers && <Members club={club} isOwner={isOwner} onChanged={onChanged} onError={onError} />}
    </article>
  );
}

export default function MyClubsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState("mine");
  const [mine, setMine] = useState([]);
  const [all, setAll] = useState([]);
  const [q, setQ] = useState("");
  const [sport, setSport] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const [m, a] = await Promise.all([api.myClubs(), api.clubs()]);
      setMine(m);
      setAll(a);
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, user]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
    setTab("mine");
  };
  const openEdit = (club) => {
    setEditing(club);
    setFormOpen(true);
  };
  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const save = async (data) => {
    const body = { ...data, image_url: (data.image_url || "").trim() };
    if (editing) {
      await api.updateClub(editing.id, body);
      setNotice("Club updated.");
    } else {
      await api.createClub(body);
      setNotice("Club created. You are its owner.");
    }
    closeForm();
    await load();
  };

  const match = (c) =>
    (!sport || c.sport === sport) &&
    (!q.trim() || `${c.name} ${c.location} ${c.description || ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const discover = all.filter((c) => !c.is_member && match(c));

  const initial = editing
    ? {
        name: editing.name,
        sport: editing.sport,
        location: editing.location,
        description: editing.description || "",
        rules: editing.rules || "",
        image_url: editing.image_url || "",
      }
    : { name: "", sport: "Badminton", location: "", description: "", rules: "", image_url: "" };

  const card = (club) => (
    <ClubCard
      key={club.id}
      club={club}
      user={user}
      onChanged={load}
      onEdit={openEdit}
      onError={setError}
      onNotice={setNotice}
    />
  );

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <section className="bg-[#34D974] px-4 pt-8">
        <div className="mx-auto max-w-3xl pb-6 text-center">
          <h1 className="text-2xl font-black uppercase text-[#1F2437]">My Clubs</h1>
          <p className="mt-1 text-sm text-[#1F2437]/70">Join clubs, or start one for your group</p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 pb-24">
        <div className="flex flex-wrap items-center justify-between gap-2 py-4">
          <div className="flex gap-2">
            {[
              ["mine", `My clubs (${mine.length})`],
              ["discover", "Discover"],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`rounded-full px-5 py-2 text-sm font-bold ${
                  tab === key ? "bg-[#34D974] text-[#1F2437]" : "bg-white text-[#1F2437] hover:bg-[#E1F9EB]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button onClick={openCreate} className={btnBlue}>
            + Create club
          </button>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}
        {notice && (
          <p className="mb-4 rounded-xl bg-[#E1F9EB] px-4 py-3 text-sm font-semibold text-[#0A8A66]">{notice}</p>
        )}

        {formOpen && <ClubForm key={editing?.id || "new"} initial={initial} editing={!!editing} onSave={save} onCancel={closeForm} />}

        {loading && <p className="py-10 text-center text-[#5B6478]">Loading clubs...</p>}

        {!loading && tab === "mine" && (
          <div className="space-y-4">
            {mine.length === 0 && (
              <p className="rounded-2xl border border-[#D7E4F7] bg-white p-8 text-center text-[#5B6478]">
                You haven't joined a club yet. Create one, or find one in Discover.
              </p>
            )}
            {mine.map(card)}
          </div>
        )}

        {!loading && tab === "discover" && (
          <>
            <div className="mb-4 flex flex-wrap gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search clubs by name or location"
                aria-label="Search clubs"
                className="min-w-0 flex-1 rounded-xl border border-[#D7E4F7] bg-white px-4 py-2.5 text-sm outline-none focus:border-[#34D974]"
              />
              <select
                value={sport}
                onChange={(e) => setSport(e.target.value)}
                aria-label="Filter by sport"
                className="rounded-xl border border-[#D7E4F7] bg-white px-3 py-2.5 text-sm font-semibold text-[#1F2437]"
              >
                <option value="">All sports</option>
                {sports.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-4">
              {discover.length === 0 && (
                <p className="rounded-2xl border border-[#D7E4F7] bg-white p-8 text-center text-[#5B6478]">
                  No clubs to show.
                </p>
              )}
              {discover.map(card)}
            </div>
          </>
        )}
      </div>
    </main>
  );
}