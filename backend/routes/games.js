
const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const HttpError = require('../middleware/httpError');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { sportConfig } = require('../config/sports');
const { START_EARLY_MS, endsAt, phaseOf } = require('../utils/gamePhase');

const router = express.Router();
const LEVELS = ['all', 'beginner', 'intermediate', 'advanced', 'professional'];
const MODES = ['onsite', 'online'];

// The first "?" is the current user's id (for my_status)
const GAME_SELECT = `
  SELECT g.id, g.club_id, g.host_id, g.title, g.venue, g.venue_id, g.starts_at, g.duration_hours,
         g.level, g.slots, g.fee, g.payment_mode, g.payment_method, g.payment_account,
         g.notes, g.status, g.ended_at, g.started_at, g.format, g.team_size,
         c.name AS club_name, c.image_url AS club_image, c.owner_id AS club_owner_id,
         c.sport, c.location AS club_location,
         v.name AS venue_name, v.address AS venue_address, v.city AS venue_city,
         h.name AS host_name,
         (SELECT COUNT(*) FROM game_players p WHERE p.game_id = g.id AND p.status = 'joined') AS joined_count,
         (SELECT COUNT(*) FROM game_players p WHERE p.game_id = g.id AND p.status = 'waitlist') AS waitlist_count,
         (SELECT COUNT(*) FROM game_players p WHERE p.game_id = g.id AND p.status = 'requested') AS request_count,
         (SELECT p.status FROM game_players p WHERE p.game_id = g.id AND p.user_id = ?) AS my_status
  FROM games g
  JOIN clubs c ON c.id = g.club_id
  JOIN users h ON h.id = g.host_id
  LEFT JOIN venues v ON v.id = g.venue_id`;

// Payment account details are only shown to people who need them
const shape = (g, showPay = false) => {
  const cfg = sportConfig(g.sport);
  const phase = phaseOf(g);

  const out = {
    ...g,
    fee: Number(g.fee),
    format: g.format || cfg.format,
    team_size: g.team_size || cfg.teamSize,
    scoring: cfg.scoring,
    unit: cfg.unit,
    team_sizes: cfg.teamSizes,
    phase,
    is_live: phase === 'live',
    ends_at: endsAt(g),
    start_opens_at: new Date(new Date(g.starts_at).getTime() - START_EARLY_MS),
  };

  if (!showPay) delete out.payment_account;
  return out;
};

const canManage = (game, user) =>
  user.role === 'admin' || game.host_id === user.id || game.club_owner_id === user.id;

async function loadGame(id, uid = 0) {
  const [rows] = await db.query(`${GAME_SELECT} WHERE g.id = ?`, [uid, id]);
  return rows[0] || null;
}

async function loadManageable(req) {
  const game = await loadGame(req.params.id);
  if (!game) throw new HttpError(404, 'Game not found');
  if (!canManage(game, req.user)) throw new HttpError(403, 'Only the host or club owner can do that');
  return game;
}

// Activity message linked to a game, so the inbox can open it
function notify(conn, to, from, clubId, subject, body, gameId = null) {
  return conn.query(
    "INSERT INTO messages (recipient_id, sender_id, club_id, game_id, category, subject, body) VALUES (?, ?, ?, ?, 'activity', ?, ?)",
    [to, from, clubId, gameId, subject, body]
  );
}

// Validates and merges request fields with the existing game (for edits)
function parseFields(b, base = {}, sport = '') {
  const cfg = sportConfig(sport);
  const title = String(b.title ?? base.title ?? '').trim();
  const startsAt = new Date(b.starts_at ?? base.starts_at);
  const slots = parseInt(b.slots ?? base.slots, 10);
  const fee = Number(b.fee ?? base.fee ?? 0);
  const duration = parseInt(b.duration_hours ?? base.duration_hours ?? 2, 10);
  const level = b.level ?? base.level ?? 'all';
  const teamSize = parseInt(b.team_size ?? base.team_size ?? cfg.teamSize, 10);
  const format = String(b.format ?? base.format ?? cfg.format);
  let mode = b.payment_mode ?? base.payment_mode ?? 'onsite';
  const method = String(b.payment_method ?? base.payment_method ?? '').trim() || null;
  const account = String(b.payment_account ?? base.payment_account ?? '').trim() || null;

  const venueRaw = b.venue_id !== undefined ? b.venue_id : base.venue_id;
  const venueId = venueRaw ? Number(venueRaw) : null;

  if (!title) throw new HttpError(400, 'Game title is required');
  if (Number.isNaN(startsAt.getTime())) throw new HttpError(400, 'Pick a valid date and time');
  if (!(slots >= 2 && slots <= 100)) throw new HttpError(400, 'Slots must be between 2 and 100');
  if (!(fee >= 0)) throw new HttpError(400, 'Enter a valid fee');
  if (!(duration >= 1 && duration <= 12)) throw new HttpError(400, 'Duration must be 1 to 12 hours');
  if (!LEVELS.includes(level)) throw new HttpError(400, 'Invalid skill level');
  if (!cfg.teamSizes.includes(teamSize)) {
    throw new HttpError(400, `${cfg.label} games use ${cfg.teamSizes.join(', ')} players per side`);
  }
  if (!cfg.formats.includes(format)) throw new HttpError(400, 'That format is not available for this sport');
  if (!MODES.includes(mode)) throw new HttpError(400, 'Invalid payment mode');

  if (fee === 0) mode = 'onsite'; // nothing to pay online
  if (mode === 'online' && (!method || !account)) {
    throw new HttpError(400, 'Add a payment method and account details so players know where to pay');
  }

  return {
    title,
    venue: String(b.venue ?? base.venue ?? '').trim() || null,
    venueId,
    startsAt,
    duration,
    level,
    teamSize,
    format,
    slots,
    fee,
    paymentMode: mode,
    paymentMethod: mode === 'online' ? method : null,
    paymentAccount: mode === 'online' ? account : null,
    notes: String(b.notes ?? base.notes ?? '').trim() || null,
  };
}

async function checkVenue(id) {
  if (!id) return;

  const [rows] = await db.query('SELECT id FROM venues WHERE id = ?', [id]);

  if (!rows.length) {
    throw new HttpError(400, 'That venue is no longer listed. Pick another one.');
  }
}

// Moves people from the waitlist into any open slots, oldest first
async function promoteWaitlist(conn, game) {
  const [[{ n }]] = await conn.query(
    "SELECT COUNT(*) AS n FROM game_players WHERE game_id = ? AND status = 'joined'",
    [game.id]
  );

  const open = game.slots - n;
  if (open <= 0) return;

  const [next] = await conn.query(
    "SELECT user_id FROM game_players WHERE game_id = ? AND status = 'waitlist' ORDER BY id LIMIT ?",
    [game.id, open]
  );

  for (const row of next) {
    await conn.query(
      "UPDATE game_players SET status = 'joined' WHERE game_id = ? AND user_id = ?",
      [game.id, row.user_id]
    );

    await notify(
      conn,
      row.user_id,
      game.host_id,
      game.club_id,
      'You are in!',
      `A slot opened in ${game.title}. You moved up from the waitlist.`,
      game.id
    );
  }
}

// Runs fn inside a transaction that locks the game row, so two people can't take the last slot at once
async function withGameLock(gameId, fn) {
  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query('SELECT * FROM games WHERE id = ? FOR UPDATE', [gameId]);

    if (!rows[0]) throw new HttpError(404, 'Game not found');

    const result = await fn(conn, rows[0]);

    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// GET /api/games?club_id=&past=1&mine=1   (upcoming by default)
router.get('/', optionalAuth, wrap(async (req, res) => {
  const { club_id, past, mine, q } = req.query;
  const uid = req.user?.id || 0;

  // Upcoming = not started yet, or live right now (not ended and before its end time)
  const where = [
    past
      ? '(g.starts_at < ? OR g.started_at IS NOT NULL)'
      : "g.status = 'open' AND g.ended_at IS NULL AND DATE_ADD(COALESCE(g.started_at, g.starts_at), INTERVAL g.duration_hours HOUR) > ?",
  ];

  const params = [uid, new Date()];

  if (club_id) {
    where.push('g.club_id = ?');
    params.push(club_id);
  }

  const text = String(q || '').trim();

  if (text) {
    const like = `%${text}%`;

    where.push(
      '(g.title LIKE ? OR g.venue LIKE ? OR c.name LIKE ? OR c.location LIKE ? OR v.name LIKE ? OR v.city LIKE ?)'
    );

    params.push(like, like, like, like, like, like);
  }

  if (req.query.venue_id) {
    where.push('g.venue_id = ?');
    params.push(req.query.venue_id);
  }

  const asDate = (v) => {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  if (req.query.sport) {
    where.push('LOWER(c.sport) = LOWER(?)');
    params.push(String(req.query.sport));
  }

  if (req.query.level) {
    where.push("(g.level = ? OR g.level = 'all')");
    params.push(String(req.query.level));
  }

  const from = req.query.from && asDate(req.query.from);
  if (from) {
    where.push('g.starts_at >= ?');
    params.push(from);
  }

  const to = req.query.to && asDate(req.query.to);
  if (to) {
    where.push('g.starts_at < ?');
    params.push(to);
  }

  if (req.query.max_fee !== undefined && req.query.max_fee !== '' && !Number.isNaN(Number(req.query.max_fee))) {
    where.push('g.fee <= ?');
    params.push(Number(req.query.max_fee));
  }

  if (req.query.open) {
    where.push(
      "(SELECT COUNT(*) FROM game_players op WHERE op.game_id = g.id AND op.status = 'joined') < g.slots"
    );
  }

  if (mine && uid) {
    where.push('EXISTS(SELECT 1 FROM game_players mp WHERE mp.game_id = g.id AND mp.user_id = ?)');
    params.push(uid);
  }

  const [rows] = await db.query(
    `${GAME_SELECT} WHERE ${where.join(' AND ')} ORDER BY g.starts_at ${past ? 'DESC' : 'ASC'} LIMIT 50`,
    params
  );

  res.json(rows.map((g) => shape(g)));
}));

// GET /api/games/:id   (roster; paid, receipts and requests only for the host/owner)
router.get('/:id', optionalAuth, wrap(async (req, res) => {
  const game = await loadGame(req.params.id, req.user?.id || 0);

  if (!game) throw new HttpError(404, 'Game not found');

  const manage = !!req.user && canManage(game, req.user);

  const [rows] = await db.query(
    `SELECT p.user_id, p.status, p.paid, p.receipt_url, p.receipt_at, u.name, u.avatar_url
     FROM game_players p
     JOIN users u ON u.id = p.user_id
     WHERE p.game_id = ?
     ORDER BY p.id`,
    [game.id]
  );

  const mine = req.user ? rows.find((p) => p.user_id === req.user.id) : null;

  const showPay = manage || (mine && ['requested', 'joined'].includes(mine.status));

  const person = (p) => ({
    user_id: p.user_id,
    name: p.name,
    avatar_url: p.avatar_url,
    ...(manage ? { paid: !!p.paid, receipt_url: p.receipt_url, receipt_at: p.receipt_at } : {}),
  });

  const shaped = shape(game, showPay);

  res.json({
    ...shaped,
    can_start:
      manage &&
      (shaped.phase === 'waiting' ||
        (shaped.phase === 'upcoming' && Date.now() >= new Date(shaped.start_opens_at).getTime())),
    players: rows.filter((p) => p.status === 'joined').map(person),
    waitlist: rows.filter((p) => p.status === 'waitlist').map(person),
    requests: manage ? rows.filter((p) => p.status === 'requested').map(person) : [],
    my_receipt_url: mine?.receipt_url || null,
    can_manage: manage,
  });
}));

// POST /api/games   (club owner only)
router.post('/', requireAuth, wrap(async (req, res) => {
  if (!req.body.club_id) {
    throw new HttpError(400, 'Pick a club to host this game in');
  }

  const [clubs] = await db.query('SELECT id, name, owner_id, sport FROM clubs WHERE id = ?', [req.body.club_id]);

  const club = clubs[0];

  if (!club) throw new HttpError(404, 'Club not found');

  if (club.owner_id !== req.user.id && req.user.role !== 'admin') {
    throw new HttpError(403, 'Only the club owner can host games');
  }

  const f = parseFields(req.body, {}, club.sport);
  await checkVenue(f.venueId);

  if (f.startsAt.getTime() < Date.now()) {
    throw new HttpError(400, 'Pick a date and time in the future');
  }

  const conn = await db.getConnection();
  let gameId;

  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO games (
        club_id, host_id, title, venue, venue_id, starts_at, duration_hours, level, format, team_size, slots, fee,
        payment_mode, payment_method, payment_account, notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        club.id,
        req.user.id,
        f.title,
        f.venue,
        f.venueId,
        f.startsAt,
        f.duration,
        f.level,
        f.format,
        f.teamSize,
        f.slots,
        f.fee,
        f.paymentMode,
        f.paymentMethod,
        f.paymentAccount,
        f.notes,
      ]
    );

    gameId = result.insertId;

    // The host takes the first slot
    await conn.query(
      "INSERT INTO game_players (game_id, user_id, status, paid) VALUES (?, ?, 'joined', 1)",
      [gameId, req.user.id]
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  // Tell the club's members (shows in their Clubs inbox tab)
  const when = f.startsAt.toLocaleString('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  await db.query(
    `INSERT INTO messages (recipient_id, sender_id, club_id, game_id, category, subject, body)
     SELECT user_id, ?, ?, ?, 'club', ?, ?
     FROM club_members
     WHERE club_id = ? AND user_id <> ?`,
    [req.user.id, club.id, gameId, `New game in ${club.name}`, `${f.title} · ${when}`, club.id, req.user.id]
  );

  res.status(201).json({ id: gameId });
}));

// PUT /api/games/:id
router.put('/:id', requireAuth, wrap(async (req, res) => {
  const game = await loadManageable(req);

  if (game.status === 'cancelled') {
    throw new HttpError(400, 'This game was cancelled');
  }

  if (game.started_at) {
    throw new HttpError(400, 'The session already started, so this game can no longer be edited');
  }

  const f = parseFields(req.body, game, game.sport);
  await checkVenue(f.venueId);

  await withGameLock(game.id, async (conn, locked) => {
    const [[{ n }]] = await conn.query(
      "SELECT COUNT(*) AS n FROM game_players WHERE game_id = ? AND status = 'joined'",
      [game.id]
    );

    if (f.slots < n) {
      throw new HttpError(400, `Slots cannot be fewer than the ${n} players already joined`);
    }

    await conn.query(
      `UPDATE games
       SET reminder_sent_at = IF(starts_at <> ?, NULL, reminder_sent_at),
           title = ?, venue = ?, venue_id = ?, starts_at = ?, duration_hours = ?, level = ?, format = ?, team_size = ?, slots = ?, fee = ?,
           payment_mode = ?, payment_method = ?, payment_account = ?, notes = ?
       WHERE id = ?`,
      [
        f.startsAt,
        f.title,
        f.venue,
        f.venueId,
        f.startsAt,
        f.duration,
        f.level,
        f.format,
        f.teamSize,
        f.slots,
        f.fee,
        f.paymentMode,
        f.paymentMethod,
        f.paymentAccount,
        f.notes,
        game.id,
      ]
    );

    // More slots means people on the waitlist can move up
    await promoteWaitlist(conn, {
      ...locked,
      title: f.title,
      slots: f.slots,
    });

    await conn.query(
      `INSERT INTO messages (recipient_id, sender_id, club_id, game_id, category, subject, body)
       SELECT user_id, ?, ?, ?, 'activity', 'Game updated', ?
       FROM game_players
       WHERE game_id = ? AND status = 'joined' AND user_id <> ?`,
      [req.user.id, game.club_id, game.id, `${f.title} was updated. Check the new details.`, game.id, req.user.id]
    );
  });

  res.json({ ok: true });
}));

// POST /api/games/:id/cancel
router.post('/:id/cancel', requireAuth, wrap(async (req, res) => {
  const game = await loadManageable(req);

  if (game.status === 'cancelled') {
    throw new HttpError(400, 'Already cancelled');
  }

  if (game.started_at) {
    throw new HttpError(400, 'The session already started. End it instead of cancelling.');
  }

  await db.query("UPDATE games SET status = 'cancelled' WHERE id = ?", [game.id]);

  await db.query(
    `INSERT INTO messages (recipient_id, sender_id, club_id, game_id, category, subject, body)
     SELECT user_id, ?, ?, ?, 'activity', 'Game cancelled', ?
     FROM game_players
     WHERE game_id = ? AND user_id <> ?`,
    [req.user.id, game.club_id, game.id, `${game.title} was cancelled by the organizer.`, game.id, req.user.id]
  );

  res.json({ ok: true });
}));

// POST /api/games/:id/join
//  pay on site:    takes a slot, or the waitlist when full
//  pay online:     sends a request (status "requested"); the host confirms after the receipt
router.post('/:id/join', requireAuth, wrap(async (req, res) => {
  const status = await withGameLock(req.params.id, async (conn, game) => {
    if (game.status !== 'open') {
      throw new HttpError(400, 'This game was cancelled');
    }

    if (game.started_at || new Date(game.starts_at) < new Date()) {
      throw new HttpError(400, 'This game already started');
    }

    const [exists] = await conn.query('SELECT 1 FROM game_players WHERE game_id = ? AND user_id = ?', [
      game.id,
      req.user.id,
    ]);

    if (exists.length) {
      throw new HttpError(409, 'You are already on this game');
    }

    const [[me]] = await conn.query('SELECT name FROM users WHERE id = ?', [req.user.id]);

    if (game.payment_mode === 'online') {
      await conn.query("INSERT INTO game_players (game_id, user_id, status) VALUES (?, ?, 'requested')", [
        game.id,
        req.user.id,
      ]);

      await notify(
        conn,
        game.host_id,
        req.user.id,
        game.club_id,
        'Request to join',
        `${me.name} requested to join ${game.title}. They will send a payment receipt.`,
        game.id
      );

      return 'requested';
    }

    const [[{ n }]] = await conn.query(
      "SELECT COUNT(*) AS n FROM game_players WHERE game_id = ? AND status = 'joined'",
      [game.id]
    );

    const result = n < game.slots ? 'joined' : 'waitlist';

    await conn.query('INSERT INTO game_players (game_id, user_id, status) VALUES (?, ?, ?)', [
      game.id,
      req.user.id,
      result,
    ]);

    if (game.host_id !== req.user.id) {
      await notify(
        conn,
        game.host_id,
        req.user.id,
        game.club_id,
        result === 'joined' ? 'New player' : 'New waitlist entry',
        `${me.name} ${result === 'joined' ? 'joined' : 'joined the waitlist for'} ${game.title}`,
        game.id
      );
    }

    return result;
  });

  res.status(201).json({ status });
}));

// DELETE /api/games/:id/join   (leave or cancel your request; the first person on the waitlist moves up)
router.delete('/:id/join', requireAuth, wrap(async (req, res) => {
  await withGameLock(req.params.id, async (conn, game) => {
    if (game.host_id === req.user.id) {
      throw new HttpError(400, 'Hosts cannot leave their own game. Cancel it instead.');
    }

    const [r] = await conn.query('DELETE FROM game_players WHERE game_id = ? AND user_id = ?', [
      game.id,
      req.user.id,
    ]);

    if (!r.affectedRows) {
      throw new HttpError(400, 'You are not on this game');
    }

    await promoteWaitlist(conn, game);
  });

  res.json({ status: null });
}));

// POST /api/games/:id/receipt   { receipt_url }   (a requester sends their payment receipt)
router.post('/:id/receipt', requireAuth, wrap(async (req, res) => {
  const url = String(req.body.receipt_url || '').trim();

  if (!url) {
    throw new HttpError(400, 'Upload a receipt photo first');
  }

  await withGameLock(req.params.id, async (conn, game) => {
    if (game.payment_mode !== 'online') {
      throw new HttpError(400, 'This game is paid on site');
    }

    if (game.status !== 'open') {
      throw new HttpError(400, 'This game was cancelled');
    }

    const [r] = await conn.query(
      "UPDATE game_players SET receipt_url = ?, receipt_at = NOW() WHERE game_id = ? AND user_id = ? AND status = 'requested'",
      [url, game.id, req.user.id]
    );

    if (!r.affectedRows) {
      throw new HttpError(400, 'Request to join first, or your slot is already confirmed');
    }

    const [[me]] = await conn.query('SELECT name FROM users WHERE id = ?', [req.user.id]);

    await notify(
      conn,
      game.host_id,
      req.user.id,
      game.club_id,
      'Receipt uploaded',
      `${me.name} sent a payment receipt for ${game.title}. Open the game to confirm their slot.`,
      game.id
    );
  });

  res.json({ ok: true });
}));

// POST /api/games/:id/players/:userId/confirm   (host confirms a paid request)
router.post('/:id/players/:userId/confirm', requireAuth, wrap(async (req, res) => {
  await loadManageable(req);

  await withGameLock(req.params.id, async (conn, game) => {
    const target = Number(req.params.userId);

    if (game.status !== 'open') {
      throw new HttpError(400, 'This game was cancelled');
    }

    const [rows] = await conn.query(
      'SELECT status, receipt_url FROM game_players WHERE game_id = ? AND user_id = ? FOR UPDATE',
      [game.id, target]
    );

    const p = rows[0];

    if (!p || p.status !== 'requested') {
      throw new HttpError(404, 'No pending request from this player');
    }

    if (!p.receipt_url) {
      throw new HttpError(400, 'This player has not uploaded a receipt yet');
    }

    const [[{ n }]] = await conn.query(
      "SELECT COUNT(*) AS n FROM game_players WHERE game_id = ? AND status = 'joined'",
      [game.id]
    );

    if (n >= game.slots) {
      throw new HttpError(409, 'The game is full. Raise the slots or remove a player first');
    }

    await conn.query("UPDATE game_players SET status = 'joined', paid = 1 WHERE game_id = ? AND user_id = ?", [
      game.id,
      target,
    ]);

    await notify(
      conn,
      target,
      req.user.id,
      game.club_id,
      'Slot confirmed',
      `Payment received. You are in ${game.title}!`,
      game.id
    );
  });

  res.json({ ok: true });
}));

// PATCH /api/games/:id/players/:userId   { paid }   (payment tracking for pay-on-site games)
router.patch('/:id/players/:userId', requireAuth, wrap(async (req, res) => {
  await loadManageable(req);

  await db.query('UPDATE game_players SET paid = ? WHERE game_id = ? AND user_id = ?', [
    req.body.paid ? 1 : 0,
    req.params.id,
    req.params.userId,
  ]);

  res.json({ ok: true });
}));

// DELETE /api/games/:id/players/:userId   (host removes a player or declines a request)
router.delete('/:id/players/:userId', requireAuth, wrap(async (req, res) => {
  await loadManageable(req);

  await withGameLock(req.params.id, async (conn, game) => {
    const target = Number(req.params.userId);

    if (target === game.host_id) {
      throw new HttpError(400, 'You cannot remove the host');
    }

    const [found] = await conn.query('SELECT status FROM game_players WHERE game_id = ? AND user_id = ?', [
      game.id,
      target,
    ]);

    if (!found.length) {
      throw new HttpError(404, 'Player not found on this game');
    }

    await conn.query('DELETE FROM game_players WHERE game_id = ? AND user_id = ?', [game.id, target]);

    await promoteWaitlist(conn, game);

    const declined = found[0].status === 'requested';

    await notify(
      conn,
      target,
      req.user.id,
      game.club_id,
      declined ? 'Request declined' : 'Removed from a game',
      declined ? `Your request to join ${game.title} was declined.` : `You were removed from ${game.title}.`,
      game.id
    );
  });

  res.json({ ok: true });
}));

module.exports = router;
