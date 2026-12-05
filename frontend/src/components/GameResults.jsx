import { useCallback, useEffect, useState } from "react";
import { Face } from "./Face";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const card = "rounded-2xl border border-[#D7E4F7] bg-white p-5";
const input =
  "mt-1 w-full rounded-xl border border-[#D7E4F7] bg-white px-3 py-2 text-sm text-[#1F2437] outline-none focus:border-[#34D974]";

function Stars({ value, onChange, size = 26 }) {
  return (
    <div className="flex gap-0.5" role={onChange ? "radiogroup" : undefined}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          type="button"
          key={n}
          onClick={() => onChange?.(n)}
          disabled={!onChange}
          aria-label={`${n} star${n === 1 ? "" : "s"}`}
          className={`transition ${n <= value ? "text-[#F5B300]" : "text-[#D7E4F7]"} ${onChange ? "hover:scale-110" : ""}`}
          style={{ fontSize: size, lineHeight: 1 }}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export default function GameResults({ gameId }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Rating form
  const [session, setSession] = useState(0);
  const [comment, setComment] = useState("");
  const [peer, setPeer] = useState({});
  // Attendance
  const [att, setAtt] = useState({});
  // New match
  const [showMatch, setShowMatch] = useState(false);
  const [teams, setTeams] = useState({});
  const [court, setCourt] = useState("");
  const [scoreA, setScoreA] = useState("");
  const [scoreB, setScoreB] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await api.results(gameId);
      setData(d);
      setSession(d.my_rating?.session_rating || 0);
      setComment(d.my_rating?.comment || "");
      setPeer(d.my_rating?.players || {});
      setAtt(Object.fromEntries(d.players.map((p) => [p.id, p.attended ?? null])));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [gameId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const run = async (fn, message) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
      if (message) setNotice(message);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return (
      <section className={card}>
        {error ? (
          <p role="alert" className="text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        ) : (
          <p className="text-sm text-[#5B6478]">Loading results...</p>
        )}
      </section>
    );
  }

  if (!data.started) {
    return (
      <section className={card}>
        <p className="text-sm text-[#5B6478]">Results, attendance and ratings open once the game starts.</p>
      </section>
    );
  }

  const manage = data.can_manage;
  const others = data.players.filter((p) => p.id !== user?.id);
  const nameOf = (id) => data.players.find((p) => p.id === id)?.name || "";
  const teamA = Object.keys(teams).filter((k) => teams[k] === "A").map(Number);
  const teamB = Object.keys(teams).filter((k) => teams[k] === "B").map(Number);

  const saveRating = () =>
    run(() => api.rateGame(gameId, { session_rating: session, comment, players: peer }), "Thanks for rating!");

  const saveAttendance = () => run(() => api.saveAttendance(gameId, att), "Attendance saved.");

  const saveMatch = async () => {
    const ok = await run(
      () =>
        api.addMatch(gameId, {
          court,
          team_a: teamA,
          team_b: teamB,
          team_a_score: Number(scoreA),
          team_b_score: Number(scoreB),
        }),
      "Match saved."
    );
    if (ok) {
      setTeams({});
      setScoreA("");
      setScoreB("");
      setShowMatch(false);
    }
  };

  const removeMatch = (m) => {
    if (!window.confirm(`Delete round ${m.round_no}?`)) return;
    run(() => api.deleteMatch(gameId, m.id), "Match deleted.");
  };

  return (
    <>
      {error && (
        <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
          {error}
        </p>
      )}
      {notice && <p className="rounded-xl bg-[#E1F9EB] px-4 py-3 text-sm font-semibold text-[#0A8A66]">{notice}</p>}

      {/* Summary */}
      <section className={`${card} flex flex-wrap items-center gap-4`}>
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[#5B6478]">Session rating</p>
          {data.session_count ? (
            <div className="mt-1 flex items-center gap-2">
              <Stars value={Math.round(data.session_avg)} size={22} />
              <span className="font-black text-[#1F2437]">{data.session_avg.toFixed(1)}</span>
              <span className="text-sm text-[#5B6478]">
                ({data.session_count} rating{data.session_count === 1 ? "" : "s"})
              </span>
            </div>
          ) : (
            <p className="mt-1 text-sm text-[#5B6478]">No ratings yet.</p>
          )}
        </div>
        <div className="ml-auto text-right">
          <p className="text-xs font-bold uppercase tracking-wide text-[#5B6478]">Matches</p>
          <p className="text-2xl font-black text-[#1F2437]">{data.matches.length}</p>
        </div>
      </section>

      {/* Rate the game */}
      {data.can_rate && (
        <section className={card}>
          <h2 className="text-lg font-black text-[#1F2437]">{data.my_rating ? "Your rating" : "Rate this game"}</h2>
          <p className="mt-1 text-sm text-[#5B6478]">How was the session?</p>
          <div className="mt-2">
            <Stars value={session} onChange={setSession} />
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Optional: what went well, what could be better"
            className={`${input} mt-3`}
          />

          {others.length > 0 && (
            <>
              <p className="mt-5 text-sm font-semibold text-[#1F2437]">
                Rate your teammates <span className="font-normal text-[#5B6478]">(optional)</span>
              </p>
              <ul className="mt-2 divide-y divide-[#E3ECF8]">
                {others.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2">
                    <Face name={p.name} src={p.avatar_url} size={36} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#1F2437]">{p.name}</span>
                    <Stars value={peer[p.id] || 0} onChange={(n) => setPeer((v) => ({ ...v, [p.id]: n }))} size={20} />
                  </li>
                ))}
              </ul>
            </>
          )}

          <button
            onClick={saveRating}
            disabled={busy || !session}
            className="mt-4 rounded-xl bg-[#3B3BDB] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50"
          >
            {data.my_rating ? "Update rating" : "Submit rating"}
          </button>
          <p className="mt-2 text-xs text-[#8A94AB]">
            Teammate ratings are private. Only averages appear on profiles and the leaderboard.
          </p>
        </section>
      )}

      {/* Attendance (host) */}
      {manage && data.players.length > 0 && (
        <section className={card}>
          <h2 className="text-lg font-black text-[#1F2437]">Attendance</h2>
          <p className="mt-1 text-sm text-[#5B6478]">
            Mark who showed up. Absent players don't count toward games played and can't rate.
          </p>
          <ul className="mt-3 divide-y divide-[#E3ECF8]">
            {data.players.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <Face name={p.name} src={p.avatar_url} size={36} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#1F2437]">{p.name}</span>
                <div className="flex overflow-hidden rounded-lg border border-[#D7E4F7] text-xs font-bold">
                  {[
                    [true, "Present"],
                    [false, "Absent"],
                  ].map(([v, label]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setAtt((a) => ({ ...a, [p.id]: a[p.id] === v ? null : v }))}
                      className={`px-3 py-1.5 ${
                        att[p.id] === v
                          ? v
                            ? "bg-[#34D974] text-[#1F2437]"
                            : "bg-[#E0562B] text-white"
                          : "bg-white text-[#5B6478] hover:bg-[#F0F6FE]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => setAtt(Object.fromEntries(data.players.map((p) => [p.id, true])))}
              className="rounded-xl border border-[#D7E4F7] px-4 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#F0F6FE]"
            >
              Mark all present
            </button>
            <button
              onClick={saveAttendance}
              disabled={busy}
              className="rounded-xl bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50"
            >
              Save attendance
            </button>
          </div>
        </section>
      )}

      {/* Match results */}
      <section className={card}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-black text-[#1F2437]">Match results</h2>
          {manage && !showMatch && (
            <button
              onClick={() => setShowMatch(true)}
              className="rounded-xl bg-[#34D974] px-4 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#2BC166]"
            >
              + Add match
            </button>
          )}
        </div>

        {manage && showMatch && (
          <div className="mt-4 rounded-xl border border-[#D7E4F7] bg-[#F0F6FE] p-4">
            <p className="text-sm font-semibold text-[#1F2437]">Put each player on Team A or Team B</p>
            <ul className="mt-2 space-y-1.5">
              {data.players.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <Face name={p.name} src={p.avatar_url} size={28} />
                  <span className="min-w-0 flex-1 truncate text-sm text-[#1F2437]">{p.name}</span>
                  <div className="flex overflow-hidden rounded-lg border border-[#D7E4F7] bg-white text-xs font-bold">
                    {["A", "B"].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTeams((s) => ({ ...s, [p.id]: s[p.id] === t ? undefined : t }))}
                        className={`w-9 py-1.5 ${
                          teams[p.id] === t
                            ? t === "A"
                              ? "bg-[#3B3BDB] text-white"
                              : "bg-[#E0562B] text-white"
                            : "text-[#5B6478] hover:bg-[#F0F6FE]"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-[#3B3BDB]">Team A score</span>
                <input type="number" min="0" max="99" value={scoreA} onChange={(e) => setScoreA(e.target.value)} className={input} />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[#E0562B]">Team B score</span>
                <input type="number" min="0" max="99" value={scoreB} onChange={(e) => setScoreB(e.target.value)} className={input} />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[#1F2437]">Court (optional)</span>
                <input value={court} onChange={(e) => setCourt(e.target.value)} placeholder="Court 1" className={input} />
              </label>
            </div>

            <p className="mt-3 text-sm text-[#5B6478]">
              <span className="font-semibold text-[#3B3BDB]">{teamA.map(nameOf).join(" & ") || "Team A"}</span> vs{" "}
              <span className="font-semibold text-[#E0562B]">{teamB.map(nameOf).join(" & ") || "Team B"}</span>
            </p>

            <div className="mt-3 flex gap-2">
              <button
                onClick={saveMatch}
                disabled={busy || !teamA.length || !teamB.length || scoreA === "" || scoreB === ""}
                className="rounded-xl bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50"
              >
                Save match
              </button>
              <button
                onClick={() => setShowMatch(false)}
                className="rounded-xl border border-[#D7E4F7] bg-white px-4 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#F0F6FE]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {data.matches.length === 0 ? (
          <p className="mt-3 text-sm text-[#5B6478]">
            {manage ? "No matches recorded yet. Add each round's teams and score." : "No match results yet."}
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {data.matches.map((m) => {
              const aWon = m.team_a_score > m.team_b_score;
              const bWon = m.team_b_score > m.team_a_score;
              return (
                <li key={m.id} className="rounded-xl border border-[#E3ECF8] p-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#5B6478]">
                    <span>
                      Round {m.round_no}
                      {m.court ? ` · ${m.court}` : ""}
                    </span>
                    {manage && (
                      <button onClick={() => removeMatch(m)} disabled={busy} className="text-[#E0562B] hover:underline">
                        Delete
                      </button>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                    <p className={`text-sm ${aWon ? "font-black text-[#0A8A66]" : "text-[#1F2437]"}`}>
                      {m.team_a.map((p) => p.name).join(" & ")}
                    </p>
                    <p className="text-lg font-black tabular-nums text-[#1F2437]">
                      {m.team_a_score} - {m.team_b_score}
                    </p>
                    <p className={`text-right text-sm ${bWon ? "font-black text-[#0A8A66]" : "text-[#1F2437]"}`}>
                      {m.team_b.map((p) => p.name).join(" & ")}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}