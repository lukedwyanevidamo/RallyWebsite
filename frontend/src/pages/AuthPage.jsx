import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import SportPicker from "../components/SportPicker";
import Icon from "../components/Icon";

const levels = ["beginner", "intermediate", "advanced", "professional"];
const field =
  "mt-1 w-full rounded-xl border border-[#D7E4F7] bg-white px-4 py-3 text-sm text-[#1F2437] outline-none focus:border-[#34D974]";

const perks = [
  ["clubs", "Join clubs near you"],
  ["calendar", "Book a slot in open games"],
  ["trophy", "Record results and climb the leaderboard"],
];

export default function AuthPage({ mode }) {
  const isSignup = mode === "signup";
  const { user, loading, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", password: "", level: "beginner", sports: [] });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (loading) return null;
  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (isSignup) await register(form);
      else await login(form.email, form.password);
      navigate(location.state?.from || "/", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const tab = (active) =>
    active ? "rounded-lg bg-white py-2 text-center text-[#1F2437] shadow-sm" : "py-2 text-center text-[#5B6478] hover:text-[#1F2437]";

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[#F0F6FE] lg:grid lg:grid-cols-2">
      {/* Brand panel (desktop) */}
      <section className="relative hidden overflow-hidden bg-[#1F2437] p-12 lg:flex lg:flex-col lg:justify-between">
        <svg
          className="pointer-events-none absolute -bottom-10 -right-24 h-[320px] opacity-[0.12]"
          viewBox="0 0 440 200"
          fill="none"
          stroke="#34D974"
          strokeWidth="3"
          aria-hidden="true"
        >
          <rect x="4" y="4" width="432" height="192" rx="4" />
          <path d="M220 4v192M4 30h432M4 170h432M120 30v140M320 30v140M120 100h200" />
        </svg>
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#3B3BDB] opacity-25 blur-3xl" />

        <p className="relative text-3xl font-black text-white">
          Rally<span className="text-[#34D974]">.</span>
        </p>

        <div className="relative">
          <h2 className="text-5xl font-black uppercase leading-[1.05] text-white">
            Find your club.
            <br />
            <span className="text-[#34D974]">Rally your game.</span>
          </h2>
          <ul className="mt-8 space-y-4">
            {perks.map(([icon, text]) => (
              <li key={text} className="flex items-center gap-3 text-[#B9C4DC]">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-[#34D974]">
                  <Icon name={icon} size={20} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-[#8A94AB]">Badminton · Pickleball · Basketball · Volleyball · Futsal · Tennis · Table Tennis · Chess</p>
      </section>

      {/* Form */}
      <section className="flex items-center justify-center px-4 py-10">
        <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#D7E4F7] bg-white p-8 shadow-sm">
          <div className="grid grid-cols-2 rounded-xl bg-[#F0F6FE] p-1 text-sm font-bold">
            <Link to="/login" state={location.state} className={tab(!isSignup)}>
              Log in
            </Link>
            <Link to="/signup" state={location.state} className={tab(isSignup)}>
              Sign up
            </Link>
          </div>

          <h1 className="mt-6 text-2xl font-black uppercase text-[#1F2437]">
            {isSignup ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-1 text-sm text-[#5B6478]">
            {isSignup ? "Join clubs, book games and rally with your crew." : "Log in to your Rally account."}
          </p>

          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
              {error}
            </p>
          )}

          <div className="mt-5 space-y-4">
            {isSignup && (
              <label className="block">
                <span className="text-sm font-semibold text-[#1F2437]">Full name</span>
                <input value={form.name} onChange={set("name")} required autoComplete="name" className={field} />
              </label>
            )}
            <label className="block">
              <span className="text-sm font-semibold text-[#1F2437]">Email</span>
              <input type="email" value={form.email} onChange={set("email")} required autoComplete="email" className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-[#1F2437]">Password</span>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  value={form.password}
                  onChange={set("password")}
                  required
                  minLength={isSignup ? 8 : undefined}
                  placeholder={isSignup ? "At least 8 characters" : ""}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  className={`${field} pr-16`}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 mt-0.5 -translate-y-1/2 text-xs font-bold text-[#3B3BDB]"
                >
                  {showPw ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            {isSignup && (
              <>
                <label className="block">
                  <span className="text-sm font-semibold text-[#1F2437]">Skill level</span>
                  <select value={form.level} onChange={set("level")} className={`${field} capitalize`}>
                    {levels.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <div>
                  <span className="text-sm font-semibold text-[#1F2437]">Sports you play</span>
                  <div className="mt-2">
                    <SportPicker value={form.sports} onChange={(sports) => setForm((f) => ({ ...f, sports }))} />
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-6 w-full rounded-xl bg-[#3B3BDB] py-3 font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50"
          >
            {busy ? "Please wait..." : isSignup ? "Create account" : "Log in"}
          </button>
        </form>
      </section>
    </main>
  );
}