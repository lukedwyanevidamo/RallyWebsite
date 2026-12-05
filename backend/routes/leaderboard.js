const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const SPORTS = ['Badminton', 'Basketball', 'Volleyball', 'Pickleball', 'Futsal', 'Tennis', 'Table Tennis', 'Chess'];
const MIN_RATINGS = 3; // a player needs this many ratings before their average is shown

const num = (v) => Number(v) || 0;
const WIN = "((mp.team = 'A' AND m.team_a_score > m.team_b_score) OR (mp.team = 'B' AND m.team_b_score > m.team_a_score))";
const LOSS = "((mp.team = 'A' AND m.team_a_score < m.team_b_score) OR (mp.team = 'B' AND m.team_b_score < m.team_a_score))";

// Shared filters on games g joined to clubs c
function filters(q, now) {
  // FIX: a game counts once its start time has passed OR it already has a
  // finished match. This avoids dropping games when the server clock (UTC)
  // is behind the time the game was scheduled in local time.
  const where = [
    "g.status = 'open'",
    "(g.starts_at < ? OR EXISTS (SELECT 1 FROM matches mx WHERE mx.game_id = g.id AND mx.status = 'done'))",
  ];
  const params = [now];
  if (q.period === 'month' || q.period === 'year') {
    const from = new Date(now);
    if (q.period === 'month') from.setDate(from.getDate() - 30);
    else from.setFullYear(from.getFullYear() - 1);
    where.push('g.starts_at >= ?');
    params.push(from);
  }
  if (q.club_id) { where.push('g.club_id = ?'); params.push(Number(q.club_id)); }
  if (q.sport && SPORTS.includes(q.sport)) { where.push('c.sport = ?'); params.push(q.sport); }
  return { sql: where.join(' AND '), params };
}

// GET /api/leaderboard?period=all|month|year&sport=&club_id=&sort=games|wins|rating
router.get('/', requireAuth, wrap(async (req, res) => {
  const f = filters(req.query, new Date());

  const [played] = await db.query(
    `SELECT u.id, u.name, u.avatar_url, u.level, COUNT(DISTINCT gp.game_id) AS games
     FROM game_players gp
     JOIN games g ON g.id = gp.game_id
     JOIN clubs c ON c.id = g.club_id
     JOIN users u ON u.id = gp.user_id
     WHERE gp.status = 'joined' AND (gp.attended IS NULL OR gp.attended = 1) AND ${f.sql}
     GROUP BY u.id`,
    f.params
  );
  const [record] = await db.query(
    `SELECT mp.user_id, COUNT(*) AS matches, SUM(${WIN}) AS wins
     FROM match_players mp
     JOIN matches m ON m.id = mp.match_id
     JOIN games g ON g.id = m.game_id
     JOIN clubs c ON c.id = g.club_id
     WHERE m.status = 'done' AND ${f.sql}
     GROUP BY mp.user_id`,
    f.params
  );
  const [ratings] = await db.query(
    `SELECT pr.ratee_id AS user_id, AVG(pr.rating) AS avg, COUNT(*) AS n
     FROM player_ratings pr
     JOIN games g ON g.id = pr.game_id
     JOIN clubs c ON c.id = g.club_id
     WHERE ${f.sql}
     GROUP BY pr.ratee_id`,
    f.params
  );

  const rec = new Map(record.map((r) => [r.user_id, r]));
  const rat = new Map(ratings.map((r) => [r.user_id, r]));

  let players = played.map((p) => {
    const r = rec.get(p.id);
    const t = rat.get(p.id);
    const matches = num(r?.matches);
    const wins = num(r?.wins);
    const count = num(t?.n);
    return {
      id: p.id,
      name: p.name,
      avatar_url: p.avatar_url,
      level: p.level,
      games: num(p.games),
      matches,
      wins,
      win_rate: matches ? Math.round((wins / matches) * 100) : null,
      avg_rating: count >= MIN_RATINGS ? Math.round(Number(t.avg) * 10) / 10 : null,
      rating_count: count,
    };
  });

  if (req.query.sort === 'wins') {
    players.sort((a, b) => b.wins - a.wins || (b.win_rate ?? 0) - (a.win_rate ?? 0) || b.games - a.games);
  } else if (req.query.sort === 'rating') {
    players = players
      .filter((p) => p.avg_rating !== null)
      .sort((a, b) => b.avg_rating - a.avg_rating || b.rating_count - a.rating_count);
  } else {
    players.sort((a, b) => b.games - a.games || b.wins - a.wins);
  }

  const [clubs] = await db.query(
    `SELECT c.id, c.name, c.image_url, c.sport, c.location,
            COUNT(DISTINCT g.id) AS games,
            COUNT(DISTINCT gp.user_id) AS players,
            (SELECT COUNT(*) FROM club_members cm WHERE cm.club_id = c.id) AS members
     FROM games g
     JOIN clubs c ON c.id = g.club_id
     LEFT JOIN game_players gp ON gp.game_id = g.id AND gp.status = 'joined'
     WHERE ${f.sql}
     GROUP BY c.id
     ORDER BY games DESC, players DESC
     LIMIT 20`,
    f.params
  );
  const [clubRatings] = await db.query(
    `SELECT g.club_id, AVG(r.session_rating) AS avg, COUNT(*) AS n
     FROM game_ratings r
     JOIN games g ON g.id = r.game_id
     JOIN clubs c ON c.id = g.club_id
     WHERE ${f.sql}
     GROUP BY g.club_id`,
    f.params
  );
  const cr = new Map(clubRatings.map((r) => [r.club_id, r]));

  res.json({
    min_ratings: MIN_RATINGS,
    players: players.slice(0, 50),
    clubs: clubs.map((c) => {
      const r = cr.get(c.id);
      return {
        ...c,
        games: num(c.games),
        players: num(c.players),
        members: num(c.members),
        avg_rating: r ? Math.round(Number(r.avg) * 10) / 10 : null,
        rating_count: num(r?.n),
      };
    }),
  });
}));

// GET /api/leaderboard/recent-matches   (latest results from your clubs)
router.get('/recent-matches', requireAuth, wrap(async (req, res) => {
  const [matches] = await db.query(
    `SELECT m.id, m.round_no, m.court, m.team_a_score, m.team_b_score, m.created_at,
            g.id AS game_id, g.title AS game_title, c.name AS club_name
     FROM matches m
     JOIN games g ON g.id = m.game_id
     JOIN clubs c ON c.id = g.club_id
     WHERE m.status = 'done' AND g.status = 'open' AND g.club_id IN (SELECT club_id FROM club_members WHERE user_id = ?)
     ORDER BY COALESCE(m.ended_at, m.created_at) DESC
     LIMIT 5`,
    [req.user.id]
  );
  if (!matches.length) return res.json([]);

  const [members] = await db.query(
    `SELECT mp.match_id, mp.team, u.name
     FROM match_players mp JOIN users u ON u.id = mp.user_id
     WHERE mp.match_id IN (?)`,
    [matches.map((m) => m.id)]
  );
  const names = (id, t) => members.filter((x) => x.match_id === id && x.team === t).map((x) => x.name);

  res.json(matches.map((m) => ({ ...m, team_a: names(m.id, 'A'), team_b: names(m.id, 'B') })));
}));

module.exports = router;
module.exports.WIN = WIN;
module.exports.LOSS = LOSS;