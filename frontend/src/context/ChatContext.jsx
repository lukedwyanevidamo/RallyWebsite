import { createContext, useCallback, useContext, useState } from "react";

const ChatContext = createContext(null);
const MAX_WINDOWS = 3;

export function ChatProvider({ children }) {
  const [windows, setWindows] = useState([]); // { id, name, avatar_url, minimized }

  const openChat = useCallback((p) => {
    setWindows((list) => {
      if (list.some((w) => w.id === p.id)) {
        return list.map((w) => (w.id === p.id ? { ...w, minimized: false } : w));
      }
      return [...list, { id: p.id, name: p.name, avatar_url: p.avatar_url || null, minimized: false }].slice(-MAX_WINDOWS);
    });
  }, []);

  const closeChat = useCallback((id) => setWindows((list) => list.filter((w) => w.id !== id)), []);

  const toggleMinimize = useCallback(
    (id) => setWindows((list) => list.map((w) => (w.id === id ? { ...w, minimized: !w.minimized } : w))),
    []
  );

  // First click opens the popup. Clicking again while it is open goes to the full Messenger page.
  const messageUser = (p, navigate) => {
    const existing = windows.find((w) => w.id === p.id);
    if (existing && !existing.minimized) {
      closeChat(p.id);
      navigate(`/messages/${p.id}`);
      return;
    }
    openChat(p);
  };

  return (
    <ChatContext.Provider value={{ windows, openChat, closeChat, toggleMinimize, messageUser }}>
      {children}
    </ChatContext.Provider>
  );
}

export const useChat = () => useContext(ChatContext);