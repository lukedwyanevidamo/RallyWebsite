import { BrowserRouter, Navigate, Routes, Route, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import HomePage from "./pages/HomePage";
import FeedPage from "./pages/FeedPage";
import InboxPage from "./pages/InboxPage";
import AuthPage from "./pages/AuthPage";
import { useAuth } from "./context/AuthContext";
import MyClubsPage from "./pages/MyClubsPage";
import ClubPage from "./pages/ClubPage";
import GamePage from "./pages/GamePage";
import ProfilePage from "./pages/ProfilePage";
import NotificationsPage from "./pages/NotificationsPage";
import NetworkPage from "./pages/NetworkPage";
import HistoryPage from "./pages/HistoryPage";
import StatsPage from "./pages/StatsPage";
import SettingsPage from "./pages/SettingsPage";
import HelpPage from "./pages/HelpPage";
import ChatDock from "./components/ChatDock";
import MessengerPage from "./pages/MessengerPage";
import FindGamesPage from "./pages/FindGamesPage";
import VenuesPage from "./pages/VenuesPage";
import VenuePage from "./pages/VenuePage";
import LeaderboardPage from "./pages/LeaderboardPage";
import AdminPage from "./pages/AdminPage";

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <p className="p-8 text-center text-[#5B6478]">Loading...</p>;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}

// Only admins get in; everyone else is sent home.
// (The API checks the role too, so this is just a friendlier screen.)
function RequireAdmin({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="p-8 text-center text-[#5B6478]">Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "admin") return <Navigate to="/" replace />;
  return children;
}

function ComingSoon() {
  const { pathname } = useLocation();
  const title = pathname.replace("/", "").replaceAll("-", " ") || "Page";
  return (
    <main className="grid min-h-[60vh] place-items-center bg-[#F0F6FE] p-8">
      <div className="text-center">
        <h1 className="text-3xl font-black capitalize text-[#1F2437]">{title}</h1>
        <p className="mt-2 text-[#5B6478]">This page is coming soon.</p>
      </div>
    </main>
  );
}

const guarded = (page) => <RequireAuth>{page}</RequireAuth>;

export default function App() {
  const { unread } = useAuth();

  return (
    <BrowserRouter>
      <Navbar unreadCount={unread} />
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="/" element={guarded(<HomePage />)} />
        <Route path="/feed" element={guarded(<FeedPage />)} />
        <Route path="/inbox" element={guarded(<InboxPage />)} />
        <Route path="/messages" element={guarded(<MessengerPage />)} />
        <Route path="/messages/:userId" element={guarded(<MessengerPage />)} />
        <Route path="/profile" element={guarded(<ProfilePage />)} />
        <Route path="/users/:id" element={guarded(<ProfilePage />)} />
        <Route path="/notifications" element={guarded(<NotificationsPage />)} />
        <Route path="/my-clubs" element={guarded(<MyClubsPage />)} />
        <Route path="/clubs/:id" element={guarded(<ClubPage />)} />
        <Route path="/games/:id" element={guarded(<GamePage />)} />
        <Route path="/games" element={guarded(<FindGamesPage />)} />
        <Route path="/venues" element={guarded(<VenuesPage />)} />
        <Route path="/venues/:id" element={guarded(<VenuePage />)} />
        <Route path="/my-network" element={guarded(<NetworkPage />)} />
        <Route path="/my-history" element={guarded(<HistoryPage />)} />
        <Route path="/statistics" element={guarded(<StatsPage />)} />
        <Route path="/settings" element={guarded(<SettingsPage />)} />
        <Route path="/leaderboard" element={guarded(<LeaderboardPage />)} />
        <Route path="/help" element={guarded(<HelpPage />)} />
        <Route path="/admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
        <Route path="*" element={<p className="p-8">Page not found.</p>} />
      </Routes>
      <ChatDock />
    </BrowserRouter>
  );
}