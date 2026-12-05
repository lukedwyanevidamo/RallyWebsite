const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/users?q=ana   (find people to message)
router.get('/', requireAuth, wrap(async (req, res) => {
  const q = (req.query.q || '').trim();
  if (q.length < 2) return res.json([]);
  const [rows] = await db.query(
    'SELECT id, name, avatar_url, level FROM users WHERE name LIKE ? AND id <> ? LIMIT 20',
    [`%${q}%`, req.user.id]
  );
  res.json(rows);
}));

// GET /api/users/:id   (public profile)
router.get('/:id', wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT u.id, u.name, u.avatar_url, u.bio, u.level, u.sports, u.created_at,
            (SELECT COUNT(*) FROM club_members m WHERE m.user_id = u.id) AS club_count,
            (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS post_count,
            (SELECT COUNT(*) FROM game_players gp JOIN games g ON g.id = gp.game_id
              WHERE gp.user_id = u.id AND gp.status = 'joined' AND (gp.attended IS NULL OR gp.attended = 1)
                AND g.status = 'open'
                AND (g.ended_at IS NOT NULL OR g.starts_at < ?)) AS games_played,
            (SELECT AVG(pr.rating) FROM player_ratings pr WHERE pr.ratee_id = u.id) AS avg_rating,
            (SELECT COUNT(*) FROM player_ratings pr WHERE pr.ratee_id = u.id) AS rating_count
     FROM users u WHERE u.id = ?`,
    [new Date(), req.params.id]
  );
  const u = rows[0];
  if (!u) return res.status(404).json({ error: 'User not found' });
  res.json({
    ...u,
    sports: u.sports ? u.sports.split(',').filter(Boolean) : [],
    avg_rating: u.avg_rating === null ? null : Math.round(Number(u.avg_rating) * 10) / 10,
    rating_count: Number(u.rating_count),
  });
}));

// GET /api/users/:id/clubs
router.get('/:id/clubs', wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT c.id, c.name, c.sport, c.location, c.image_url, m.role
     FROM club_members m JOIN clubs c ON c.id = m.club_id
     WHERE m.user_id = ? ORDER BY c.name`,
    [req.params.id]
  );
  res.json(rows);
}));

module.exports = router;