import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Icon from "./Icon";

const menuItems = [
  { label: "Profile", to: "/profile", icon: "profile" },
  { label: "Home", to: "/", icon: "home" },
  { label: "Feed", to: "/feed", icon: "feed" },
  { label: "Inbox", to: "/inbox", icon: "inbox" },
  { label: "Notifications", to: "/notifications", icon: "notifications" },
  { label: "My Clubs", to: "/my-clubs", icon: "clubs" },
  { label: "My Network", to: "/my-network", icon: "network" },
  { label: "Venues", to: "/venues", icon: "pin" },
  { label: "My History", to: "/my-history", icon: "history" },
  { label: "Statistics", to: "/statistics", icon: "statistics" },
  { label: "Leaderboard", to: "/leaderboard", icon: "trophy" },
  { label: "Settings", to: "/settings", icon: "settings" },
  { label: "Help", to: "/help", icon: "help" },
];

// Only administrators see this entry
const adminItem = { label: "Admin", to: "/admin", icon: "settings" };

const navLinks = [
  { label: "Home", to: "/", icon: "home" },
  { label: "Feed", to: "/feed", icon: "feed" },
  { label: "Inbox", to: "/inbox", icon: "inbox" },
];

function Badge({ count }) {
  if (!count) return null;
  return (
    <span className="ml-auto rounded-full bg-[#3B3BDB] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function UserMenu({ user, unreadCount, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const items = user.role === "admin" ? [...menuItems, adminItem] : menuItems;

  const initials = user.name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const handle = user.email.split("@")[0];

  useEffect(() => {
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full border-2 border-[#1F2437] bg-white py-1 pl-1 pr-3"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open account menu"
      >
        {user.avatar_url ? (
          <img src={user.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#34D974] text-sm font-bold text-[#1F2437]">
            {initials}
          </span>
        )}
        <span className="text-xs text-[#1F2437]">▾</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white shadow-xl"
        >
          <div className="bg-[#34D974] px-4 py-3">
            <p className="truncate font-bold text-[#1F2437]">{user.name}</p>
            <p className="truncate text-xs text-[#1F2437]/70">@{handle}</p>
          </div>
          <ul className="max-h-[70vh] overflow-y-auto py-1">
            {items.map((item) => (
              <li key={item.label}>
                <NavLink
                  to={item.to}
                  end={item.to === "/"}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-2.5 text-sm font-medium ${
                      isActive
                        ? "bg-[#E1F9EB] text-[#0A8A66]"
                        : "text-[#1F2437] hover:bg-[#E1F9EB] hover:text-[#0A8A66]"
                    }`
                  }
                >
                  <Icon name={item.icon} />
                  {item.label}
                  {item.label === "Inbox" && <Badge count={unreadCount} />}
                </NavLink>
              </li>
            ))}
          </ul>
          <div className="border-t border-[#E3ECF8] py-1">
            <button
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-[#C2410C] hover:bg-[#FDE2DC]"
            >
              <Icon name="logout" />
              Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Navbar({ unreadCount = 0 }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#D7E4F7] bg-white">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
        <Link to={user ? "/" : "/login"} className="text-2xl font-black tracking-tight text-[#1F2437]">
          Rally<span className="text-[#3B3BDB]">.</span>
        </Link>

        {user && (
          <nav className="hidden items-center gap-1 md:flex">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === "/"}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${
                    isActive ? "bg-[#1F2437] text-white" : "text-[#1F2437] hover:bg-[#E1F9EB]"
                  }`
                }
              >
                <Icon name={link.icon} size={17} />
                {link.label}
                {link.label === "Inbox" && <Badge count={unreadCount} />}
              </NavLink>
            ))}
          </nav>
        )}

        {user ? (
          <UserMenu user={user} unreadCount={unreadCount} onLogout={handleLogout} />
        ) : (
          <div className="flex gap-2">
            <Link to="/login" className="rounded-full px-4 py-2 text-sm font-semibold text-[#1F2437] hover:bg-[#E1F9EB]">
              Log in
            </Link>
            <Link to="/signup" className="rounded-full bg-[#3B3BDB] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E2EB8]">
              Sign up
            </Link>
          </div>
        )}
      </div>

      {/* Mobile nav */}
      {user && (
        <nav className="flex border-t border-[#E3ECF8] md:hidden">
          {navLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) =>
                `relative flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-semibold ${
                  isActive ? "border-b-2 border-[#3B3BDB] text-[#1F2437]" : "text-[#5B6478]"
                }`
              }
            >
              <Icon name={link.icon} size={20} />
              {link.label}
              {link.label === "Inbox" && unreadCount > 0 && (
                <span className="absolute right-[30%] top-1 h-2 w-2 rounded-full bg-[#3B3BDB]" />
              )}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}