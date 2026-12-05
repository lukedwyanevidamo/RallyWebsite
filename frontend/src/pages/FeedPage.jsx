
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PostImage } from "../components/Placeholders";
import { Face } from "../components/Face";
import FriendButton from "../components/FriendButton";
import { useFriends } from "../hooks/useFriends";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { timeAgo } from "../services/format";

const filters = ["All", "Clubs", "Network"];

function Comments({ postId, user, onCountChange }) {
  const [list, setList] = useState(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.comments(postId).then(setList).catch((e) => setError(e.message));
  }, [postId]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;

    try {
      await api.addComment(postId, text.trim());
      setText("");
      const fresh = await api.comments(postId);
      setList(fresh);
      onCountChange(fresh.length);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="mt-3 space-y-3 border-t border-[#E3ECF8] pt-3">
      {list === null && !error && (
        <p className="text-sm text-[#5B6478]">Loading comments...</p>
      )}

      {list?.map((c) => (
        <div key={c.id} className="flex gap-2">
          <Face name={c.author_name} src={c.author_avatar} size={32} />
          <div className="rounded-xl bg-[#F0F6FE] px-3 py-2">
            <p className="text-xs font-bold text-[#1F2437]">
              {c.author_name}{" "}
              <span className="font-normal text-[#5B6478]">
                · {timeAgo(c.created_at)}
              </span>
            </p>
            <p className="text-sm text-[#2B3145]">{c.body}</p>
          </div>
        </div>
      ))}

      {error && <p className="text-sm text-[#C2410C]">{error}</p>}

      {user ? (
        <form onSubmit={send} className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a comment..."
            className="flex-1 rounded-xl border border-[#D7E4F7] px-3 py-2 text-sm outline-none focus:border-[#34D974]"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="rounded-xl bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-40"
          >
            Send
          </button>
        </form>
      ) : (
        <p className="text-sm text-[#5B6478]">
          <Link to="/login" className="font-semibold text-[#3B3BDB]">
            Log in
          </Link>{" "}
          to comment.
        </p>
      )}
    </div>
  );
}

export default function FeedPage() {
  const { user } = useAuth();
  const fileRef = useRef(null);

  const [filter, setFilter] = useState("All");
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [clubId, setClubId] = useState("");
  const [myClubs, setMyClubs] = useState([]);
  const { statusOf, setStatus } = useFriends();
  const [posting, setPosting] = useState(false);
  const [openComments, setOpenComments] = useState({});

  const load = useCallback(async () => {
    try {
      setPosts(await api.posts({ limit: 50 }));
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Reload when the user logs in or out so hearts and visibility are correct
  useEffect(() => {
    load();
  }, [load, user]);

  // Load clubs belonging to the current user
  useEffect(() => {
    if (!user) {
      setMyClubs([]);
      return;
    }

    api.myClubs().then(setMyClubs).catch(() => {});
  }, [user]);

  const visible = posts.filter(
    (p) =>
      filter === "All" ||
      (filter === "Clubs" ? p.club_id : !p.club_id)
  );

  const canPost = draft.trim() && !posting && !uploading;

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";

    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      return setError("Image must be 3 MB or smaller.");
    }

    setUploading(true);
    setError("");

    try {
      setImageUrl(await api.uploadImage(file));
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const publish = async () => {
    if (!canPost) return;

    setPosting(true);

    try {
      await api.createPost({
        body: draft.trim(),
        image_url: imageUrl || undefined,
        club_id: clubId || undefined,
      });

      setDraft("");
      setImageUrl("");
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setPosting(false);
    }
  };

  const toggleLike = async (id) => {
    if (!user) return setError("Log in to like posts.");

    try {
      const r = await api.likePost(id);

      setPosts((list) =>
        list.map((p) =>
          p.id === id
            ? { ...p, liked: r.liked, like_count: r.like_count }
            : p
        )
      );
    } catch (e) {
      setError(e.message);
    }
  };

  const removePost = async (id) => {
    if (!window.confirm("Delete this post?")) return;

    try {
      await api.deletePost(id);
      setPosts((list) => list.filter((p) => p.id !== id));
    } catch (e) {
      setError(e.message);
    }
  };

  const setCommentCount = (id, n) =>
    setPosts((list) =>
      list.map((p) =>
        p.id === id ? { ...p, comment_count: n } : p
      )
    );

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <section className="bg-[#34D974] px-4 pt-8">
        <div className="mx-auto max-w-3xl pb-6 text-center">
          <h1 className="text-2xl font-black uppercase text-[#1F2437]">
            Feed
          </h1>
          <p className="mt-1 text-sm text-[#1F2437]/70">
            Updates from your clubs and the people you added
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 pb-24">
        {/* Filter pills */}
        <div className="flex gap-2 py-4">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-full px-5 py-2 text-sm font-bold ${
                filter === f
                  ? "bg-[#34D974] text-[#1F2437]"
                  : "bg-white text-[#1F2437] hover:bg-[#E1F9EB]"
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]"
          >
            {error}
          </p>
        )}

        {/* Composer */}
        {user ? (
          <div className="mb-4 rounded-2xl border border-[#D7E4F7] bg-white p-4">
            <div className="flex gap-3">
              <Face name={user.name} src={user.avatar_url} size={40} />
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Share something..."
                className="w-full resize-none rounded-xl border border-[#D7E4F7] p-3 text-sm outline-none focus:border-[#34D974]"
              />
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={pickPhoto}
              className="hidden"
            />

            {imageUrl && (
              <div className="relative mt-3">
                <PostImage src={imageUrl} alt="Post preview" />
                <button
                  onClick={() => setImageUrl("")}
                  aria-label="Remove photo"
                  className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[#1F2437] text-sm text-white"
                >
                  ×
                </button>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="rounded-full px-3 py-1.5 text-sm font-semibold text-[#0A8A66] hover:bg-[#E1F9EB] disabled:opacity-60"
                >
                  {uploading
                    ? "Uploading..."
                    : imageUrl
                      ? "📷 Change photo"
                      : "📷 Photo"}
                </button>

                <select
                  value={clubId}
                  onChange={(e) => setClubId(e.target.value)}
                  aria-label="Post to"
                  className="rounded-full border border-[#D7E4F7] bg-white px-3 py-1.5 text-sm font-semibold text-[#1F2437]"
                >
                  <option value="">Friends</option>
                  {myClubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={publish}
                disabled={!canPost}
                className="rounded-xl bg-[#3B3BDB] px-5 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-40"
              >
                {posting ? "Posting..." : "Post"}
              </button>
            </div>
          </div>
        ) : (
          <div className="mb-4 rounded-2xl border border-[#D7E4F7] bg-white p-5 text-center text-sm text-[#5B6478]">
            <Link to="/login" className="font-bold text-[#3B3BDB]">
              Log in
            </Link>{" "}
            or{" "}
            <Link to="/signup" className="font-bold text-[#3B3BDB]">
              sign up
            </Link>{" "}
            to post, like and comment.
          </div>
        )}

        {/* Posts */}
        <div className="space-y-4">
          {loading && (
            <p className="py-10 text-center text-[#5B6478]">
              Loading feed...
            </p>
          )}

          {!loading && visible.length === 0 && (
            <p className="py-10 text-center text-[#5B6478]">
              {!user
                ? "Log in to see posts from your friends and clubs."
                : filter === "Network"
                  ? "Nothing here yet. Add friends from their profile or in My Network to see their posts."
                  : filter === "Clubs"
                    ? "Nothing here yet. Join a club to see its posts."
                    : "Nothing here yet. Add friends or join a club to fill your feed."}
            </p>
          )}

          {visible.map((post) => {
            const mine = user && post.user_id === user.id;
            const canDelete = mine || user?.role === "admin";

            return (
              <article
                key={post.id}
                className="rounded-2xl border border-[#D7E4F7] bg-white p-5"
              >
                <header className="flex items-center gap-3">
                  <Link to={`/users/${post.user_id}`}>
                    <Face
                      name={post.author_name}
                      src={post.author_avatar}
                      size={44}
                    />
                  </Link>

                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/users/${post.user_id}`}
                      className="block truncate font-bold leading-tight text-[#1F2437] hover:underline"
                    >
                      {post.author_name}
                    </Link>

                    <p className="text-xs text-[#5B6478]">
                      {post.club_name ? (
                        <>
                          In{" "}
                          <Link
                            to={`/clubs/${post.club_id}`}
                            className="font-semibold hover:underline"
                          >
                            {post.club_name}
                          </Link>
                        </>
                      ) : (
                        "Network"
                      )}{" "}
                      · {timeAgo(post.created_at)}
                    </p>
                  </div>

                  {user && !mine && (
                    <FriendButton
                      compact
                      personId={post.user_id}
                      status={statusOf(post.user_id)}
                      onChange={(s) => setStatus(post.user_id, s)}
                    />
                  )}

                  {canDelete && (
                    <button
                      onClick={() => removePost(post.id)}
                      className="shrink-0 text-xs font-semibold text-[#E0562B] hover:underline"
                    >
                      Delete
                    </button>
                  )}
                </header>

                <p className="mt-4 whitespace-pre-wrap leading-7 text-[#2B3145]">
                  {post.body}
                </p>

                {post.image_url && (
                  <div className="mt-4">
                    <PostImage
                      src={post.image_url}
                      alt={`Photo from ${post.author_name}`}
                    />
                  </div>
                )}

                <footer className="mt-4 flex gap-6 border-t border-[#E3ECF8] pt-3 text-sm font-semibold text-[#5B6478]">
                  <button
                    onClick={() => toggleLike(post.id)}
                    className={
                      post.liked
                        ? "text-[#3B3BDB]"
                        : "hover:text-[#3B3BDB]"
                    }
                  >
                    {post.liked ? "♥" : "♡"} {post.like_count}
                  </button>

                  <button
                    onClick={() =>
                      setOpenComments((o) => ({
                        ...o,
                        [post.id]: !o[post.id],
                      }))
                    }
                    className="hover:text-[#0A8A66]"
                  >
                    💬 {post.comment_count}
                  </button>
                </footer>

                {openComments[post.id] && (
                  <Comments
                    postId={post.id}
                    user={user}
                    onCountChange={(n) =>
                      setCommentCount(post.id, n)
                    }
                  />
                )}
              </article>
            );
          })}
        </div>
      </div>

      {/* Floating action button */}
      <button
        onClick={() =>
          window.scrollTo({ top: 0, behavior: "smooth" })
        }
        aria-label="New post"
        className="fixed bottom-6 right-6 grid h-14 w-14 place-items-center rounded-full bg-[#3B3BDB] text-3xl text-white shadow-lg hover:bg-[#2E2EB8]"
      >
        +
      </button>
    </main>
  );
}
