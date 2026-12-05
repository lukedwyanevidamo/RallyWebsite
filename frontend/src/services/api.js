const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const getToken = () => localStorage.getItem('rally_token');
export const saveSession = ({ token, user }) => {
  localStorage.setItem('rally_token', token);
  localStorage.setItem('rally_user', JSON.stringify(user));
};
export const clearSession = () => {
  localStorage.removeItem('rally_token');
  localStorage.removeItem('rally_user');
};

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

const qs = (params = {}) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return s ? `?${s}` : '';
};

export const api = {
  // auth
  register: (b) => request('/auth/register', { method: 'POST', body: b }),
  login: (b) => request('/auth/login', { method: 'POST', body: b }),
  me: () => request('/auth/me'),
  updateMe: (b) => request('/auth/me', { method: 'PUT', body: b }),
  // clubs
  clubs: (f) => request(`/clubs${qs(f)}`),
  myClubs: () => request('/clubs/mine'),
  club: (id) => request(`/clubs/${id}`),
  clubMembers: (id) => request(`/clubs/${id}/members`),
  createClub: (b) => request('/clubs', { method: 'POST', body: b }),
  joinClub: (id) => request(`/clubs/${id}/join`, { method: 'POST' }),
  leaveClub: (id) => request(`/clubs/${id}/leave`, { method: 'DELETE' }),
  // feed
  posts: (f) => request(`/posts${qs(f)}`),
  createPost: (b) => request('/posts', { method: 'POST', body: b }),
  likePost: (id) => request(`/posts/${id}/like`, { method: 'POST' }),
  comments: (id) => request(`/posts/${id}/comments`),
  addComment: (id, body) => request(`/posts/${id}/comments`, { method: 'POST', body: { body } }),
  // inbox
  inbox: (tab) => request(`/messages${qs({ tab })}`),
  unreadCount: () => request('/messages/unread-count'),
  markMessage: (id, b) => request(`/messages/${id}`, { method: 'PATCH', body: b }),
  readAll: () => request('/messages/read-all', { method: 'POST' }),
  sendMessage: (b) => request('/messages', { method: 'POST', body: b }),
  searchUsers: (q) => request(`/users${qs({ q })}`),
  user: (id) => request(`/users/${id}`), //added 12/3/2026

  updateClub: (id, b) => request(`/clubs/${id}`, { method: 'PUT', body: b }),
  deleteClub: (id) => request(`/clubs/${id}`, { method: 'DELETE' }),
  removeMember: (id, userId) => request(`/clubs/${id}/members/${userId}`, { method: 'DELETE' }),

    uploadImage: async (file) => {
    const form = new FormData();
    form.append('image', file);
    const res = await fetch(`${BASE}/uploads`, {
      method: 'POST',
      headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.url;
  },

  // games
  games: (f) => request(`/games${qs(f)}`),
  game: (id) => request(`/games/${id}`),
  createGame: (b) => request('/games', { method: 'POST', body: b }),
  updateGame: (id, b) => request(`/games/${id}`, { method: 'PUT', body: b }),
  cancelGame: (id) => request(`/games/${id}/cancel`, { method: 'POST' }),
  startSession: (id) => request(`/games/${id}/start`, { method: 'POST' }),
  joinGame: (id) => request(`/games/${id}/join`, { method: 'POST' }),
  leaveGame: (id) => request(`/games/${id}/join`, { method: 'DELETE' }),
  setPaid: (id, userId, paid) => request(`/games/${id}/players/${userId}`, { method: 'PATCH', body: { paid } }),
  removePlayer: (id, userId) => request(`/games/${id}/players/${userId}`, { method: 'DELETE' }),
  submitReceipt: (id, receipt_url) => request(`/games/${id}/receipt`, { method: 'POST', body: { receipt_url } }),
  confirmPlayer: (id, userId) => request(`/games/${id}/players/${userId}/confirm`, { method: 'POST' }),

  support: (b) => request('/messages/support', { method: 'POST', body: b }),
  changePassword: (b) => request('/auth/password', { method: 'PUT', body: b }),
  changeEmail: (b) => request('/auth/email', { method: 'PUT', body: b }),
  userClubs: (id) => request(`/users/${id}/clubs`),
  stats: () => request('/me/stats'),
  history: () => request('/me/history'),
  //network: () => request('/me/network'),
  //addToNetwork: (id) => request(`/me/network/${id}`, { method: 'POST' }),
  //removeFromNetwork: (id) => request(`/me/network/${id}`, { method: 'DELETE' }),
  conversations: () => request('/chat'),
  thread: (userId) => request(`/chat/${userId}`),
  deletePost: (id) => request(`/posts/${id}`, { method: 'DELETE' }),

  friends: () => request('/friends'),
  friendStatus: () => request('/friends/status'),
  friendRequests: () => request('/friends/requests'),
  searchPeople: (q) => request(`/friends/search?q=${encodeURIComponent(q)}`),
  sendFriendRequest: (id) => request(`/friends/request/${id}`, { method: 'POST' }),
  cancelFriendRequest: (id) => request(`/friends/request/${id}`, { method: 'DELETE' }),
  acceptFriend: (id) => request(`/friends/accept/${id}`, { method: 'POST' }),
  declineFriend: (id) => request(`/friends/decline/${id}`, { method: 'POST' }),
  unfriend: (id) => request(`/friends/${id}`, { method: 'DELETE' }),

    // venues
  venues: (f) => request(`/venues${qs(f)}`),
  venue: (id) => request(`/venues/${id}`),
  canAddVenue: () => request('/venues/can-add'),
  createVenue: (b) => request('/venues', { method: 'POST', body: b }),
  updateVenue: (id, b) => request(`/venues/${id}`, { method: 'PUT', body: b }),
  deleteVenue: (id) => request(`/venues/${id}`, { method: 'DELETE' }),

  // results, ratings, leaderboard
  results: (id) => request(`/games/${id}/results`),
  addMatch: (id, b) => request(`/games/${id}/matches`, { method: 'POST', body: b }),
  deleteMatch: (id, matchId) => request(`/games/${id}/matches/${matchId}`, { method: 'DELETE' }),
  saveAttendance: (id, attended) => request(`/games/${id}/attendance`, { method: 'PUT', body: { attended } }),
  rateGame: (id, b) => request(`/games/${id}/rating`, { method: 'POST', body: b }),
  leaderboard: (f) => request(`/leaderboard${qs(f)}`),
  recentMatches: () => request('/leaderboard/recent-matches'),
  autoMatch: (id, b) => request(`/games/${id}/matches/auto`, { method: 'POST', body: b }),
  updateMatch: (id, matchId, b) => request(`/games/${id}/matches/${matchId}`, { method: 'PATCH', body: b }),
  endSession: (id) => request(`/games/${id}/end`, { method: 'POST' }),

    // admin
  adminStats: () => request('/admin/stats'),
  adminUsers: (q) => request(`/admin/users${qs({ q })}`),
  adminUpdateUser: (id, b) => request(`/admin/users/${id}`, { method: 'PATCH', body: b }),
  adminDeleteUser: (id) => request(`/admin/users/${id}`, { method: 'DELETE' }),
  adminClubs: () => request('/admin/clubs'),
  adminDeleteClub: (id) => request(`/admin/clubs/${id}`, { method: 'DELETE' }),
  adminVenues: () => request('/admin/venues'),
  adminDeleteVenue: (id) => request(`/admin/venues/${id}`, { method: 'DELETE' }),
  adminReports: (status) => request(`/admin/reports${qs({ status })}`),
  dismissReport: (id) => request(`/admin/reports/${id}/dismiss`, { method: 'POST' }),
  removeReported: (id) => request(`/admin/reports/${id}/remove`, { method: 'POST' }),
  report: (b) => request('/reports', { method: 'POST', body: b }),
  
};