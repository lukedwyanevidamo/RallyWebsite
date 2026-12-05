
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import ImagePicker from "../components/ImagePicker";
import SportPicker from "../components/SportPicker";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const LEVELS = ["beginner", "intermediate", "advanced", "professional"];

const input =
  "mt-1 w-full rounded-xl border border-[#D7E4F7] bg-white px-4 py-2.5 text-sm text-[#1F2437] outline-none focus:border-[#34D974]";

const card = "rounded-2xl border border-[#D7E4F7] bg-white p-5";

export default function SettingsPage() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    bio: "",
    level: "beginner",
    sports: [],
  });

  const [pw, setPw] = useState({
    current: "",
    next: "",
    again: "",
  });

  const [em, setEm] = useState({
    email: "",
    password: "",
  });

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || "",
        bio: user.bio || "",
        level: user.level || "beginner",
        sports: user.sports || [],
      });
    }
  }, [user]);

  useEffect(() => {
    if (!notice) return;

    const t = setTimeout(() => setNotice(""), 3500);

    return () => clearTimeout(t);
  }, [notice]);

  const set = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      updateUser(await api.updateMe(form));
      setNotice("Profile saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const savePhoto = async (url) => {
    setError("");

    try {
      updateUser(await api.updateMe({ avatar_url: url }));
      setNotice(url ? "Photo updated." : "Photo removed.");
    } catch (err) {
      setError(err.message);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setError("");

    if (pw.next.length < 8) {
      return setError("New password must be at least 8 characters.");
    }

    if (pw.next !== pw.again) {
      return setError("The new passwords don't match.");
    }

    setBusy(true);

    try {
      await api.changePassword({
        current_password: pw.current,
        new_password: pw.next,
      });

      setPw({
        current: "",
        next: "",
        again: "",
      });

      setNotice("Password changed.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const saveEmail = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      updateUser(
        await api.changeEmail({
          new_email: em.email,
          current_password: em.password,
        })
      );

      setEm({
        email: "",
        password: "",
      });

      setNotice("Email updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const signOut = () => {
    logout();
    navigate("/login");
  };

  if (!user) return null;

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <PageHeader
        title="Settings"
        subtitle="Your profile and account"
      />

      <div className="mx-auto max-w-3xl space-y-5 px-4 pb-24 pt-5">
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]"
          >
            {error}
          </p>
        )}

        {notice && (
          <p className="rounded-xl bg-[#E1F9EB] px-4 py-3 text-sm font-semibold text-[#0A8A66]">
            {notice}
          </p>
        )}

        {/* PROFILE */}
        <section className={card}>
          <h2 className="text-lg font-black text-[#1F2437]">
            Profile
          </h2>

          <div className="mt-4 flex flex-wrap items-start gap-6">
            <div>
              <p className="mb-1 text-sm font-semibold text-[#1F2437]">
                Profile photo
              </p>

              <ImagePicker
                label="Add photo"
                shape="circle"
                size={96}
                value={user.avatar_url || ""}
                onChange={savePhoto}
              />
            </div>

            <form
              onSubmit={saveProfile}
              className="min-w-[16rem] flex-1 space-y-4"
            >
              <label className="block">
                <span className="text-sm font-semibold text-[#1F2437]">
                  Name
                </span>

                <input
                  value={form.name}
                  onChange={set("name")}
                  required
                  className={input}
                />
              </label>

              <label className="block">
                <span className="text-sm font-semibold text-[#1F2437]">
                  Skill level
                </span>

                <select
                  value={form.level}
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

              <div>
                <span className="text-sm font-semibold text-[#1F2437]">
                  Sports you play
                </span>

                <div className="mt-2">
                  <SportPicker
                    value={form.sports}
                    onChange={(sports) =>
                      setForm((f) => ({ ...f, sports }))
                    }
                  />
                </div>
              </div>

              <label className="block">
                <span className="text-sm font-semibold text-[#1F2437]">
                  Bio
                </span>

                <textarea
                  value={form.bio}
                  onChange={set("bio")}
                  rows={3}
                  maxLength={300}
                  className={input}
                />
              </label>

              <button
                disabled={busy}
                className="rounded-xl bg-[#3B3BDB] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50"
              >
                Save changes
              </button>
            </form>
          </div>
        </section>

        {/* ACCOUNT - CHANGE PASSWORD */}
        <section className={card}>
          <h2 className="text-lg font-black text-[#1F2437]">
            Account
          </h2>

          <p className="mt-2 text-sm text-[#5B6478]">
            Signed in as{" "}
            <span className="font-semibold text-[#1F2437]">
              {user.email}
            </span>
          </p>

          <form
            onSubmit={savePassword}
            className="mt-4 grid gap-4 sm:grid-cols-3"
          >
            <label className="block">
              <span className="text-sm font-semibold text-[#1F2437]">
                Current password
              </span>

              <input
                type="password"
                value={pw.current}
                onChange={(e) =>
                  setPw({ ...pw, current: e.target.value })
                }
                required
                className={input}
              />
            </label>

            <label className="block">
              <span className="text-sm font-semibold text-[#1F2437]">
                New password
              </span>

              <input
                type="password"
                value={pw.next}
                onChange={(e) =>
                  setPw({ ...pw, next: e.target.value })
                }
                required
                className={input}
              />
            </label>

            <label className="block">
              <span className="text-sm font-semibold text-[#1F2437]">
                Repeat new password
              </span>

              <input
                type="password"
                value={pw.again}
                onChange={(e) =>
                  setPw({ ...pw, again: e.target.value })
                }
                required
                className={input}
              />
            </label>

            <div className="sm:col-span-3">
              <button
                disabled={busy}
                className="rounded-xl border border-[#1F2437] px-5 py-2.5 text-sm font-bold text-[#1F2437] hover:bg-[#F0F6FE] disabled:opacity-50"
              >
                Change password
              </button>
            </div>
          </form>
        </section>

        {/* CHANGE EMAIL */}
        <section className={card}>
          <h2 className="text-lg font-black text-[#1F2437]">
            Change email
          </h2>

          <p className="mt-2 text-sm text-[#5B6478]">
            Currently{" "}
            <span className="font-semibold text-[#1F2437]">
              {user.email}
            </span>
          </p>

          <form
            onSubmit={saveEmail}
            className="mt-4 grid gap-4 sm:grid-cols-2"
          >
            <label className="block">
              <span className="text-sm font-semibold text-[#1F2437]">
                New email
              </span>

              <input
                type="email"
                value={em.email}
                onChange={(e) =>
                  setEm({ ...em, email: e.target.value })
                }
                required
                className={input}
              />
            </label>

            <label className="block">
              <span className="text-sm font-semibold text-[#1F2437]">
                Current password
              </span>

              <input
                type="password"
                value={em.password}
                onChange={(e) =>
                  setEm({ ...em, password: e.target.value })
                }
                required
                className={input}
              />
            </label>

            <div className="sm:col-span-2">
              <button
                disabled={busy}
                className="rounded-xl border border-[#1F2437] px-5 py-2.5 text-sm font-bold text-[#1F2437] hover:bg-[#F0F6FE] disabled:opacity-50"
              >
                Update email
              </button>
            </div>
          </form>
        </section>

        {/* SESSION */}
        <section className={card}>
          <h2 className="text-lg font-black text-[#1F2437]">
            Session
          </h2>

          <button
            onClick={signOut}
            className="mt-3 rounded-xl border border-[#E0562B] px-5 py-2.5 text-sm font-bold text-[#E0562B] hover:bg-[#FDE2DC]"
          >
            Log out
          </button>
        </section>
      </div>
    </main>
  );
}
