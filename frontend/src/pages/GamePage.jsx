import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Avatar } from "../components/Placeholders";
import { Face, FaceStack } from "../components/Face";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import GameForm from "../components/GameForm";
import GameSession from "../components/GameSession";
import { FORMAT_LABELS, teamLabel } from "../data/sports";

function formatWhen(value) {
  const d = new Date(value);
  if (isNaN(d)) return "";
  return d.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function calendarLink(g) {
  const start = new Date(g.starts_at);
  const end = new Date(start.getTime() + g.duration_hours * 3600000);
  const f = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    g.title
  )}&dates=${f(start)}/${f(end)}&location=${encodeURIComponent(g.venue || "")}`;
}

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      window.prompt("Copy this:", text);
    }
  };
  return (
    <button type="button" onClick={copy} className="text-sm font-semibold text-[#3B3BDB] hover:underline">
      {done ? "Copied!" : "Copy"}
    </button>
  );
}

export default function GamePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef(null);

  // A link like /games/12?tab=session opens that tab directly
  const [searchParams] = useSearchParams();
  const linkedTab = searchParams.get("tab");

  const [game, setGame] = useState(null);
  const [tab, setTab] = useState(linkedTab || "details");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setGame(await api.game(id));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load, user]);

  // Automatically open the Live tab when the game session is running
  // (unless the link already asked for a specific tab)
  const autoOpened = useRef(false);
  useEffect(() => {
    if (!game || autoOpened.current) return;
    autoOpened.current = true;
    if (linkedTab) return;

    if (game.phase === "live") setTab("session");
  }, [game, linkedTab]);

  // FIX: keep the page fresh while the game is upcoming, waiting or live,
  // so participants see the host start the session without reloading.
  // (Paused while the host is editing so the form is not disturbed.)
  const phase = game?.phase;
  useEffect(() => {
    if (!phase || !["upcoming", "waiting", "live"].includes(phase) || editing) return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [phase, editing, load]);

  // FIX: when the host starts the session while this page is open,
  // jump everyone to the Live tab (unless the link asked for a tab).
  const lastPhase = useRef(null);
  useEffect(() => {
    if (!phase) return;
    if (lastPhase.current && lastPhase.current !== "live" && phase === "live" && !linkedTab) {
      setTab("session");
    }
    lastPhase.current = phase;
  }, [phase, linkedTab]);

  // Runs an action, reloads, and tells the caller if it worked
  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      await load();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const onReceiptFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const url = await api.uploadImage(file);
      await api.submitReceipt(game.id, url);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  if (!game) {
    return (
      <main className="min-h-screen bg-[#F0F6FE] px-4 py-10">
        <div className="mx-auto max-w-3xl">
          {error ? (
            <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
              {error}
            </p>
          ) : (
            <p className="text-[#5B6478]">Loading game...</p>
          )}
        </div>
      </main>
    );
  }

  const cancelled = game.status === "cancelled";
  const upcoming = phase === "upcoming";
  const waiting = phase === "waiting";
  const live = phase === "live";
  const past = !upcoming; // waiting for the host, live, or finished
  const canEdit = game.can_manage && (upcoming || waiting);

  const full = game.joined_count >= game.slots;
  const online = game.payment_mode === "online";
  const isHost = user && game.host_id === user.id;
  const myStatus = game.my_status;
  const showPayTab = online && (game.can_manage || myStatus === "requested" || myStatus === "joined");

  // Host first, then everyone else, for the faces row
  const hostPlayer = game.players.find((p) => p.user_id === game.host_id);
  const faces = [
    ...(hostPlayer ? [hostPlayer] : [{ user_id: game.host_id, name: game.host_name, avatar_url: null }]),
    ...game.players.filter((p) => p.user_id !== game.host_id),
  ];

  const paymentNote = `RALLY - ${user?.name || ""} - ${new Date(game.starts_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })} - ${game.title}`;

  const collected = game.players.filter((p) => p.paid).length;

  const tabs = [
    { key: "details", label: "Details" },
    {
      key: "participants",
      label: `Participants${game.can_manage && game.requests.length ? ` (${game.requests.length})` : ""}`,
    },
    ...(past && !cancelled ? [{ key: "session", label: live ? "● Live" : waiting ? "Session" : "Results" }] : []),
    ...(showPayTab ? [{ key: "payment", label: "Payment" }] : []),
  ];

  const request = async () => {
    const ok = await run(() => api.joinGame(game.id));
    if (ok && online) setTab("payment");
  };

  const cancelGame = () => {
    if (!window.confirm("Cancel this game? Everyone will be notified.")) return;
    run(() => api.cancelGame(game.id));
  };

  const startSession = async () => {
    if (await run(() => api.startSession(game.id))) setTab("session");
  };

  const chip = "rounded px-2 py-1 text-xs font-semibold";

  return (
    <main className="min-h-screen bg-[#F0F6FE] pb-16">
      <section className="bg-[#1F2437] px-4 pb-14 pt-8">
        <div className="mx-auto max-w-3xl">
          <Link to={`/clubs/${game.club_id}`} className="text-sm font-semibold text-[#34D974]">
            ← {game.club_name}
          </Link>
          <p className="mt-2 text-sm font-semibold text-[#B9C4DC]">{formatWhen(game.starts_at)}</p>
          <h1 className="text-3xl font-black uppercase text-white md:text-4xl">{game.title}</h1>
        </div>
      </section>

      <div className="mx-auto -mt-8 max-w-3xl space-y-5 px-4">
        {error && (
          <p role="alert" className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
            {error}
          </p>
        )}

        {notice && <p className="rounded-xl bg-[#E1F9EB] px-4 py-3 text-sm font-semibold text-[#0A8A66]">{notice}</p>}

        {cancelled && (
          <p className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-bold text-[#8A2F10]">This game was cancelled.</p>
        )}

        {/* Tabs */}
        <div className="flex gap-2 rounded-2xl border border-[#D7E4F7] bg-white p-2 shadow-sm">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex-1 rounded-xl px-3 py-2 text-sm font-bold ${
                tab === t.key ? "bg-[#1F2437] text-white" : "text-[#5B6478] hover:bg-[#F0F6FE]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ---------------- DETAILS ---------------- */}
        {tab === "details" && (
          <>
            {editing && (
              <GameForm
                club={{ id: game.club_id, name: game.club_name, sport: game.sport }}
                game={game}
                onCancel={() => setEditing(false)}
                onDone={() => {
                  setEditing(false);
                  setNotice("Game updated. Players were notified.");
                  setTimeout(() => setNotice(""), 3500);
                  load();
                }}
              />
            )}

            <section className="overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white">
              <div className="flex items-center gap-3 bg-[#E1F9EB] px-5 py-4">
                <div className="h-12 w-12 overflow-hidden rounded-full bg-white">
                  <Avatar kind="club" name={game.club_name} src={game.club_image || ""} size={48} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-black text-[#1F2437]">{game.club_name}</p>
                  <p className="text-xs text-[#5B6478]">Hosted by {game.host_name}</p>
                </div>
                <Link
                  to={`/clubs/${game.club_id}`}
                  className="rounded-xl border-2 border-[#3B3BDB] bg-white px-4 py-2 text-sm font-bold text-[#3B3BDB] hover:bg-[#F0F6FE]"
                >
                  See club
                </Link>
              </div>

              <div className="space-y-5 p-5">
                <div className="flex items-center gap-3">
                  <FaceStack people={faces} max={5} size={48} />
                  <span className="text-sm font-semibold text-[#5B6478]">
                    {game.joined_count}/{game.slots} going
                  </span>
                </div>

                <div>
                  <p className="font-bold text-[#1F2437]">{formatWhen(game.starts_at)}</p>
                  <p className="text-sm text-[#5B6478]">{game.duration_hours} hours</p>
                  <a
                    href={calendarLink(game)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-semibold text-[#3B3BDB] hover:underline"
                  >
                    Add to calendar
                  </a>
                </div>

                {(game.venue_name || game.venue || game.venue_address) && (
                  <div>
                    <p className="font-bold text-[#1F2437]">Location</p>
                    <p className="text-sm text-[#5B6478]">{game.venue_name || game.venue}</p>
                    {game.venue_address && (
                      <p className="text-sm text-[#5B6478]">
                        {game.venue_address}
                        {game.venue_city ? `, ${game.venue_city}` : ""}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {game.sport && <span className={`${chip} bg-[#E1F9EB] text-[#0A8A66]`}>{game.sport}</span>}
                  <span className={`${chip} bg-[#E3ECF8] text-[#1F2437]`}>
                    {FORMAT_LABELS[game.format] || game.format}
                  </span>
                  <span className={`${chip} bg-[#E3ECF8] text-[#1F2437]`}>{teamLabel(game.team_size)}</span>
                  <span className={`${chip} bg-[#E3ECF8] capitalize text-[#1F2437]`}>
                    {game.level === "all" ? "All levels" : game.level}
                  </span>
                  <span className={`${chip} bg-[#E3ECF8] text-[#1F2437]`}>
                    {game.fee > 0 ? `₱${game.fee} per player` : "Free"}
                  </span>
                  {game.fee > 0 && (
                    <span className={`${chip} ${online ? "bg-[#E8E8FB] text-[#3B3BDB]" : "bg-[#FFF1D6] text-[#8A5A00]"}`}>
                      {online ? `Pay online first (${game.payment_method})` : "Pay on site"}
                    </span>
                  )}
                  {game.waitlist_count > 0 && (
                    <span className={`${chip} bg-[#FFF1D6] text-[#8A5A00]`}>{game.waitlist_count} waitlisted</span>
                  )}
                </div>

                {game.notes && <p className="whitespace-pre-line text-sm text-[#5B6478]">{game.notes}</p>}

                {past && !cancelled && (
                  <p className="text-sm font-semibold text-[#5B6478]">
                    {live
                      ? "This game is happening now. Open the Live tab to follow the matches."
                      : waiting
                        ? "The scheduled time has arrived. Waiting for the host to start the session."
                        : "This game has already happened."}
                  </p>
                )}
              </div>
            </section>

            {/* Session control */}
            {!cancelled && !editing && (live || waiting || (game.can_manage && upcoming)) && (
              <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
                {live ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="flex items-center gap-2 text-sm font-bold text-[#0A8A66]">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#FF6B6B]" />
                      The session is live
                    </p>
                    <button
                      onClick={() => setTab("session")}
                      className="rounded-xl bg-[#34D974] px-4 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#2BC166]"
                    >
                      Open live session
                    </button>
                  </div>
                ) : game.can_manage ? (
                  <div className="space-y-3">
                    <p className="text-sm text-[#5B6478]">
                      {waiting
                        ? "The scheduled time has arrived. Start the session when everyone is ready."
                        : game.can_start
                          ? "Everyone who joined gets a notification when you start."
                          : `You can start the session from ${formatWhen(game.start_opens_at)}.`}
                    </p>
                    <button
                      onClick={startSession}
                      disabled={busy || !game.can_start}
                      className="rounded-xl bg-[#34D974] px-5 py-2.5 text-sm font-bold text-[#1F2437] hover:bg-[#2BC166] disabled:opacity-40"
                    >
                      Start session
                    </button>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-[#5B6478]">
                    Waiting for the host to start the session.
                  </p>
                )}
              </section>
            )}

            {/* Join actions */}
            {!cancelled && !past && (
              <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
                {isHost ? (
                  <p className="text-sm font-semibold text-[#5B6478]">You are the host of this game.</p>
                ) : myStatus === "joined" ? (
                  <div className="space-y-3">
                    <p className="rounded-xl bg-[#D9F7E6] px-4 py-3 text-sm font-bold text-[#0A8A66]">You're in! See you there.</p>
                    <button
                      onClick={() => run(() => api.leaveGame(game.id))}
                      disabled={busy}
                      className="w-full rounded-xl border border-[#1F2437] py-3 font-bold text-[#1F2437] hover:bg-[#F0F6FE] disabled:opacity-60"
                    >
                      Leave game
                    </button>
                  </div>
                ) : myStatus === "requested" ? (
                  <div className="space-y-3">
                    <p className="rounded-xl bg-[#FFF1D6] px-4 py-3 text-sm font-bold text-[#8A5A00]">
                      {game.my_receipt_url
                        ? "Receipt sent. Waiting for the host to confirm your slot."
                        : "Request sent. Pay and upload your receipt to get confirmed."}
                    </p>
                    <div className="flex gap-3">
                      <button
                        onClick={() => setTab("payment")}
                        className="flex-1 rounded-xl bg-[#3B3BDB] py-3 font-bold text-white hover:bg-[#2E2EB8]"
                      >
                        Go to payment
                      </button>
                      <button
                        onClick={() => run(() => api.leaveGame(game.id))}
                        disabled={busy}
                        className="rounded-xl border border-[#E0562B] px-5 py-3 font-bold text-[#E0562B] hover:bg-[#FDE2DC] disabled:opacity-60"
                      >
                        Cancel request
                      </button>
                    </div>
                  </div>
                ) : myStatus === "waitlist" ? (
                  <div className="space-y-3">
                    <p className="rounded-xl bg-[#FFF1D6] px-4 py-3 text-sm font-bold text-[#8A5A00]">
                      You're on the waitlist. You'll move up when a slot opens.
                    </p>
                    <button
                      onClick={() => run(() => api.leaveGame(game.id))}
                      disabled={busy}
                      className="w-full rounded-xl border border-[#1F2437] py-3 font-bold text-[#1F2437] hover:bg-[#F0F6FE] disabled:opacity-60"
                    >
                      Leave waitlist
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={online ? request : () => run(() => api.joinGame(game.id))}
                    disabled={busy}
                    className="w-full rounded-xl bg-[#3B3BDB] py-3 font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-60"
                  >
                    {busy ? "Please wait..." : online ? "Request to join" : full ? "Join waitlist" : "Join game"}
                  </button>
                )}
                {!myStatus && online && (
                  <p className="mt-3 text-xs text-[#5B6478]">
                    After you request, you'll pay online and upload a receipt. The host then confirms your slot.
                  </p>
                )}
              </section>
            )}

            {/* Host actions: edit and cancel until the session starts */}
            {canEdit && !editing && (
              <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => setEditing(true)}
                    className="rounded-xl bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8]"
                  >
                    Edit game
                  </button>
                  <button
                    onClick={cancelGame}
                    disabled={busy}
                    className="rounded-xl border border-[#E0562B] px-4 py-2 text-sm font-bold text-[#E0562B] hover:bg-[#FDE2DC] disabled:opacity-60"
                  >
                    Cancel game
                  </button>
                </div>
              </section>
            )}
          </>
        )}

        {/* ---------------- PARTICIPANTS ---------------- */}
        {tab === "participants" && (
          <>
            {game.can_manage && online && (
              <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
                <h2 className="mb-1 text-lg font-black text-[#1F2437]">
                  Requests <span className="font-semibold text-[#5B6478]">({game.requests.length})</span>
                </h2>
                <p className="mb-4 text-sm text-[#5B6478]">Confirm a slot once you have received the payment.</p>
                {game.requests.length === 0 ? (
                  <p className="text-sm text-[#5B6478]">No pending requests.</p>
                ) : (
                  <ul className="space-y-4">
                    {game.requests.map((p) => (
                      <li key={p.user_id} className="rounded-xl border border-[#E3ECF8] p-3">
                        <div className="flex items-center gap-3">
                          <Face name={p.name} src={p.avatar_url} size={48} />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-[#1F2437]">{p.name}</p>
                            {p.receipt_url ? (
                              <a href={p.receipt_url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[#3B3BDB] hover:underline">
                                View receipt
                              </a>
                            ) : (
                              <p className="text-xs text-[#8A5A00]">Waiting for receipt</p>
                            )}
                          </div>
                          {p.receipt_url && (
                            <a href={p.receipt_url} target="_blank" rel="noreferrer">
                              <img
                                src={p.receipt_url}
                                alt="Receipt"
                                className="h-14 w-14 rounded-lg border border-[#D7E4F7] object-cover"
                              />
                            </a>
                          )}
                        </div>
                        <div className="mt-3 flex gap-2">
                          <button
                            onClick={() => run(() => api.confirmPlayer(game.id, p.user_id))}
                            disabled={busy || !p.receipt_url}
                            className="flex-1 rounded-xl bg-[#34D974] py-2 text-sm font-bold text-[#1F2437] hover:bg-[#2BC166] disabled:opacity-40"
                          >
                            Confirm slot
                          </button>
                          <button
                            onClick={() => run(() => api.removePlayer(game.id, p.user_id))}
                            disabled={busy}
                            className="rounded-xl border border-[#E0562B] px-4 py-2 text-sm font-bold text-[#E0562B] hover:bg-[#FDE2DC] disabled:opacity-60"
                          >
                            Decline
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
              <h2 className="mb-4 text-lg font-black text-[#1F2437]">
                Players <span className="font-semibold text-[#5B6478]">({game.players.length}/{game.slots})</span>
              </h2>
              {game.players.length === 0 ? (
                <p className="text-sm text-[#5B6478]">Nobody has joined yet.</p>
              ) : (
                <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {game.players.map((p) => (
                    <li key={p.user_id} className="flex flex-col items-center text-center">
                      <Face name={p.name} src={p.avatar_url} size={64} />
                      <p className="mt-2 w-full truncate text-sm font-bold text-[#1F2437]">{p.name}</p>
                      {p.user_id === game.host_id && (
                        <span className="mt-1 rounded bg-[#1F2437] px-2 py-0.5 text-[10px] font-bold text-white">HOST</span>
                      )}
                      {game.can_manage && game.fee > 0 && (
                        <div className="mt-2 flex flex-col gap-1">
                          {online ? (
                            <span className="rounded bg-[#D9F7E6] px-2 py-1 text-[11px] font-bold text-[#0A8A66]">Paid ✓</span>
                          ) : (
                            <button
                              onClick={() => run(() => api.setPaid(game.id, p.user_id, !p.paid))}
                              disabled={busy}
                              className={`rounded px-2 py-1 text-[11px] font-bold disabled:opacity-60 ${
                                p.paid ? "bg-[#D9F7E6] text-[#0A8A66]" : "bg-[#FFF1D6] text-[#8A5A00]"
                              }`}
                            >
                              {p.paid ? "Paid ✓" : "Mark paid"}
                            </button>
                          )}
                        </div>
                      )}
                      {game.can_manage && p.user_id !== game.host_id && (
                        <button
                          onClick={() => run(() => api.removePlayer(game.id, p.user_id))}
                          disabled={busy}
                          className="mt-1 text-[11px] font-semibold text-[#E0562B] hover:underline disabled:opacity-60"
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {game.waitlist.length > 0 && (
              <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
                <h2 className="mb-1 text-lg font-black text-[#1F2437]">
                  Waitlist <span className="font-semibold text-[#5B6478]">({game.waitlist.length})</span>
                </h2>
                <p className="mb-4 text-sm text-[#5B6478]">First in line moves up automatically when a spot opens.</p>
                <ol className="space-y-3">
                  {game.waitlist.map((p, i) => (
                    <li key={p.user_id} className="flex items-center gap-3">
                      <span className="w-6 text-center text-sm font-black text-[#5B6478]">{i + 1}</span>
                      <Face name={p.name} src={p.avatar_url} size={40} />
                      <p className="flex-1 truncate font-semibold text-[#1F2437]">{p.name}</p>
                      {game.can_manage && (
                        <button
                          onClick={() => run(() => api.removePlayer(game.id, p.user_id))}
                          disabled={busy}
                          className="text-xs font-semibold text-[#E0562B] hover:underline disabled:opacity-60"
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}

        {/* ---------------- LIVE SESSION / RESULTS ---------------- */}
        {tab === "session" && (
          <GameSession
            gameId={game.id}
            onEnded={load}
            sport={game.sport}
            scoring={game.scoring}
            teamSize={game.team_size}
            teamSizes={game.team_sizes}
            unit={game.unit}
          />
        )}

        {/* ---------------- PAYMENT ---------------- */}
        {tab === "payment" && showPayTab && (
          <section className="overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white">
            <div className="flex items-center gap-3 bg-[#E1F9EB] px-5 py-4">
              <Face name={game.host_name} src={hostPlayer?.avatar_url} size={48} />
              <div>
                <p className="font-black text-[#1F2437]">{game.host_name}</p>
                <p className="text-xs text-[#5B6478]">Payment collector</p>
              </div>
            </div>

            <div className="grid divide-y divide-[#E3ECF8] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-[#5B6478]">Payment fee</p>
                <p className="mt-1 text-2xl font-black text-[#1F2437]">₱{game.fee}</p>
                <CopyButton text={String(game.fee)} />
              </div>
              <div className="p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-[#5B6478]">Payment note</p>
                <p className="mt-1 break-words font-semibold text-[#1F2437]">{paymentNote}</p>
                <CopyButton text={paymentNote} />
              </div>
            </div>

            <div className="flex items-center gap-4 border-t border-[#E3ECF8] p-5">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#34D974] text-xl">💳</div>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-black text-[#1F2437]">{game.payment_method}</p>
                <p className="break-words text-[#5B6478]">{game.payment_account}</p>
              </div>
              <CopyButton text={game.payment_account || ""} />
            </div>

            <div className="border-t border-[#E3ECF8] p-5">
              {game.can_manage ? (
                <p className="text-sm text-[#5B6478]">
                  This is what players see after they request. {collected} of {game.players.length} confirmed players are
                  paid, and {game.requests.length} request{game.requests.length === 1 ? "" : "s"} waiting for you.
                </p>
              ) : myStatus === "joined" ? (
                <p className="rounded-xl bg-[#D9F7E6] px-4 py-3 text-sm font-bold text-[#0A8A66]">
                  Payment confirmed. You're in!
                </p>
              ) : (
                <div className="space-y-3">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={onReceiptFile}
                    className="hidden"
                  />
                  {game.my_receipt_url ? (
                    <>
                      <p className="rounded-xl bg-[#FFF1D6] px-4 py-3 text-sm font-bold text-[#8A5A00]">
                        Receipt sent. Waiting for the host to confirm your slot.
                      </p>
                      <a href={game.my_receipt_url} target="_blank" rel="noreferrer">
                        <img
                          src={game.my_receipt_url}
                          alt="Your receipt"
                          className="max-h-64 rounded-xl border border-[#D7E4F7] object-contain"
                        />
                      </a>
                    </>
                  ) : (
                    <p className="text-sm text-[#5B6478]">
                      Send ₱{game.fee} using the details above, then upload a screenshot of your receipt.
                    </p>
                  )}
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="w-full rounded-xl bg-[#3B3BDB] py-3 font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-60"
                  >
                    {uploading ? "Uploading..." : game.my_receipt_url ? "Replace receipt" : "Upload receipt"}
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}