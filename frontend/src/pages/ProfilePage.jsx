
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Face } from "../components/Face";
import { Avatar } from "../components/Placeholders";
import FriendButton from "../components/FriendButton";
import { useFriends } from "../hooks/useFriends";
import { api } from "../services/api";
import { timeAgo } from "../services/format";
import { useAuth } from "../context/AuthContext";
import { useChat } from "../context/ChatContext";

const NOTICES = {
  sent: "Friend request sent.",
  friends: "You are now friends.",
  none: "",
};

export default function ProfilePage() {
  const { id } = useParams();
  const { user: me } = useAuth();
  const { messageUser } = useChat();
  const { statusOf, setStatus } = useFriends();
  const navigate = useNavigate();

  const uid = id ? Number(id) : me?.id;
  const isMe = !!me && Number(uid) === Number(me.id);

  const [profile, setProfile] = useState(null);
  const [clubs, setClubs] = useState([]);
  const [posts, setPosts] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!uid) return;

    setProfile(null);
    setNotice("");

    Promise.all([
      api.user(uid),
      api.userClubs(uid),
      api.posts({ user_id: uid, limit: 10 }),
    ])
      .then(([p, c, po]) => {
        setProfile(p);
        setClubs(c);
        setPosts(po);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, [uid]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const changeFriend = (status) => {
    setStatus(uid, status);
    setNotice(NOTICES[status] || "");
  };

  if (!profile) {
    return (
      <main className="min-h-screen bg-[#F0F6FE] px-4 py-10">
        <div className="mx-auto max-w-3xl">
          {error ? (
            <p
              role="alert"
              className="rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]"
            >
              {error}
            </p>
          ) : (
            <p className="text-[#5B6478]">Loading profile...</p>
          )}
        </div>
      </main>
    );
  }

  const stats = [
    { label: "Clubs", value: profile.club_count },
    { label: "Games played", value: profile.games_played },
    { label: "Posts", value: profile.post_count },
    {
      label: "Rating",
      value: profile.rating_count >= 3 ? `★ ${profile.avg_rating}` : "–",
    },
  ];

  return (
    <main className="min-h-screen bg-[#F0F6FE] pb-16">
      <div className="mx-auto max-w-3xl bg-white shadow-sm">
        <div
          className="h-32 md:h-44"
          style={{
            backgroundImage: "linear-gradient(135deg, #1F2437, #3B3BDB)",
          }}
        />

        <div className="px-5 pb-5">
          <div className="relative z-10 -mt-12 flex flex-wrap items-end justify-between gap-3">
            <div className="rounded-full bg-white p-1">
              <Face
                name={profile.name}
                src={profile.avatar_url}
                size={96}
              />
            </div>

            {isMe ? (
              <Link
                to="/settings"
                className="rounded-xl border border-[#1F2437] px-5 py-2 text-sm font-bold text-[#1F2437] hover:bg-[#F0F6FE]"
              >
                Edit profile
              </Link>
            ) : (
              me && (
                <div className="flex flex-wrap items-start gap-2">
                  <FriendButton
                    personId={uid}
                    status={statusOf(uid)}
                    onChange={changeFriend}
                    allowUnfriend
                  />

                  <button
                    onClick={() =>
                      messageUser(
                        {
                          id: uid,
                          name: profile.name,
                          avatar_url: profile.avatar_url,
                        },
                        navigate
                      )
                    }
                    className="rounded-full bg-[#3B3BDB] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#2E2EB8]"
                  >
                    Message
                  </button>
                </div>
              )
            )}
          </div>

          <h1 className="mt-3 text-2xl font-black text-[#1F2437]">
            {profile.name}
          </h1>

          <p className="text-sm font-semibold capitalize text-[#8A94AB]">
            {profile.level} · Joined{" "}
            {new Date(profile.created_at).toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </p>

          {profile.sports?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.sports.map((s) => (
                <span
                  key={s}
                  className="rounded-md bg-[#E1F9EB] px-2 py-0.5 text-xs font-bold text-[#0A8A66]"
                >
                  {s}
                </span>
              ))}
            </div>
          )}

          <p className="mt-3 whitespace-pre-line text-sm text-[#5B6478]">
            {profile.bio || "No bio yet."}
          </p>
        </div>

        <div className="grid grid-cols-4 border-t border-[#E3ECF8]">
          {stats.map((s) => (
            <div
              key={s.label}
              className="border-r border-[#E3ECF8] p-4 text-center last:border-r-0"
            >
              <p className="text-2xl font-black text-[#0A8A66]">
                {s.value}
              </p>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6478]">
                {s.label}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-3xl space-y-6 px-4 pt-5">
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

        <section>
          <h2 className="mb-3 text-lg font-black text-[#1F2437]">
            Clubs
          </h2>

          {clubs.length === 0 ? (
            <p className="rounded-2xl border border-[#D7E4F7] bg-white p-5 text-center text-sm text-[#5B6478]">
              Not in any clubs yet.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {clubs.map((c) => (
                <Link
                  key={c.id}
                  to={`/clubs/${c.id}`}
                  className="flex items-center gap-3 rounded-2xl border border-[#D7E4F7] bg-white p-3 hover:border-[#34D974]"
                >
                  <div className="h-12 w-12 overflow-hidden rounded-full">
                    <Avatar
                      kind="club"
                      name={c.name}
                      src={c.image_url || ""}
                      size={48}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-[#1F2437]">
                      {c.name}
                    </p>

                    <p className="truncate text-xs text-[#5B6478]">
                      {c.sport} · {c.location}
                    </p>
                  </div>

                  {c.role === "owner" && (
                    <span className="rounded bg-[#1F2437] px-2 py-0.5 text-[10px] font-bold text-white">
                      OWNER
                    </span>
                  )}
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-black text-[#1F2437]">
            Recent posts
          </h2>

          {posts.length === 0 ? (
            <p className="rounded-2xl border border-[#D7E4F7] bg-white p-5 text-center text-sm text-[#5B6478]">
              No posts yet.
            </p>
          ) : (
            <div className="space-y-3">
              {posts.map((p) => (
                <article
                  key={p.id}
                  className="rounded-2xl border border-[#D7E4F7] bg-white p-4"
                >
                  <p className="text-xs text-[#5B6478]">
                    {p.club_name ? `In ${p.club_name} · ` : ""}
                    {timeAgo(p.created_at)}
                  </p>

                  <p className="mt-1 whitespace-pre-line text-[#1F2437]">
                    {p.body}
                  </p>

                  {p.image_url && (
                    <img
                      src={p.image_url}
                      alt=""
                      className="mt-3 max-h-72 w-full rounded-xl object-cover"
                    />
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
