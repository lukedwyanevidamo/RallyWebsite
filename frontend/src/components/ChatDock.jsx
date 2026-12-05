import { useLocation, useNavigate } from "react-router-dom";
import { Face } from "./Face";
import { MessageInput, MessageList } from "./ChatParts";
import { useThread } from "../hooks/useThread";
import { useChat } from "../context/ChatContext";
import { useAuth } from "../context/AuthContext";

function ChatWindow({ w }) {
  const { user: me } = useAuth();
  const { closeChat, toggleMinimize } = useChat();
  const navigate = useNavigate();
  const { user: person, messages, error, send } = useThread(w.id, !w.minimized);

  const name = person?.name || w.name;
  const avatar = person?.avatar_url ?? w.avatar_url;

  const expand = (e) => {
    e.stopPropagation();
    closeChat(w.id);
    navigate(`/messages/${w.id}`);
  };

  const iconBtn = "rounded-full px-2 py-1 text-sm font-bold text-[#5B6478] hover:bg-[#E3ECF8]";

  return (
    <div className="w-80 overflow-hidden rounded-t-xl border border-b-0 border-[#D7E4F7] bg-white shadow-2xl">
      <div
        onClick={() => toggleMinimize(w.id)}
        className="flex cursor-pointer items-center gap-2 border-b border-[#E3ECF8] px-3 py-2 hover:bg-[#F0F6FE]"
      >
        <Face name={name} src={avatar} size={32} />
        <p className="min-w-0 flex-1 truncate text-sm font-bold text-[#1F2437]">{name}</p>
        <button title="Open in Messenger" onClick={expand} className={iconBtn}>
          ⤢
        </button>
        <button
          title={w.minimized ? "Restore" : "Minimize"}
          onClick={(e) => {
            e.stopPropagation();
            toggleMinimize(w.id);
          }}
          className={iconBtn}
        >
          {w.minimized ? "▢" : "—"}
        </button>
        <button
          title="Close"
          onClick={(e) => {
            e.stopPropagation();
            closeChat(w.id);
          }}
          className={iconBtn}
        >
          ✕
        </button>
      </div>

      {!w.minimized && (
        <div className="flex h-80 flex-col">
          {error && <p className="px-3 pt-2 text-xs font-semibold text-[#8A2F10]">{error}</p>}
          <MessageList messages={messages} meId={me?.id} person={person || w} className="flex-1 px-3 py-3" />
          <MessageInput onSend={send} autoFocus />
        </div>
      )}
    </div>
  );
}

export default function ChatDock() {
  const { user } = useAuth();
  const { windows } = useChat();
  const { pathname } = useLocation();

  // The full Messenger page replaces the popups
  if (!user || pathname.startsWith("/messages") || windows.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-0 right-4 z-40 flex items-end gap-3">
      {windows.map((w) => (
        <div key={w.id} className="pointer-events-auto">
          <ChatWindow w={w} />
        </div>
      ))}
    </div>
  );
}