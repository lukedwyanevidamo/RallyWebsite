const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const num = (v) => Number(v) || 0;

// GET /api/me/stats
router.get('/stats', requireAuth, wrap(async (req, res) => {
  const uid = req.user.id;
  const now = new Date();
  const sixAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [[clubs]] = await db.query(
    "SELECT COUNT(*) AS joined, COALESCE(SUM(role = 'owner'), 0) AS owned FROM club_members WHERE user_id = ?",
    [uid]
  );

  const [[games]] = await db.query(
    `SELECT COALESCE(SUM(g.starts_at < ?), 0) AS played,
            COALESCE(SUM(g.starts_at >= ?), 0) AS upcoming,
            COALESCE(SUM(g.host_id = ?), 0) AS hosted
     FROM game_players p JOIN games g ON g.id = p.game_id
     WHERE p.user_id = ? AND p.status = 'joined' AND g.status = 'open'`,
    [now, now, uid, uid]
  );

  const [[paid]] = await db.query(
    `SELECT COALESCE(SUM(g.fee), 0) AS spent
     FROM game_players p JOIN games g ON g.id = p.game_id
     WHERE p.user_id = ? AND p.status = 'joined' AND p.paid = 1 AND g.host_id <> ? AND g.status = 'open'`,
    [uid, uid]
  );

  const [[posts]] = await db.query(
    `SELECT (SELECT COUNT(*) FROM posts WHERE user_id = ?) AS count,
            (SELECT COUNT(*) FROM post_likes l JOIN posts p ON p.id = l.post_id WHERE p.user_id = ?) AS likes,
            (SELECT COUNT(*) FROM comments cm JOIN posts p ON p.id = cm.post_id WHERE p.user_id = ?) AS comments`,
    [uid, uid, uid]
  );

  const [months] = await db.query(
    `SELECT DATE_FORMAT(g.starts_at, '%Y-%m') AS ym, COUNT(*) AS n
     FROM game_players p JOIN games g ON g.id = p.game_id
     WHERE p.user_id = ? AND p.status = 'joined' AND g.status = 'open' AND g.starts_at < ? AND g.starts_at >= ?
     GROUP BY ym`,
    [uid, now, sixAgo]
  );

  const byMonth = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    byMonth.push({
      ym,
      label: d.toLocaleString('en-US', { month: 'short' }),
      n: num(months.find((m) => m.ym === ym)?.n),
    });
  }

  const [bySport] = await db.query(
    `SELECT c.sport, COUNT(*) AS n
     FROM game_players p JOIN games g ON g.id = p.game_id JOIN clubs c ON c.id = g.club_id
     WHERE p.user_id = ? AND p.status = 'joined' AND g.status = 'open' AND g.starts_at < ?
     GROUP BY c.sport ORDER BY n DESC LIMIT 6`,
    [uid, now]
  );

  const [topClubs] = await db.query(
    `SELECT c.id, c.name, COUNT(*) AS n
     FROM game_players p JOIN games g ON g.id = p.game_id JOIN clubs c ON c.id = g.club_id
     WHERE p.user_id = ? AND p.status = 'joined' AND g.status = 'open' AND g.starts_at < ?
     GROUP BY c.id ORDER BY n DESC LIMIT 5`,
    [uid, now]
  );

  const [teammates] = await db.query(
    `SELECT u.id, u.name, u.avatar_url, COUNT(*) AS n
     FROM game_players a
     JOIN game_players b ON b.game_id = a.game_id AND b.user_id <> a.user_id AND b.status = 'joined'
     JOIN games g ON g.id = a.game_id
     JOIN users u ON u.id = b.user_id
     WHERE a.user_id = ? AND a.status = 'joined' AND g.status = 'open' AND g.starts_at < ?
     GROUP BY u.id ORDER BY n DESC LIMIT 5`,
    [uid, now]
  );

  // Attendance statistics
  const [[att]] = await db.query(
    `SELECT COALESCE(SUM(p.attended = 1), 0) AS present,
            COALESCE(SUM(p.attended IS NOT NULL), 0) AS marked
     FROM game_players p JOIN games g ON g.id = p.game_id
     WHERE p.user_id = ? AND p.status = 'joined' AND g.status = 'open' AND g.starts_at < ?`,
    [uid, now]
  );

  // Match record
  const [[rec]] = await db.query(
    `SELECT COUNT(*) AS matches,
            COALESCE(SUM((mp.team = 'A' AND m.team_a_score > m.team_b_score) OR (mp.team = 'B' AND m.team_b_score > m.team_a_score)), 0) AS wins,
            COALESCE(SUM((mp.team = 'A' AND m.team_a_score < m.team_b_score) OR (mp.team = 'B' AND m.team_b_score < m.team_a_score)), 0) AS losses
     FROM match_players mp JOIN matches m ON m.id = mp.match_id
     WHERE mp.user_id = ? AND m.status = 'done'`,
    [uid]
  );

  // Player rating
  const [[rt]] = await db.query(
    'SELECT AVG(rating) AS avg, COUNT(*) AS n FROM player_ratings WHERE ratee_id = ?',
    [uid]
  );

  res.json({
    clubs: {
      joined: num(clubs.joined),
      owned: num(clubs.owned),
    },

    games: {
      played: num(games.played),
      upcoming: num(games.upcoming),
      hosted: num(games.hosted),
      spent: num(paid.spent),
    },

    posts: {
      count: num(posts.count),
      likes: num(posts.likes),
      comments: num(posts.comments),
    },

    attendance: {
      present: num(att.present),
      marked: num(att.marked),
      rate: num(att.marked)
        ? Math.round((num(att.present) / num(att.marked)) * 100)
        : null,
    },

    record: {
      matches: num(rec.matches),
      wins: num(rec.wins),
      losses: num(rec.losses),
    },

    rating: {
      avg: rt.avg === null ? null : Math.round(Number(rt.avg) * 10) / 10,
      count: num(rt.n),
    },

    by_month: byMonth,

    by_sport: bySport.map((r) => ({
      sport: r.sport,
      n: num(r.n),
    })),

    top_clubs: topClubs.map((r) => ({
      id: r.id,
      name: r.name,
      n: num(r.n),
    })),

    teammates: teammates.map((r) => ({
      ...r,
      n: num(r.n),
    })),
  });
}));

// GET /api/me/history   (games you played or hosted that already happened)
router.get('/history', requireAuth, wrap(async (req, res) => {
  const uid = req.user.id;
  const [rows] = await db.query(
    `SELECT g.id, g.title, g.venue, g.starts_at, g.duration_hours, g.fee, g.slots, g.status,
            c.id AS club_id, c.name AS club_name,
            p.paid, p.attended, (g.host_id = ?) AS is_host,
            EXISTS(SELECT 1 FROM game_ratings r WHERE r.game_id = g.id AND r.rater_id = ?) AS rated,
            (SELECT COUNT(*) FROM game_players x WHERE x.game_id = g.id AND x.status = 'joined') AS joined_count
     FROM game_players p
     JOIN games g ON g.id = p.game_id
     JOIN clubs c ON c.id = g.club_id
     WHERE p.user_id = ? AND p.status = 'joined' AND g.starts_at < ?
     ORDER BY g.starts_at DESC LIMIT 100`,
    [uid, uid, uid, new Date()]
  );
  res.json(
    rows.map((r) => ({
      ...r,
      fee: Number(r.fee),
      paid: !!r.paid,
      is_host: !!r.is_host,
      rated: !!r.rated,
      attended: r.attended === null ? null : !!r.attended,
    }))
  );
}));

// GET /api/me/network
// Only people YOU added; nobody else can see your list
router.get('/network', requireAuth, wrap(async (req, res) => {
  const uid = req.user.id;

  const [rows] = await db.query(
    `SELECT u.id, u.name, u.avatar_url, u.level, u.bio, n.created_at,
            (SELECT COUNT(*) FROM club_members a JOIN club_members b ON b.club_id = a.club_id
              WHERE a.user_id = ? AND b.user_id = u.id) AS shared_clubs,
            (SELECT COUNT(*) FROM game_players a JOIN game_players b ON b.game_id = a.game_id
              WHERE a.user_id = ? AND b.user_id = u.id AND a.status = 'joined' AND b.status = 'joined') AS games_together
     FROM network n JOIN users u ON u.id = n.contact_id
     WHERE n.user_id = ?
     ORDER BY u.name`,
    [uid, uid, uid]
  );

  res.json(rows.map((r) => ({
    ...r,
    shared_clubs: num(r.shared_clubs),
    games_together: num(r.games_together),
  })));
}));

// POST /api/me/network/:id
// Add someone
router.post('/network/:id', requireAuth, wrap(async (req, res) => {
  const target = Number(req.params.id);

  if (!target || target === req.user.id) {
    return res.status(400).json({ error: 'You cannot add yourself' });
  }

  const [found] = await db.query(
    'SELECT id FROM users WHERE id = ?',
    [target]
  );

  if (!found.length) {
    return res.status(404).json({ error: 'User not found' });
  }

  await db.query(
    'INSERT IGNORE INTO network (user_id, contact_id) VALUES (?, ?)',
    [req.user.id, target]
  );

  res.status(201).json({ ok: true });
}));

// DELETE /api/me/network/:id
// Remove someone
router.delete('/network/:id', requireAuth, wrap(async (req, res) => {
  await db.query(
    'DELETE FROM network WHERE user_id = ? AND contact_id = ?',
    [req.user.id, req.params.id]
  );

  res.json({ ok: true });
}));

module.exports = router;