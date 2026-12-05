const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const num = (v) => Number(v) || 0;

// A game "happened" if it ended (even early) or its start time has passed
const HAPPENED = '(g.ended_at IS NOT NULL OR g.starts_at < ?)';
// Players count as present unless the host marked them absent
const PRESENT = '(p.attended IS NULL OR p.attended = 1)';

// GET /api/me/stats
router.get('/stats', requireAuth, wrap(async (req, res) => {
  const uid = req.user.id;
  const now = new Date();
  const sixAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [[clubs]] = await db.query(
    "SELECT COUNT(*) AS joined, COALESCE(SUM(role = 'owner'), 0) AS owned FROM club_members WHERE user_id = ?",
    [uid]
  );

  // played = past games you showed up for, missed = past games you were marked absent from
  const [[games]] = await db.query(
    `SELECT COALESCE(SUM(${HAPPENED} AND ${PRESENT}), 0) AS played,
            COALESCE(SUM(${HAPPENED} AND p.attended = 0), 0) AS missed,
            COALESCE(SUM(g.ended_at IS NULL AND g.starts_at >= ?), 0) AS upcoming,
            COALESCE(SUM(g.host_id = ?), 0) AS hosted
     FROM game_players p JOIN games g ON g.id = p.game_id
     WHERE p.user_id = ? AND p.status = 'joined' AND g.status = 'open'`,
    [now, now, now, uid, uid]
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
     WHERE p.user_id = ? AND p.status = 'joined' AND ${PRESENT} AND g.status = 'open'
       AND ${HAPPENED} AND g.starts_at >= ?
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
     WHERE p.user_id = ? AND p.status = 'joined' AND ${PRESENT} AND g.status = 'open' AND ${HAPPENED}
     GROUP BY c.sport ORDER BY n DESC LIMIT 6`,
    [uid, now]
  );

  const [topClubs] = await db.query(
    `SELECT c.id, c.name, COUNT(*) AS n
     FROM game_players p JOIN games g ON g.id = p.game_id JOIN clubs c ON c.id = g.club_id
     WHERE p.user_id = ? AND p.status = 'joined' AND ${PRESENT} AND g.status = 'open' AND ${HAPPENED}
     GROUP BY c.id ORDER BY n DESC LIMIT 5`,
    [uid, now]
  );

  const [teammates] = await db.query(
    `SELECT u.id, u.name, u.avatar_url, COUNT(*) AS n
     FROM game_players p
     JOIN game_players b ON b.game_id = p.game_id AND b.user_id <> p.user_id AND b.status = 'joined'
       AND (b.attended IS NULL OR b.attended = 1)
     JOIN games g ON g.id = p.game_id
     JOIN users u ON u.id = b.user_id
     WHERE p.user_id = ? AND p.status = 'joined' AND ${PRESENT} AND g.status = 'open' AND ${HAPPENED}
     GROUP BY u.id ORDER BY n DESC LIMIT 5`,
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

  // Attendance: showed up ÷ all past games (unmarked counts as present)
  const played = num(games.played);
  const missed = num(games.missed);
  const total = played + missed;

  res.json({
    clubs: {
      joined: num(clubs.joined),
      owned: num(clubs.owned),
    },

    games: {
      played,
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
      present: played,
      missed,
      total,
      rate: total ? Math.round((played / total) * 100) : null,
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

// GET /api/me/history   (games you played or hosted that already happened, including ones ended early)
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
     WHERE p.user_id = ? AND p.status = 'joined' AND ${HAPPENED}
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

module.exports = router;