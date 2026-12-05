import { useCallback, useEffect, useRef, useState } from "react";
import { Face } from "./Face";
import Icon from "./Icon";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { sportConfig } from "../data/sports";

const card = "rounded-2xl border border-[#D7E4F7] bg-white p-5";
const input =
  "w-full rounded-xl border border-[#D7E4F7] bg-white px-3 py-2 text-sm text-[#1F2437] outline-none focus:border-[#34D974]";
const btn = {
  blue: "rounded-xl bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50",
  green: "rounded-xl bg-[#34D974] px-4 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#2BC166] disabled:opacity-50",
  line: "rounded-xl border border-[#D7E4F7] bg-white px-4 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#F0F6FE] disabled:opacity-50",
};
const RATING_WORDS = ["", "Poor", "Fair", "Good", "Great", "Amazing"];
const MEDALS = ["bg-[#F5B300] text-[#1F2437]", "bg-[#C9D2E0] text-[#1F2437]", "bg-[#D9925B] text-white"];
const STATUS_STYLE = {
  Playing: "bg-[#D9F7E6] text-[#0A8A66]",
  "Up next": "bg-[#E8E8FB] text-[#3B3BDB]",
  Resting: "bg-[#F0F6FE] text-[#5B6478]",
  Absent: "bg-[#FDE2DC] text-[#8A2F10]",
};
const STATUS_ORDER = { Playing: 0, "Up next": 1, Resting: 2, Absent: 3 };

const clock = (v) => new Date(v).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const span = (ms) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
};
const first = (name) => (name || "").split(" ")[0];

// Singles / Doubles only make sense for racket sports
const RACKET = ["badminton", "pickleball", "tennis", "table tennis"];
const sideLabel = (n, sport = "") =>
  RACKET.includes(String(sport).toLowerCase()) && n <= 2
    ? n === 1
      ? "Singles"
      : "Doubles"
    : `${n} v ${n}`;

// Shows "1 - 0" or a draw as "½ - ½" for win/draw/loss sports
function scoreText(m, scoring) {
  if (scoring === "result") {
    if (m.team_a_score === m.team_b_score) return "½ - ½";
    return m.team_a_score > m.team_b_score ? "1 - 0" : "0 - 1";
  }
  return `${m.team_a_score} - ${m.team_b_score}`;
}

function useNow(every) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

function Stars({ value, onChange, size = 28 }) {
  return (
    <div className="flex gap-1">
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

function SectionTitle({ icon, title, count, right }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-base font-black text-[#1F2437]">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#E1F9EB] text-[#0A8A66]">
          <Icon name={icon} size={16} />
        </span>
        {title}
        {count != null && <span className="text-sm font-semibold text-[#8A94AB]">({count})</span>}
      </h3>
      {right}
    </div>
  );
}

function Team({ players, won, right }) {
  const names =
    players.length <= 2
      ? players.map((p) => first(p.name)).join(" & ")
      : `${first(players[0].name)}, ${first(players[1].name)} +${players.length - 2}`;

  return (
    <div className={`flex min-w-0 items-center gap-2 ${right ? "flex-row-reverse text-right" : ""}`}>
      <div className={`flex shrink-0 -space-x-2 ${right ? "flex-row-reverse space-x-reverse" : ""}`}>
        {players.slice(0, 3).map((p) => (
          <span key={p.id} className="rounded-full ring-2 ring-white">
            <Face name={p.name} src={p.avatar_url} size={28} />
          </span>
        ))}
      </div>
      <p className={`min-w-0 truncate text-sm ${won ? "font-black text-[#0A8A66]" : "font-semibold text-[#1F2437]"}`}>
        {names}
      </p>
    </div>
  );
}

function MatchRow({ m, scoring, onRemove }) {
  const aWon = m.team_a_score > m.team_b_score;
  const bWon = m.team_b_score > m.team_a_score;
  return (
    <li className="rounded-xl border border-[#E3ECF8] p-3">
      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-[#8A94AB]">
        <span>
          Match {m.round_no}
          {m.court ? ` · ${m.court}` : ""}
        </span>
        {onRemove && (
          <button onClick={() => onRemove(m)} className="normal-case text-[#E0562B] hover:underline">
            Delete
          </button>
        )}
      </div>
      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Team players={m.team_a} won={aWon} />
        <div className="rounded-lg bg-[#1F2437] px-3 py-1 text-center text-lg font-black tabular-nums text-white">
          {scoreText(m, scoring)}
        </div>
        <Team players={m.team_b} won={bWon} right />
      </div>
    </li>
  );
}

function TeamPicker({ players, teams, setTeams }) {
  return (
    <ul className="space-y-1.5">
      {players.map((p) => (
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
  );
}

// points: two number boxes, sets: sets won, result: win / draw / loss buttons
function ScoreInputs({ value, onChange, scoring, labels }) {
  if (scoring === "result") {
    const options = [
      [labels?.[0] || "A wins", "1", "0", "bg-[#3B3BDB] text-white"],
      [labels?.[1] || "Draw", "1", "1", "bg-[#1F2437] text-white"],
      [labels?.[2] || "B wins", "0", "1", "bg-[#E0562B] text-white"],
    ];
    return (
      <div className="flex overflow-hidden rounded-xl border border-[#D7E4F7] text-xs font-bold">
        {options.map(([label, a, b, on]) => {
          const active = value.a === a && value.b === b;
          return (
            <button
              type="button"
              key={label}
              onClick={() => onChange({ a, b })}
              className={`px-3 py-2 ${active ? on : "bg-white text-[#5B6478] hover:bg-[#F0F6FE]"}`}
            >
              {label}
            </button>
          );
        })}
      </div>
    );
  }

  const sets = scoring === "sets";
  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        min="0"
        max={sets ? 5 : 300}
        value={value.a}
        onChange={(e) => onChange({ ...value, a: e.target.value })}
        aria-label={sets ? "Sets won by team A" : "Team A score"}
        className={`${input} w-16 text-center font-black`}
      />
      <span className="font-black text-[#8A94AB]">-</span>
      <input
        type="number"
        min="0"
        max={sets ? 5 : 300}
        value={value.b}
        onChange={(e) => onChange({ ...value, b: e.target.value })}
        aria-label={sets ? "Sets won by team B" : "Team B score"}
        className={`${input} w-16 text-center font-black`}
      />
      {sets && <span className="text-[11px] font-semibold text-[#8A94AB]">sets won</span>}
    </div>
  );
}

export default function GameSession({
  gameId,
  onEnded,
  sport,
  scoring = "points",
  teamSize = 2,
  unit = "Court",
}) {
  const { user } = useAuth();
  const cfg = sportConfig(sport);
  const now = useNow(30000);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Rating form (filled once, so live refreshes don't wipe what you typed)
  const ratingLoaded = useRef(false);
  const [session, setSession] = useState(0);
  const [comment, setComment] = useState("");
  const [peer, setPeer] = useState({});

  // Host controls
  const [format, setFormat] = useState(cfg.teamSizes.includes(teamSize) ? teamSize : cfg.teamSizes[0]);
  const [court, setCourt] = useState(`${unit} 1`);
  const [picking, setPicking] = useState(false);
  const [teams, setTeams] = useState({});
  const [scores, setScores] = useState({});
  const [newScore, setNewScore] = useState({ a: "", b: "" });

  const load = useCallback(async () => {
    try {
      const d = await api.results(gameId);
      setData(d);
      if (!ratingLoaded.current) {
        ratingLoaded.current = true;
        setSession(d.my_rating?.session_rating || 0);
        setComment(d.my_rating?.comment || "");
        setPeer(d.my_rating?.players || {});
      }
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [gameId]);

  useEffect(() => {
    load();
  }, [load]);

  // FIX: keep the board fresh for everyone while the game is upcoming,
  // waiting for the host, or live. Participants no longer need to reload
  // when the host starts the session.
  useEffect(() => {
    if (!["upcoming", "waiting", "live"].includes(data?.phase)) return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [data?.phase, load]);

  // The session runs out while the page is open
  useEffect(() => {
    if (data?.phase === "live" && now >= new Date(data.ends_at).getTime()) load();
  }, [now, data, load]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 3000);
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
          <p className="text-sm text-[#5B6478]">Loading session...</p>
        )}
      </section>
    );
  }

  // Not started yet: upcoming, waiting for the host, or cancelled
  if (["upcoming", "waiting", "cancelled"].includes(data.phase)) {
    return (
      <section className={card}>
        {error && (
          <p role="alert" className="mb-3 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}
        <p className="text-sm text-[#5B6478]">
          {data.phase === "cancelled"
            ? "This game was cancelled."
            : data.phase === "waiting"
              ? data.can_manage
                ? "The scheduled time has arrived. Start the session when everyone is ready."
                : "Waiting for the host to start the session."
              : "The live session opens when the host starts it."}
        </p>
        {data.phase === "waiting" && data.can_manage && (
          <button
            onClick={async () => {
              if (await run(() => api.startSession(gameId), "Session started.")) onEnded?.();
            }}
            disabled={busy}
            className={`${btn.green} mt-3`}
          >
            Start session
          </button>
        )}
      </section>
    );
  }

  // ---------- Shared data ----------
  const manage = data.can_manage;
  const done = data.matches.filter((m) => m.status === "done");
  const playing = data.matches.filter((m) => m.status === "playing");
  const queued = data.matches.filter((m) => m.status === "queued");
  const present = data.players.filter((p) => p.attended !== false);
  const busyIds = new Set([...playing, ...queued].flatMap((m) => [...m.team_a, ...m.team_b].map((p) => p.id)));
  const inMatch = (m, id) => [...m.team_a, ...m.team_b].some((p) => p.id === id);
  const isResult = scoring === "result";
  const unitLower = unit.toLowerCase();

  const stats = Object.fromEntries(data.players.map((p) => [p.id, { played: 0, wins: 0, losses: 0, draws: 0 }]));
  for (const m of done) {
    const aWon = m.team_a_score > m.team_b_score;
    const bWon = m.team_b_score > m.team_a_score;
    const tie = m.team_a_score === m.team_b_score;
    for (const p of m.team_a) {
      const s = stats[p.id];
      if (!s) continue;
      s.played++;
      if (aWon) s.wins++;
      if (bWon) s.losses++;
      if (tie) s.draws++;
    }
    for (const p of m.team_b) {
      const s = stats[p.id];
      if (!s) continue;
      s.played++;
      if (bWon) s.wins++;
      if (aWon) s.losses++;
      if (tie) s.draws++;
    }
  }

  // Chess counts a draw as half a win
  const pts = (p) => (isResult ? p.wins + p.draws / 2 : p.wins);
  const standings = present
    .map((p) => ({ ...p, ...stats[p.id] }))
    .sort((x, y) => pts(y) - pts(x) || pts(y) / (y.played || 1) - pts(x) / (x.played || 1) || y.played - x.played);
  const record = (s) => `${s.wins}W${isResult ? ` ${s.draws}D` : ""} ${s.losses}L`;

  const teamA = Object.keys(teams).filter((k) => teams[k] === "A").map(Number);
  const teamB = Object.keys(teams).filter((k) => teams[k] === "B").map(Number);

  const statusOf = (p) => {
    if (p.attended === false) return "Absent";
    if (playing.some((m) => inMatch(m, p.id))) return "Playing";
    if (queued.some((m) => inMatch(m, p.id))) return "Up next";
    return "Resting";
  };

  // ---------- Actions ----------
  const resetPicker = () => {
    setTeams({});
    setPicking(false);
    setNewScore({ a: "", b: "" });
  };

  const autoPick = () => run(() => api.autoMatch(gameId, { team_size: format }), "Next match added to the queue.");

  const addMatch = async (status) => {
    const body = { team_a: teamA, team_b: teamB, status, court: status === "queued" ? "" : court };
    if (status === "done") {
      body.team_a_score = Number(newScore.a);
      body.team_b_score = Number(newScore.b);
    }
    const msg = { playing: "Match started.", queued: "Match added to the queue.", done: "Result saved." }[status];
    if (await run(() => api.addMatch(gameId, body), msg)) resetPicker();
  };

  const startMatch = (m) => run(() => api.updateMatch(gameId, m.id, { action: "start", court }), "Match started.");

  const finishMatch = (m) => {
    const s = scores[m.id] || {};
    run(
      () => api.updateMatch(gameId, m.id, { action: "finish", team_a_score: Number(s.a), team_b_score: Number(s.b) }),
      "Score saved."
    );
  };

  const removeMatch = (m) => {
    if (!window.confirm(`Remove match ${m.round_no}?`)) return;
    run(() => api.deleteMatch(gameId, m.id), "Match removed.");
  };

  const endSession = async () => {
    if (!window.confirm("End the session now? Queued matches are removed and players are asked to rate the game.")) return;
    if (await run(() => api.endSession(gameId), "Session ended.")) onEnded?.();
  };

  const setAttendance = (p, value) => run(() => api.saveAttendance(gameId, { [p.id]: value }));

  const saveRating = () =>
    run(() => api.rateGame(gameId, { session_rating: session, comment, players: peer }), "Thanks for rating!");

  const alerts = (
    <>
      {error && (
        <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
          {error}
        </p>
      )}
      {notice && <p className="rounded-xl bg-[#E1F9EB] px-4 py-3 text-sm font-semibold text-[#0A8A66]">{notice}</p>}
    </>
  );

  // =====================================================================
  // LIVE SESSION
  // =====================================================================
  if (data.phase === "live") {
    const free = present.filter((p) => !busyIds.has(p.id));
    const board = [...data.players].sort(
      (x, y) => STATUS_ORDER[statusOf(x)] - STATUS_ORDER[statusOf(y)] || stats[x.id].played - stats[y.id].played
    );

    return (
      <>
        {alerts}

        {/* Live banner */}
        <section className="relative overflow-hidden rounded-2xl bg-[#1F2437] p-5 text-white">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#34D974] opacity-10 blur-2xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#FF6B6B]">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF6B6B] opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#FF6B6B]" />
                </span>
                Live session
              </p>
              <p className="mt-1 text-2xl font-black">{span(new Date(data.ends_at) - now)} left</p>
              <p className="text-sm text-[#B9C4DC]">
                {clock(data.starts_at)} – {clock(data.ends_at)}
              </p>
            </div>
            {manage && (
              <button
                onClick={endSession}
                disabled={busy}
                className="rounded-xl border border-white/30 px-4 py-2 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50"
              >
                End session early
              </button>
            )}
          </div>
          <div className="relative mt-4 grid grid-cols-4 gap-2 text-center">
            {[
              [`On ${unitLower}`, playing.length],
              ["Up next", queued.length],
              ["Played", done.length],
              ["Players", present.length],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-white/10 py-2">
                <p className="text-xl font-black">{value}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#B9C4DC]">{label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Host: make the next match */}
        {manage && (
          <section className={card}>
            <SectionTitle icon="plus" title="Next match" />
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <p className="mb-1 text-xs font-semibold text-[#5B6478]">Format</p>
                {cfg.teamSizes.length > 1 ? (
                  <div className="flex overflow-hidden rounded-xl border border-[#D7E4F7] text-sm font-bold">
                    {cfg.teamSizes.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setFormat(n)}
                        className={`px-4 py-2 ${format === n ? "bg-[#1F2437] text-white" : "bg-white text-[#5B6478] hover:bg-[#F0F6FE]"}`}
                      >
                        {sideLabel(n, sport)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl bg-[#F0F6FE] px-4 py-2 text-sm font-bold text-[#5B6478]">
                    {sideLabel(cfg.teamSizes[0], sport)}
                  </p>
                )}
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#5B6478]">{unit}</span>
                <input value={court} onChange={(e) => setCourt(e.target.value)} className={`${input} w-32`} />
              </label>
              <button onClick={autoPick} disabled={busy} className={btn.green}>
                ⚡ Auto-pick
              </button>
              <button
                onClick={() => {
                  setPicking((v) => !v);
                  setTeams({});
                }}
                className={btn.line}
              >
                {picking ? "Close" : "Pick teams"}
              </button>
            </div>
            <p className="mt-2 text-xs text-[#8A94AB]">
              Auto-pick takes the {format * 2} present players who have played the least and are not playing or in the
              queue, then adds the match to Up next.
            </p>

            {picking && (
              <div className="mt-4 rounded-xl border border-[#D7E4F7] bg-[#F0F6FE] p-4">
                {free.length === 0 ? (
                  <p className="text-sm text-[#5B6478]">Everyone present is playing or in the queue.</p>
                ) : (
                  <TeamPicker players={free} teams={teams} setTeams={setTeams} />
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => addMatch("playing")}
                    disabled={busy || !teamA.length || !teamB.length}
                    className={btn.blue}
                  >
                    Start now on {court || unitLower}
                  </button>
                  <button
                    onClick={() => addMatch("queued")}
                    disabled={busy || !teamA.length || !teamB.length}
                    className={btn.line}
                  >
                    Add to queue
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* In play */}
        <section className={card}>
          <SectionTitle icon="trophy" title={`On ${unitLower}`} count={playing.length} />
          {playing.length === 0 ? (
            <p className="text-sm text-[#5B6478]">
              {manage ? "Start a match from Up next, or pick teams above." : "No matches in play right now."}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {playing.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl border-2 p-3 ${inMatch(m, user?.id) ? "border-[#3B3BDB]" : "border-[#34D974]"}`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide">
                    <span className="rounded bg-[#1F2437] px-2 py-0.5 text-white">{m.court || `Match ${m.round_no}`}</span>
                    <span className="text-[#0A8A66]">{span(now - new Date(m.started_at))}</span>
                  </div>
                  <div className="mt-3 space-y-2">
                    <Team players={m.team_a} />
                    <p className="text-xs font-black text-[#8A94AB]">VS</p>
                    <Team players={m.team_b} />
                  </div>
                  {manage && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E3ECF8] pt-3">
                      <ScoreInputs
                        scoring={scoring}
                        labels={
                          m.team_a.length === 1 && m.team_b.length === 1
                            ? [`${first(m.team_a[0].name)} wins`, "Draw", `${first(m.team_b[0].name)} wins`]
                            : undefined
                        }
                        value={scores[m.id] || { a: "", b: "" }}
                        onChange={(v) => setScores((s) => ({ ...s, [m.id]: v }))}
                      />
                      <button
                        onClick={() => finishMatch(m)}
                        disabled={busy || scores[m.id]?.a === undefined || scores[m.id]?.a === "" || !scores[m.id]?.b}
                        className={btn.blue}
                      >
                        Finish
                      </button>
                      <button onClick={() => removeMatch(m)} className="text-xs font-semibold text-[#E0562B] hover:underline">
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Queue */}
        <section className={card}>
          <SectionTitle icon="clock" title="Up next" count={queued.length} />
          {queued.length === 0 ? (
            <p className="text-sm text-[#5B6478]">
              {manage ? "The queue is empty. Use Auto-pick to line up the next match." : "Nothing in the queue."}
            </p>
          ) : (
            <ol className="space-y-2">
              {queued.map((m, i) => (
                <li
                  key={m.id}
                  className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${
                    inMatch(m, user?.id) ? "border-[#3B3BDB] bg-[#F5F5FF]" : "border-[#E3ECF8]"
                  }`}
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#F0F6FE] text-xs font-black text-[#5B6478]">
                    {i + 1}
                  </span>
                  <div className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2">
                    <Team players={m.team_a} />
                    <span className="text-xs font-black text-[#8A94AB]">VS</span>
                    <Team players={m.team_b} right />
                  </div>
                  {manage && (
                    <div className="flex items-center gap-2">
                      <button onClick={() => startMatch(m)} disabled={busy} className={btn.green}>
                        Start on {court || unitLower}
                      </button>
                      <button onClick={() => removeMatch(m)} className="text-xs font-semibold text-[#E0562B] hover:underline">
                        Remove
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Players board */}
        <section className={card}>
          <SectionTitle icon="network" title="Players" count={present.length} />
          <ul className="divide-y divide-[#E3ECF8]">
            {board.map((p) => {
              const st = statusOf(p);
              const s = stats[p.id];
              return (
                <li key={p.id} className="flex items-center gap-3 py-2">
                  <Face name={p.name} src={p.avatar_url} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#1F2437]">
                      {p.name}
                      {p.id === user?.id && <span className="ml-1 text-xs font-semibold text-[#0A8A66]">(you)</span>}
                    </p>
                    <p className="text-xs text-[#5B6478]">
                      {s.played} played · {record(s)}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLE[st]}`}>{st}</span>
                  {manage && (
                    <button
                      onClick={() => setAttendance(p, p.attended === false ? true : false)}
                      disabled={busy}
                      className="w-24 text-right text-[11px] font-semibold text-[#5B6478] hover:underline disabled:opacity-50"
                    >
                      {p.attended === false ? "Mark present" : "Mark absent"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {done.length > 0 && (
          <section className={card}>
            <SectionTitle icon="history" title="Finished matches" count={done.length} />
            <ul className="space-y-2">
              {[...done].reverse().map((m) => (
                <MatchRow key={m.id} m={m} scoring={scoring} onRemove={manage ? removeMatch : null} />
              ))}
            </ul>
          </section>
        )}
      </>
    );
  }

  // =====================================================================
  // RESULTS (session finished)
  // =====================================================================
  const endTime = data.ended_at || data.ends_at;
  const endedEarly = data.ended_at && new Date(data.ended_at) < new Date(data.ends_at);
  const top = standings[0];
  const mvp = top && pts(top) > 0 ? top : null;
  const ranked = standings.filter((p) => p.played > 0);
  const others = present.filter((p) => p.id !== user?.id);

  return (
    <>
      {alerts}

      {/* Recap */}
      <section
        className="relative overflow-hidden rounded-2xl p-6 text-white"
        style={{ backgroundImage: "linear-gradient(135deg, #1F2437, #2E2EB8)" }}
      >
        <svg
          className="pointer-events-none absolute -right-12 -top-6 h-48 opacity-[0.12]"
          viewBox="0 0 440 200"
          fill="none"
          stroke="#34D974"
          strokeWidth="3"
          aria-hidden="true"
        >
          <rect x="4" y="4" width="432" height="192" rx="4" />
          <path d="M220 4v192M4 30h432M4 170h432M120 30v140M320 30v140M120 100h200" />
        </svg>
        <p className="relative text-xs font-black uppercase tracking-widest text-[#34D974]">Session recap</p>
        <p className="relative mt-1 text-sm text-[#B9C4DC]">
          {endedEarly
            ? `Ended early at ${clock(data.ended_at)}`
            : `${clock(data.starts_at)} – ${clock(data.ends_at)}`}
        </p>
        <div className="relative mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Matches", done.length],
            ["Players", present.length],
            ["Played for", span(new Date(endTime) - new Date(data.starts_at))],
            // FIX: session_avg can be null, so guard before calling toFixed
            ["Rating", data.session_count ? `★ ${Number(data.session_avg ?? 0).toFixed(1)}` : "–"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-white/10 px-3 py-3 text-center">
              <p className="text-2xl font-black">{value}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#B9C4DC]">{label}</p>
            </div>
          ))}
        </div>
        {mvp && (
          <div className="relative mt-4 flex items-center gap-3 rounded-xl bg-white/10 p-3">
            <span className="rounded-full ring-2 ring-[#F5B300]">
              <Face name={mvp.name} src={mvp.avatar_url} size={44} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-[#F5B300]">🏆 Top player</p>
              <p className="truncate font-black">{mvp.name}</p>
              <p className="text-xs text-[#B9C4DC]">
                {record(mvp)} in {mvp.played} match{mvp.played === 1 ? "" : "es"}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Rate */}
      {data.can_rate && (
        <section className={card}>
          <SectionTitle icon="trophy" title={data.my_rating ? "Your rating" : "How was the session?"} />
          <div className="flex flex-col items-center rounded-xl bg-[#F0F6FE] py-5">
            <Stars value={session} onChange={setSession} size={40} />
            <p className="mt-2 h-5 text-sm font-bold text-[#1F2437]">{RATING_WORDS[session] || "Tap a star"}</p>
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
              <p className="mt-5 text-sm font-bold text-[#1F2437]">
                Rate your teammates <span className="font-normal text-[#5B6478]">(optional)</span>
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {others.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 rounded-xl border border-[#E3ECF8] p-3">
                    <Face name={p.name} src={p.avatar_url} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#1F2437]">{p.name}</p>
                      <Stars value={peer[p.id] || 0} onChange={(n) => setPeer((v) => ({ ...v, [p.id]: n }))} size={18} />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          <button onClick={saveRating} disabled={busy || !session} className={`${btn.blue} mt-4 w-full py-3`}>
            {data.my_rating ? "Update rating" : "Submit rating"}
          </button>
          <p className="mt-2 text-center text-xs text-[#8A94AB]">
            Teammate ratings are private. Only averages appear on profiles and the leaderboard.
          </p>
        </section>
      )}

      {/* Standings */}
      {ranked.length > 0 && (
        <section className={card}>
          <SectionTitle icon="statistics" title="Standings" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] font-bold uppercase tracking-wide text-[#8A94AB]">
                  <th className="pb-2 pr-2">#</th>
                  <th className="pb-2">Player</th>
                  <th className="pb-2 text-center">P</th>
                  <th className="pb-2 text-center">W</th>
                  {isResult && <th className="pb-2 text-center">D</th>}
                  <th className="pb-2 text-center">L</th>
                  <th className="pb-2 text-right">Win %</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((p, i) => (
                  <tr key={p.id} className={`border-t border-[#E3ECF8] ${p.id === user?.id ? "bg-[#E1F9EB]" : ""}`}>
                    <td className="py-2 pr-2">
                      <span
                        className={`grid h-6 w-6 place-items-center rounded-full text-xs font-black ${
                          i < 3 ? MEDALS[i] : "bg-[#F0F6FE] text-[#5B6478]"
                        }`}
                      >
                        {i + 1}
                      </span>
                    </td>
                    <td className="py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Face name={p.name} src={p.avatar_url} size={28} />
                        <span className="truncate font-semibold text-[#1F2437]">{p.name}</span>
                      </div>
                    </td>
                    <td className="text-center text-[#1F2437]">{p.played}</td>
                    <td className="text-center font-bold text-[#0A8A66]">{p.wins}</td>
                    {isResult && <td className="text-center text-[#5B6478]">{p.draws}</td>}
                    <td className="text-center text-[#C2410C]">{p.losses}</td>
                    <td className="text-right font-bold text-[#1F2437]">{Math.round((pts(p) / p.played) * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Matches */}
      <section className={card}>
        <SectionTitle
          icon="history"
          title="Matches"
          count={done.length}
          right={
            manage &&
            !picking && (
              <button
                onClick={() => {
                  setPicking(true);
                  setTeams({});
                }}
                className={btn.line}
              >
                + Add result
              </button>
            )
          }
        />
        {manage && picking && (
          <div className="mb-4 rounded-xl border border-[#D7E4F7] bg-[#F0F6FE] p-4">
            <p className="mb-2 text-sm font-semibold text-[#1F2437]">Add a match you didn't record during the session</p>
            <TeamPicker players={present} teams={teams} setTeams={setTeams} />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <ScoreInputs scoring={scoring} value={newScore} onChange={setNewScore} />
              <input value={court} onChange={(e) => setCourt(e.target.value)} placeholder={unit} className={`${input} w-32`} />
            </div>
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => addMatch("done")}
                disabled={busy || !teamA.length || !teamB.length || newScore.a === "" || newScore.b === ""}
                className={btn.blue}
              >
                Save result
              </button>
              <button onClick={resetPicker} className={btn.line}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {done.length === 0 ? (
          <p className="text-sm text-[#5B6478]">No matches were recorded in this session.</p>
        ) : (
          <ul className="space-y-2">
            {done.map((m) => (
              <MatchRow key={m.id} m={m} scoring={scoring} onRemove={manage ? removeMatch : null} />
            ))}
          </ul>
        )}
      </section>

      {/* Attendance (host) */}
      {manage && data.players.length > 0 && (
        <section className={card}>
          <SectionTitle icon="network" title="Attendance" />
          <p className="-mt-1 mb-3 text-sm text-[#5B6478]">Absent players don't count toward games played and can't rate.</p>
          <div className="flex flex-wrap gap-2">
            {data.players.map((p) => {
              const absent = p.attended === false;
              return (
                <button
                  key={p.id}
                  onClick={() => setAttendance(p, absent ? true : false)}
                  disabled={busy}
                  className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-semibold disabled:opacity-60 ${
                    absent
                      ? "border-[#F5C2B3] bg-[#FDE2DC] text-[#8A2F10] line-through"
                      : "border-[#BFEFD2] bg-[#E1F9EB] text-[#0A8A66]"
                  }`}
                >
                  <Face name={p.name} src={p.avatar_url} size={24} />
                  {first(p.name)}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-[#8A94AB]">Tap a player to switch between present and absent.</p>
        </section>
      )}
    </>
  );
}