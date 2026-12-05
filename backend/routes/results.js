
const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const HttpError = require('../middleware/httpError');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { sendRatePromptFor } = require('../jobs/reminders');
const { sportConfig } = require('../config/sports');
const { START_EARLY_MS, endsAt, phaseOf } = require('../utils/gamePhase');

const router = express.Router();
const STATUSES = ['queued', 'playing', 'done'];

async function loadGame(id) {
  const [rows] = await db.query(
    `SELECT g.*, c.owner_id AS club_owner_id, c.sport AS sport
     FROM games g JOIN clubs c ON c.id = g.club_id
     WHERE g.id = ?`,
    [id]
  );
  if (!rows[0]) throw new HttpError(404, 'Game not found');
  return rows[0];
}

const canManage = (g, u) => !!u && (u.role === 'admin' || g.host_id === u.id || g.club_owner_id === u.id);

function requirePhase(g, ...allowed) {
  const p = phaseOf(g);
  if (allowed.includes(p)) return p;

  const msg = {
    cancelled: 'This game was cancelled',
    upcoming: 'The session has not started yet',
    waiting: 'The host has not started the session yet',
    live: 'The session is still going',
    finished: 'The session has ended',
  }[p];

  throw new HttpError(400, msg);
}

async function joinedPlayers(gameId) {
  const [rows] = await db.query(
    `SELECT p.user_id AS id, p.attended, u.name, u.avatar_url
     FROM game_players p JOIN users u ON u.id = p.user_id
     WHERE p.game_id = ? AND p.status = 'joined' ORDER BY u.name`,
    [gameId]
  );
  return rows.map((r) => ({
    ...r,
    attended: r.attended === null ? null : !!r.attended
  }));
}

// Players already on court or in the queue
async function activePlayerIds(conn, gameId) {
  const [rows] = await conn.query(
    `SELECT mp.user_id FROM match_players mp JOIN matches m ON m.id = mp.match_id
     WHERE m.game_id = ? AND m.status IN ('queued', 'playing')`,
    [gameId]
  );
  return new Set(rows.map((r) => r.user_id));
}

// Highest score allowed, by how the sport is scored
const MAX_SCORE = { points: 300, sets: 5, result: 1 };

// Reads and checks both scores for this game's sport
function readScores(game, a, b) {
  const scoring = sportConfig(game.sport).scoring;
  const max = MAX_SCORE[scoring] ?? 99;
  const sa = parseInt(a, 10);
  const sb = parseInt(b, 10);
  const ok = (n) => Number.isInteger(n) && n >= 0 && n <= max;

  if (scoring === 'result') {
    // win = 1-0, draw = 1-1, loss = 0-1
    if (!ok(sa) || !ok(sb) || (sa === 0 && sb === 0)) {
      throw new HttpError(400, 'Pick a result: win, draw or loss');
    }
  } else if (!ok(sa) || !ok(sb)) {
    throw new HttpError(400, `Enter both scores (0 to ${max})`);
  }

  return [sa, sb];
}

const ids = (v) => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(Boolean))];

async function checkTeams(game, a, b) {
  const cfg = sportConfig(game.sport);
  const max = Math.max(...cfg.teamSizes);

  if (!a.length || !b.length) {
    throw new HttpError(400, 'Put at least one player on each team');
  }

  if (a.length > max || b.length > max) {
    throw new HttpError(400, `${cfg.label} teams can have at most ${max} player${max === 1 ? '' : 's'}`);
  }

  if (a.some((id) => b.includes(id))) {
    throw new HttpError(400, 'A player cannot be on both teams');
  }

  const present = new Set(
    (await joinedPlayers(game.id))
      .filter((p) => p.attended !== false)
      .map((p) => p.id)
  );

  if (![...a, ...b].every((id) => present.has(id))) {
    throw new HttpError(400, 'Only present players in this game can be on a team');
  }
}

async function createMatch(game, { a, b, status, court, sa, sb, userId }) {
  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    // Lock the game so two quick taps can't put the same player in two matches
    await conn.query('SELECT id FROM games WHERE id = ? FOR UPDATE', [game.id]);

    if (status !== 'done') {
      const busy = await activePlayerIds(conn, game.id);

      if ([...a, ...b].some((id) => busy.has(id))) {
        throw new HttpError(409, 'Someone you picked is already on court or in the queue');
      }
    }

    const [[{ n }]] = await conn.query(
      'SELECT COUNT(*) + 1 AS n FROM matches WHERE game_id = ?',
      [game.id]
    );

    const now = new Date();

    const [r] = await conn.query(
      `INSERT INTO matches
        (game_id, round_no, court, status, team_a_score, team_b_score, started_at, ended_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        game.id,
        Number(n),
        court || null,
        status,
        status === 'done' ? sa : null,
        status === 'done' ? sb : null,
        status === 'queued' ? null : now,
        status === 'done' ? now : null,
        userId,
      ]
    );

    const rows = [
      ...a.map((id) => [r.insertId, id, 'A']),
      ...b.map((id) => [r.insertId, id, 'B'])
    ];

    await conn.query(
      'INSERT INTO match_players (match_id, user_id, team) VALUES ?',
      [rows]
    );

    await conn.commit();
    return r.insertId;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// GET /api/games/:id/results
router.get('/:id/results', optionalAuth, wrap(async (req, res) => {
  const game = await loadGame(req.params.id);
  const manage = canManage(game, req.user);
  const phase = phaseOf(game);
  const players = await joinedPlayers(game.id);

  const [matches] = await db.query(
    'SELECT * FROM matches WHERE game_id = ? ORDER BY round_no, id',
    [game.id]
  );

  let members = [];

  if (matches.length) {
    [members] = await db.query(
      `SELECT mp.match_id, mp.team, u.id, u.name, u.avatar_url
       FROM match_players mp JOIN users u ON u.id = mp.user_id
       WHERE mp.match_id IN (?)`,
      [matches.map((m) => m.id)]
    );
  }

  const team = (matchId, t) =>
    members
      .filter((x) => x.match_id === matchId && x.team === t)
      .map(({ id, name, avatar_url }) => ({ id, name, avatar_url }));

  const [[summary]] = await db.query(
    'SELECT AVG(session_rating) AS avg, COUNT(*) AS n FROM game_ratings WHERE game_id = ?',
    [game.id]
  );

  const me = req.user
    ? players.find((p) => p.id === req.user.id)
    : null;

  let myRating = null;

  if (me) {
    const [[r]] = await db.query(
      'SELECT session_rating, comment FROM game_ratings WHERE game_id = ? AND rater_id = ?',
      [game.id, req.user.id]
    );

    if (r) {
      const [peer] = await db.query(
        'SELECT ratee_id, rating FROM player_ratings WHERE game_id = ? AND rater_id = ?',
        [game.id, req.user.id]
      );

      myRating = {
        session_rating: r.session_rating,
        comment: r.comment,
        players: Object.fromEntries(peer.map((x) => [x.ratee_id, x.rating])),
      };
    }
  }

  res.json({
    phase,
    starts_at: game.started_at || game.starts_at,
    scheduled_at: game.starts_at,
    ends_at: endsAt(game),
    ended_at: game.ended_at,
    can_manage: manage,
    can_rate: !!me && phase === 'finished' && me.attended !== false,

    // Everyone sees who is absent on the live board; only the host can change it
    players,

    matches: matches.map((m) => ({
      id: m.id,
      round_no: m.round_no,
      court: m.court,
      status: m.status,
      team_a_score: m.team_a_score,
      team_b_score: m.team_b_score,
      started_at: m.started_at,
      ended_at: m.ended_at,
      team_a: team(m.id, 'A'),
      team_b: team(m.id, 'B'),
    })),

    session_avg: summary.avg === null ? null : Number(summary.avg),
    session_count: Number(summary.n),
    my_rating: myRating,
  });
}));

// POST /api/games/:id/matches
router.post('/:id/matches', requireAuth, wrap(async (req, res) => {
  const game = await loadGame(req.params.id);

  if (!canManage(game, req.user)) {
    throw new HttpError(403, 'Only the host can make matches');
  }

  const phase = requirePhase(game, 'live', 'finished');

  const status = STATUSES.includes(req.body.status)
    ? req.body.status
    : 'done';

  if (phase === 'finished' && status !== 'done') {
    throw new HttpError(400, 'The session has ended. You can only add finished results now.');
  }

  const a = ids(req.body.team_a);
  const b = ids(req.body.team_b);

  await checkTeams(game, a, b);

  let sa = null;
  let sb = null;

  if (status === 'done') {
    [sa, sb] = readScores(game, req.body.team_a_score, req.body.team_b_score);
  }

  const id = await createMatch(game, {
    a,
    b,
    status,
    court: String(req.body.court || '').trim().slice(0, 40),
    sa,
    sb,
    userId: req.user.id,
  });

  res.status(201).json({ id });
}));

// POST /api/games/:id/matches/auto
// Picks the present players who have played the least and are not on court or queued
router.post('/:id/matches/auto', requireAuth, wrap(async (req, res) => {
  const game = await loadGame(req.params.id);

  if (!canManage(game, req.user)) {
    throw new HttpError(403, 'Only the host can make matches');
  }

  requirePhase(game, 'live');

  const cfg = sportConfig(game.sport);
  const asked = Number(req.body.team_size);
  const size = cfg.teamSizes.includes(asked)
    ? asked
    : game.team_size || cfg.teamSize;

  const need = size * 2;

  const players = await joinedPlayers(game.id);
  const busy = await activePlayerIds(db, game.id);

  const [counts] = await db.query(
    `SELECT mp.user_id, COUNT(*) AS n, MAX(m.ended_at) AS last
     FROM match_players mp JOIN matches m ON m.id = mp.match_id
     WHERE m.game_id = ? AND m.status = 'done'
     GROUP BY mp.user_id`,
    [game.id]
  );

  const played = new Map(counts.map((r) => [r.user_id, r]));

  const pool = players
    .filter((p) => p.attended !== false && !busy.has(p.id))
    .map((p) => {
      const c = played.get(p.id);

      return {
        id: p.id,
        n: Number(c?.n || 0),
        last: c?.last ? new Date(c.last).getTime() : 0,
        r: Math.random(),
      };
    })
    // Fewest matches first, then whoever has rested longest, then random
    .sort((x, y) => x.n - y.n || x.last - y.last || x.r - y.r);

  if (pool.length < need) {
    throw new HttpError(
      400,
      `Need ${need} free players for this format. Only ${pool.length} are not playing or queued.`
    );
  }

  const picked = pool.slice(0, need).map((p) => p.id);

  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }

  const id = await createMatch(game, {
    a: picked.slice(0, size),
    b: picked.slice(size),
    status: 'queued',
    court: '',
    userId: req.user.id,
  });

  res.status(201).json({ id });
}));

// PATCH /api/games/:id/matches/:matchId
router.patch('/:id/matches/:matchId', requireAuth, wrap(async (req, res) => {
  const game = await loadGame(req.params.id);

  if (!canManage(game, req.user)) {
    throw new HttpError(403, 'Only the host can update matches');
  }

  const phase = requirePhase(game, 'live', 'finished');

  const [[match]] = await db.query(
    'SELECT * FROM matches WHERE id = ? AND game_id = ?',
    [req.params.matchId, game.id]
  );

  if (!match) throw new HttpError(404, 'Match not found');

  const now = new Date();

  if (req.body.action === 'start') {
    if (phase !== 'live') {
      throw new HttpError(400, 'The session has ended');
    }

    if (match.status !== 'queued') {
      throw new HttpError(400, 'This match already started');
    }

    const court = String(req.body.court || '').trim().slice(0, 40) || null;

    await db.query(
      "UPDATE matches SET status = 'playing', started_at = ?, court = COALESCE(?, court) WHERE id = ?",
      [now, court, match.id]
    );
  } else if (req.body.action === 'finish') {
    if (match.status === 'done') {
      throw new HttpError(400, 'This match is already finished');
    }

    const [sa, sb] = readScores(
      game,
      req.body.team_a_score,
      req.body.team_b_score
    );

    await db.query(
      `UPDATE matches SET status = 'done', team_a_score = ?, team_b_score = ?,
              started_at = COALESCE(started_at, ?), ended_at = ?
       WHERE id = ?`,
      [sa, sb, now, now, match.id]
    );
  } else {
    throw new HttpError(400, 'Unknown action');
  }

  res.json({ ok: true });
}));

// DELETE /api/games/:id/matches/:matchId
router.delete('/:id/matches/:matchId', requireAuth, wrap(async (req, res) => {
  const game = await loadGame(req.params.id);

  if (!canManage(game, req.user)) {
    throw new HttpError(403, 'Only the host can remove matches');
  }

  const [r] = await db.query(
    'DELETE FROM matches WHERE id = ? AND game_id = ?',
    [req.params.matchId, game.id]
  );

  if (!r.affectedRows) throw new HttpError(404, 'Match not found');

  res.json({ ok: true });
}));

// POST /api/games/:id/start   (host starts the live session)
router.post('/:id/start', requireAuth, wrap(async (req, res) => {
  const game = await loadGame(req.params.id);

  if (!canManage(game, req.user)) {
    throw new HttpError(403, 'Only the host can start the session');
  }

  const phase = phaseOf(game);

  if (phase === 'live') {
    throw new HttpError(400, 'The session already started');
  }

  requirePhase(game, 'upcoming', 'waiting');

  if (
    phase === 'upcoming' &&
    Date.now() < new Date(game.starts_at).getTime() - START_EARLY_MS
  ) {
    throw new HttpError(
      400,
      'You can start the session up to 60 minutes before the scheduled time'
    );
  }

  const [r] = await db.query(
    'UPDATE games SET started_at = ? WHERE id = ? AND started_at IS NULL',
    [
      new Date(),
      game.id,
    ]
  );

  if (!r.affectedRows) {
    throw new HttpError(409, 'The session already started');
  }

  await db.query(
    `INSERT INTO messages
      (recipient_id, sender_id, club_id, game_id, category, subject, body)
     SELECT p.user_id, ?, ?, ?, 'activity', 'Session started', ?
     FROM game_players p
     WHERE p.game_id = ? AND p.status = 'joined' AND p.user_id <> ?`,
    [
      req.user.id,
      game.club_id,
      game.id,
      `${game.title} is live now. Open the game to follow the matches.`,
      game.id,
      req.user.id,
    ]
  );

  res.json({ ok: true });
}));

// POST /api/games/:id/end   (host ends the live session early)
router.post('/:id/end', requireAuth, wrap(async (req, res) => {
  const game = await loadGame(req.params.id);

  if (!canManage(game, req.user)) {
    throw new HttpError(403, 'Only the host can end the session');
  }

  requirePhase(game, 'live');

  const [[{ n }]] = await db.query(
    "SELECT COUNT(*) AS n FROM matches WHERE game_id = ? AND status = 'playing'",
    [game.id]
  );

  if (Number(n) > 0) {
    throw new HttpError(
      409,
      `Finish or remove the ${n} match${Number(n) === 1 ? '' : 'es'} still on court first`
    );
  }

  await db.query(
    "DELETE FROM matches WHERE game_id = ? AND status = 'queued'",
    [game.id]
  );

  await db.query(
    'UPDATE games SET ended_at = ? WHERE id = ?',
    [new Date(), game.id]
  );

  await sendRatePromptFor(game);

  res.json({ ok: true });
}));

// PUT /api/games/:id/attendance
router.put('/:id/attendance', requireAuth, wrap(async (req, res) => {
  const game = await loadGame(req.params.id);

  if (!canManage(game, req.user)) {
    throw new HttpError(403, 'Only the host can mark attendance');
  }

  requirePhase(game, 'live', 'finished');

  const marks = req.body.attended || {};

  for (const p of await joinedPlayers(game.id)) {
    if (!(String(p.id) in marks)) continue;

    const v = marks[p.id];

    await db.query(
      'UPDATE game_players SET attended = ? WHERE game_id = ? AND user_id = ?',
      [v === null ? null : v ? 1 : 0, game.id, p.id]
    );
  }

  res.json({ ok: true });
}));

// POST /api/games/:id/rating
router.post('/:id/rating', requireAuth, wrap(async (req, res) => {
  const game = await loadGame(req.params.id);

  requirePhase(game, 'finished');

  const players = await joinedPlayers(game.id);
  const me = players.find((p) => p.id === req.user.id);

  if (!me) {
    throw new HttpError(403, 'Only players in this game can rate it');
  }

  if (me.attended === false) {
    throw new HttpError(403, 'You were marked absent from this game');
  }

  const session = parseInt(req.body.session_rating, 10);

  if (!(session >= 1 && session <= 5)) {
    throw new HttpError(400, 'Rate the session from 1 to 5 stars');
  }

  const comment = String(req.body.comment || '').trim().slice(0, 500) || null;

  const valid = new Set(players.map((p) => p.id));
  valid.delete(req.user.id);

  const peer = Object.entries(req.body.players || {})
    .map(([id, v]) => [Number(id), parseInt(v, 10)])
    .filter(([id, v]) => valid.has(id) && v >= 1 && v <= 5);

  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO game_ratings
        (game_id, rater_id, session_rating, comment)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         session_rating = VALUES(session_rating),
         comment = VALUES(comment)`,
      [game.id, req.user.id, session, comment]
    );

    await conn.query(
      'DELETE FROM player_ratings WHERE game_id = ? AND rater_id = ?',
      [game.id, req.user.id]
    );

    if (peer.length) {
      await conn.query(
        'INSERT INTO player_ratings (game_id, rater_id, ratee_id, rating) VALUES ?',
        [peer.map(([id, v]) => [game.id, req.user.id, id, v])]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  res.json({ ok: true });
}));

module.exports = router;
