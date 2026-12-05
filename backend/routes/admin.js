const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const HttpError = require('../middleware/httpError');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const num = (v) => Number(v) || 0;

// Every admin route needs a valid login AND an admin role in the database
// (the role is re-checked each time, so removing someone's admin role takes effect at once)
router.use(
  requireAuth,
  wrap(async (req, res, next) => {
    const [rows] = await db.query('SELECT role FROM users WHERE id = ?', [req.user.id]);
    if (!rows[0] || rows[0].role !== 'admin') throw new HttpError(403, 'Admins only');
    next();
  })
);

// GET /api/admin/stats   (summary numbers for the dashboard)
router.get('/stats', wrap(async (req, res) => {
  const monthAgo = new Date();
  monthAgo.setDate(monthAgo.getDate() - 30);

  const [[users]] = await db.query(
    "SELECT COUNT(*) AS total, COALESCE(SUM(role = 'player'), 0) AS players, COALESCE(SUM(role = 'admin'), 0) AS admins FROM users"
  );

  const [[clubs]] = await db.query('SELECT COUNT(*) AS total FROM clubs');

  // Active club = hosted or ran a game in the last 30 days
  const [[active]] = await db.query(
    `SELECT COUNT(DISTINCT club_id) AS n
     FROM games
     WHERE status = 'open' AND COALESCE(started_at, starts_at) >= ?`,
    [monthAgo]
  );

  // Session held = the host started it (or it ended)
  const [[held]] = await db.query(
    "SELECT COUNT(*) AS n FROM games WHERE status = 'open' AND (started_at IS NOT NULL OR ended_at IS NOT NULL)"
  );

  const [[games]] = await db.query(
    "SELECT COUNT(*) AS total, COALESCE(SUM(status = 'cancelled'), 0) AS cancelled FROM games"
  );

  const [[matches]] = await db.query("SELECT COUNT(*) AS n FROM matches WHERE status = 'done'");
  const [[venues]] = await db.query('SELECT COUNT(*) AS n FROM venues');
  const [[posts]] = await db.query('SELECT COUNT(*) AS n FROM posts');

  res.json({
    users: { total: num(users.total), players: num(users.players), admins: num(users.admins) },
    clubs: { total: num(clubs.total), active: num(active.n) },
    games: { total: num(games.total), held: num(held.n), cancelled: num(games.cancelled) },
    matches: num(matches.n),
    venues: num(venues.n),
    posts: num(posts.n),
  });
}));

module.exports = router;