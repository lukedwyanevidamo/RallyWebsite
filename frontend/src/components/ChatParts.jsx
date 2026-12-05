import { useEffect, useRef, useState } from "react";
import { Face } from "./Face";

export function MessageList({ messages, meId, person, className = "", size = 28 }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  return (
    <div ref={ref} className={`overflow-y-auto ${className}`}>
      {messages.length === 0 && (
        <p className="py-6 text-center text-sm text-[#8A94AB]">
          Say hi to {person?.name?.split(" ")[0] || "them"} 👋
        </p>
      )}
      <div className="space-y-1.5">
        {messages.map((m, i) => {
          const mine = m.sender_id === meId;
          const next = messages[i + 1];
          const showFace = !mine && (!next || next.sender_id !== m.sender_id);
          return (
            <div key={m.id} className={`flex items-end gap-2 ${mine ? "justify-end" : "justify-start"}`}>
              {!mine &&
                (showFace ? (
                  <Face name={person?.name || "?"} src={person?.avatar_url} size={size} />
                ) : (
                  <span style={{ width: size }} className="shrink-0" />
                ))}
              <p
                title={new Date(m.created_at).toLocaleString()}
                className={`max-w-[75%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${
                  mine ? "bg-[#3B3BDB] text-white" : "bg-[#E3ECF8] text-[#1F2437]"
                }`}
              >
                {m.body}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MessageInput({ onSend, autoFocus = false }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSend(body);
      setText("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="border-t border-[#E3ECF8] p-2">
      {error && <p className="mb-1 px-2 text-xs font-semibold text-[#8A2F10]">{error}</p>}
      <div className="flex items-center gap-2">
        <input
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Aa"
          maxLength={2000}
          className="min-w-0 flex-1 rounded-full bg-[#F0F6FE] px-4 py-2 text-sm text-[#1F2437] outline-none focus:ring-2 focus:ring-[#3B3BDB]"
        />
        <button
          disabled={busy || !text.trim()}
          className="rounded-full bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </form>
  );
}