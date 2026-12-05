import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { Face } from "../components/Face";

const card = "rounded-2xl border border-[#D7E4F7] bg-white p-5";
const field =
  "rounded-xl border border-[#D7E4F7] bg-white px-3 py-2 text-sm text-[#1F2437] outline-none focus:border-[#34D974]";
const btn = {
  blue: "rounded-xl bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50",
  small:
    "rounded-lg border border-[#D7E4F7] bg-white px-3 py-1.5 text-xs font-bold text-[#1F2437] hover:bg-[#F0F6FE] disabled:opacity-50",
  danger:
    "rounded-lg border border-[#E0562B] bg-white px-3 py-1.5 text-xs font-bold text-[#E0562B] hover:bg-[#FDE2DC] disabled:opacity-50",
};

const TABS = [
  ["overview", "Overview"],
  ["users", "Users"],
  ["clubs", "Clubs"],
  ["venues", "Venues"],
  ["reports", "Reports"],
];

const date = (v) =>
  v ? new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";

// Loads data and lets a tab reload it after an action
function useData(fetcher, deps) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await fetcher());
      setError("");
    } catch (e) {
      setError(e.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    load();
  }, [load]);

  return { data, error, setError, load };
}

// Runs an admin action, then reloads the list
function useAction(load, setError) {
  const [busy, setBusy] = useState(false);
  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="mb-3 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
      {message}
    </p>
  );
}

function Chip({ children, tone = "gray" }) {
  const tones = {
    gray: "bg-[#E3ECF8] text-[#1F2437]",
    green: "bg-[#D9F7E6] text-[#0A8A66]",
    blue: "bg-[#E8E8FB] text-[#3B3BDB]",
    red: "bg-[#FDE2DC] text-[#8A2F10]",
  };
  return <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${tones[tone]}`}>{children}</span>;
}

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-[#D7E4F7] bg-white p-4">
      <p className="text-3xl font-black text-[#1F2437]">{value}</p>
      <p className="text-xs font-bold uppercase tracking-wide text-[#5B6478]">{label}</p>
      {hint && <p className="mt-1 text-xs text-[#8A94AB]">{hint}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Overview
function Overview() {
  const { data, error } = useData(() => api.adminStats(), []);

  if (!data) {
    return error ? <ErrorBox message={error} /> : <p className="text-[#5B6478]">Loading...</p>;
  }

  return (
    <>
      <ErrorBox message={error} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total players" value={data.users.players} hint={`${data.users.admins} admin(s)`} />
        <Stat label="Clubs" value={data.clubs.total} hint={`${data.clubs.active} active in the last 30 days`} />
        <Stat label="Sessions held" value={data.games.held} hint={`${data.games.total} games created`} />
        <Stat label="Open reports" value={data.open_reports} hint="Waiting for review" />
        <Stat label="Matches played" value={data.matches} />
        <Stat label="Venues" value={data.venues} />
        <Stat label="Posts" value={data.posts} />
        <Stat label="Suspended users" value={data.users.suspended} hint={`${data.games.cancelled} cancelled games`} />
      </div>
    </>
  );
}

// ------------------------------------------------------------------- Users
function UsersTab() {
  const { user: me } = useAuth();
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const { data, error, setError, load } = useData(() => api.adminUsers(applied), [applied]);
  const { busy, run } = useAction(load, setError);

  const remove = (u) => {
    if (!window.confirm(`Delete ${u.name}? This cannot be undone.`)) return;
    run(() => api.adminDeleteUser(u.id));
  };

  return (
    <section className={card}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && setApplied(q.trim())}
          placeholder="Search by name or email"
          className={`${field} w-full max-w-xs`}
        />
        <button onClick={() => setApplied(q.trim())} className={btn.blue}>
          Search
        </button>
        {applied && (
          <button
            onClick={() => {
              setQ("");
              setApplied("");
            }}
            className={btn.small}
          >
            Clear
          </button>
        )}
      </div>

      <ErrorBox message={error} />

      {!data ? (
        <p className="text-sm text-[#5B6478]">Loading...</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-[#5B6478]">No users found.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-bold uppercase tracking-wide text-[#8A94AB]">
                <th className="pb-2">User</th>
                <th className="pb-2">Role</th>
                <th className="pb-2">Level</th>
                <th className="pb-2 text-center">Clubs</th>
                <th className="pb-2 text-center">Games</th>
                <th className="pb-2">Joined</th>
                <th className="pb-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.map((u) => {
                const self = u.id === me?.id;
                return (
                  <tr key={u.id} className="border-t border-[#E3ECF8]">
                    <td className="py-2 pr-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <Face name={u.name} src={u.avatar_url} size={32} />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#1F2437]">
                            {u.name} {self && <span className="text-xs font-semibold text-[#0A8A66]">(you)</span>}
                          </p>
                          <p className="truncate text-xs text-[#5B6478]">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="pr-3">
                      <div className="flex flex-wrap gap-1">
                        <Chip tone={u.role === "admin" ? "blue" : "gray"}>{u.role}</Chip>
                        {u.suspended && <Chip tone="red">suspended</Chip>}
                      </div>
                    </td>
                    <td className="pr-3 capitalize text-[#5B6478]">{u.level}</td>
                    <td className="text-center text-[#1F2437]">{u.clubs}</td>
                    <td className="text-center text-[#1F2437]">{u.games}</td>
                    <td className="pr-3 text-[#5B6478]">{date(u.created_at)}</td>
                    <td className="py-2">
                      {self ? (
                        <p className="text-right text-xs text-[#8A94AB]">This is you</p>
                      ) : (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            disabled={busy}
                            onClick={() =>
                              run(() => api.adminUpdateUser(u.id, { role: u.role === "admin" ? "player" : "admin" }))
                            }
                            className={btn.small}
                          >
                            {u.role === "admin" ? "Make player" : "Make admin"}
                          </button>
                          <button
                            disabled={busy}
                            onClick={() => run(() => api.adminUpdateUser(u.id, { suspended: !u.suspended }))}
                            className={btn.small}
                          >
                            {u.suspended ? "Unsuspend" : "Suspend"}
                          </button>
                          <button disabled={busy} onClick={() => remove(u)} className={btn.danger}>
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------- Clubs
function ClubsTab() {
  const { data, error, setError, load } = useData(() => api.adminClubs(), []);
  const { busy, run } = useAction(load, setError);

  const remove = (c) => {
    if (!window.confirm(`Delete the club "${c.name}"? This cannot be undone.`)) return;
    run(() => api.adminDeleteClub(c.id));
  };

  return (
    <section className={card}>
      <ErrorBox message={error} />
      {!data ? (
        <p className="text-sm text-[#5B6478]">Loading...</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-[#5B6478]">No clubs yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-bold uppercase tracking-wide text-[#8A94AB]">
                <th className="pb-2">Club</th>
                <th className="pb-2">Sport</th>
                <th className="pb-2">Owner</th>
                <th className="pb-2 text-center">Members</th>
                <th className="pb-2 text-center">Games</th>
                <th className="pb-2">Created</th>
                <th className="pb-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id} className="border-t border-[#E3ECF8]">
                  <td className="py-2 pr-3">
                    <p className="font-bold text-[#1F2437]">{c.name}</p>
                    <p className="text-xs text-[#5B6478]">{c.location}</p>
                  </td>
                  <td className="pr-3">
                    <Chip tone="green">{c.sport}</Chip>
                  </td>
                  <td className="pr-3 text-[#1F2437]">{c.owner_name}</td>
                  <td className="text-center text-[#1F2437]">{c.members}</td>
                  <td className="text-center text-[#1F2437]">{c.games}</td>
                  <td className="pr-3 text-[#5B6478]">{date(c.created_at)}</td>
                  <td className="py-2 text-right">
                    <button disabled={busy} onClick={() => remove(c)} className={btn.danger}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ Venues
function VenuesTab() {
  const { data, error, setError, load } = useData(() => api.adminVenues(), []);
  const { busy, run } = useAction(load, setError);

  const remove = (v) => {
    if (!window.confirm(`Delete the venue "${v.name}"? This cannot be undone.`)) return;
    run(() => api.adminDeleteVenue(v.id));
  };

  return (
    <section className={card}>
      <p className="mb-3 text-xs text-[#8A94AB]">To edit a venue's details, open it from the Venues page.</p>
      <ErrorBox message={error} />
      {!data ? (
        <p className="text-sm text-[#5B6478]">Loading...</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-[#5B6478]">No venues yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-bold uppercase tracking-wide text-[#8A94AB]">
                <th className="pb-2">Venue</th>
                <th className="pb-2">Sports</th>
                <th className="pb-2 text-center">Courts</th>
                <th className="pb-2">Rate / hr</th>
                <th className="pb-2 text-center">Games</th>
                <th className="pb-2">Added by</th>
                <th className="pb-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.map((v) => (
                <tr key={v.id} className="border-t border-[#E3ECF8]">
                  <td className="py-2 pr-3">
                    <p className="font-bold text-[#1F2437]">{v.name}</p>
                    <p className="text-xs text-[#5B6478]">
                      {v.address}, {v.city}
                    </p>
                  </td>
                  <td className="pr-3 text-[#5B6478]">{v.sports}</td>
                  <td className="text-center text-[#1F2437]">{v.courts ?? "-"}</td>
                  <td className="pr-3 text-[#1F2437]">{v.rate_per_hour === null ? "-" : `₱${v.rate_per_hour}`}</td>
                  <td className="text-center text-[#1F2437]">{v.games}</td>
                  <td className="pr-3 text-[#5B6478]">{v.created_by_name || "-"}</td>
                  <td className="py-2 text-right">
                    <button disabled={busy} onClick={() => remove(v)} className={btn.danger}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ----------------------------------------------------------------- Reports
function ReportsTab() {
  const [status, setStatus] = useState("open");
  const { data, error, setError, load } = useData(() => api.adminReports(status), [status]);
  const { busy, run } = useAction(load, setError);

  const removeContent = (r) => {
    if (!window.confirm(`Delete this ${r.target_type}? This cannot be undone.`)) return;
    run(() => api.removeReported(r.id));
  };

  return (
    <section className={card}>
      <div className="mb-4 flex gap-2">
        {["open", "resolved", "dismissed"].map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`rounded-full px-4 py-1.5 text-sm font-bold capitalize ${
              status === s ? "bg-[#1F2437] text-white" : "bg-[#F0F6FE] text-[#5B6478] hover:bg-[#E3ECF8]"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <ErrorBox message={error} />

      {!data ? (
        <p className="text-sm text-[#5B6478]">Loading...</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-[#5B6478]">No {status} reports.</p>
      ) : (
        <ul className="space-y-3">
          {data.map((r) => (
            <li key={r.id} className="rounded-xl border border-[#E3ECF8] p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Chip tone="blue">{r.target_type}</Chip>
                <span className="text-[#5B6478]">
                  Reported by <strong className="text-[#1F2437]">{r.reporter_name}</strong> on {date(r.created_at)}
                </span>
              </div>
              <p className="mt-2 text-sm text-[#1F2437]">
                <span className="font-bold">Reason:</span> {r.reason}
              </p>
              <div className="mt-2 rounded-lg bg-[#F0F6FE] p-3 text-sm text-[#1F2437]">
                {r.content_missing ? (
                  <span className="italic text-[#8A94AB]">This content was already deleted.</span>
                ) : (
                  <>
                    <p className="mb-1 text-xs font-bold text-[#5B6478]">By {r.author_name}</p>
                    <p className="whitespace-pre-line break-words">{r.preview}</p>
                  </>
                )}
              </div>
              {r.status === "open" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button disabled={busy} onClick={() => run(() => api.dismissReport(r.id))} className={btn.small}>
                    Dismiss (keep content)
                  </button>
                  {!r.content_missing && (
                    <button disabled={busy} onClick={() => removeContent(r)} className={btn.danger}>
                      Delete content
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// -------------------------------------------------------------------- Page
export default function AdminPage() {
  const [tab, setTab] = useState("overview");

  return (
    <main className="min-h-screen bg-[#F0F6FE] pb-16">
      <section className="bg-[#34D974] px-4 py-8 text-center">
        <h1 className="text-3xl font-black uppercase text-[#1F2437]">Admin</h1>
        <p className="text-sm text-[#1F2437]/70">Manage users, clubs, venues and reports</p>
      </section>

      <div className="mx-auto max-w-5xl space-y-5 px-4 pt-5">
        <div className="flex gap-2 overflow-x-auto rounded-2xl border border-[#D7E4F7] bg-white p-2 shadow-sm">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex-1 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold ${
                tab === key ? "bg-[#1F2437] text-white" : "text-[#5B6478] hover:bg-[#F0F6FE]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "overview" && <Overview />}
        {tab === "users" && <UsersTab />}
        {tab === "clubs" && <ClubsTab />}
        {tab === "venues" && <VenuesTab />}
        {tab === "reports" && <ReportsTab />}
      </div>
    </main>
  );
}