import { useState } from "react";
import { api } from "../services/api";

// status: "none" | "sent" | "received" | "friends"
export default function FriendButton({ personId, status, onChange, compact = false, allowUnfriend = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (call) => {
    setBusy(true);
    setError("");
    try {
      const r = await call();
      onChange(r?.status || "none");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const size = compact ? "px-3 py-1.5 text-xs" : "px-5 py-2.5 text-sm";
  const base = `shrink-0 rounded-full font-bold disabled:opacity-60 ${size}`;

  let body;
  if (status === "friends") {
    body = allowUnfriend ? (
      <button
        disabled={busy}
        onClick={() => window.confirm("Remove this friend?") && run(() => api.unfriend(personId))}
        className={`${base} bg-[#F0F6FE] text-[#0A8A66] hover:bg-[#E3ECF8]`}
      >
        Friends ✓
      </button>
    ) : (
      <span className={`${base} inline-block text-[#0A8A66]`}>Friends ✓</span>
    );
  } else if (status === "sent") {
    body = (
      <button
        disabled={busy}
        onClick={() => run(() => api.cancelFriendRequest(personId))}
        className={`${base} bg-[#F0F6FE] text-[#5B6478] hover:bg-[#E3ECF8]`}
      >
        Cancel request
      </button>
    );
  } else if (status === "received") {
    body = (
      <>
        <button
          disabled={busy}
          onClick={() => run(() => api.acceptFriend(personId))}
          className={`${base} bg-[#34D974] text-[#1F2437] hover:bg-[#2BC166]`}
        >
          Confirm
        </button>
        <button
          disabled={busy}
          onClick={() => run(() => api.declineFriend(personId))}
          className={`${base} bg-[#F0F6FE] text-[#1F2437] hover:bg-[#E3ECF8]`}
        >
          Delete
        </button>
      </>
    );
  } else {
    body = (
      <button
        disabled={busy}
        onClick={() => run(() => api.sendFriendRequest(personId))}
        className={`${base} ${
          compact
            ? "bg-[#E1F9EB] text-[#0A8A66] hover:bg-[#CFF5DF]"
            : "bg-[#3B3BDB] text-white hover:bg-[#2E2EB8]"
        }`}
      >
        + Add friend
      </button>
    );
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex gap-2">{body}</span>
      {error && <span className="text-xs text-[#C2410C]">{error}</span>}
    </span>
  );
}