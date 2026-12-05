const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const HttpError = require('../middleware/httpError');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();
const num = (v) => Number(v) || 0;

// Every admin route needs a valid login AND an admin role.
// (requireAuth reads the role from the database, so changes take effect at once.)
router.use(requireAuth, requireAdmin);

// MySQL refuses to delete a row that other rows still point to
function blockedByLinks(err, message) {
  if (err && (err.code === 'ER_ROW_IS_REFERENCED_2' || err.errno === 1451)) {
    throw new HttpError(409, message);
  }
  throw err;
}

// ---------------------------------------------------------------------
// STATS
// ---------------------------------------------------------------------

// GET /api/admin/stats
router.get('/stats', wrap(async (req, res) => {
  const monthAgo = new Date();
  monthAgo.setDate(monthAgo.getDate() - 30);

  const [[users]] = await db.query(
    "SELECT COUNT(*) AS total, COALESCE(SUM(role = 'player'), 0) AS players, COALESCE(SUM(role = 'admin'), 0) AS admins, COALESCE(SUM(suspended = 1), 0) AS suspended FROM users"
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
  const [[reports]] = await db.query("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'");

  res.json({
    users: {
      total: num(users.total),
      players: num(users.players),
      admins: num(users.admins),
      suspended: num(users.suspended),
    },
    clubs: { total: num(clubs.total), active: num(active.n) },
    games: { total: num(games.total), held: num(held.n), cancelled: num(games.cancelled) },
    matches: num(matches.n),
    venues: num(venues.n),
    posts: num(posts.n),
    open_reports: num(reports.n),
  });
}));

// ---------------------------------------------------------------------
// USERS
// ---------------------------------------------------------------------

// GET /api/admin/users?q=
router.get('/users', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const params = [];
  let where = '';
  if (q) {
    where = 'WHERE u.name LIKE ? OR u.email LIKE ?';
    params.push(`%${q}%`, `%${q}%`);
  }

  const [rows] = await db.query(
    `SELECT u.id, u.name, u.email, u.role, u.level, u.avatar_url, u.created_at, u.suspended,
            (SELECT COUNT(*) FROM club_members cm WHERE cm.user_id = u.id) AS clubs,
            (SELECT COUNT(*) FROM game_players gp WHERE gp.user_id = u.id AND gp.status = 'joined') AS games
     FROM users u
     ${where}
     ORDER BY u.created_at DESC, u.id DESC
     LIMIT 200`,
    params
  );

  res.json(rows.map((r) => ({ ...r, suspended: !!r.suspended, clubs: num(r.clubs), games: num(r.games) })));
}));

// PATCH /api/admin/users/:id   { role?, suspended? }
router.patch('/users/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await db.query('SELECT id FROM users WHERE id = ?', [id]);
  if (!rows[0]) throw new HttpError(404, 'User not found');
  if (id === req.user.id) throw new HttpError(400, 'You cannot change your own role or suspend yourself');

  const sets = [];
  const params = [];

  if (req.body.role !== undefined) {
    if (!['player', 'admin'].includes(req.body.role)) throw new HttpError(400, 'Role must be player or admin');
    sets.push('role = ?');
    params.push(req.body.role);
  }
  if (req.body.suspended !== undefined) {
    sets.push('suspended = ?');
    params.push(req.body.suspended ? 1 : 0);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');

  await db.query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  res.json({ ok: true });
}));

// DELETE /api/admin/users/:id
router.delete('/users/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) throw new HttpError(400, 'You cannot delete your own account');

  const [rows] = await db.query('SELECT id FROM users WHERE id = ?', [id]);
  if (!rows[0]) throw new HttpError(404, 'User not found');

  try {
    await db.query('DELETE FROM users WHERE id = ?', [id]);
  } catch (err) {
    blockedByLinks(err, 'This user owns clubs or hosts games, so they cannot be deleted. Suspend them instead.');
  }
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------
// CLUBS
// ---------------------------------------------------------------------

// GET /api/admin/clubs
router.get('/clubs', wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT c.id, c.name, c.sport, c.location, c.image_url, c.created_at, c.owner_id,
            o.name AS owner_name,
            (SELECT COUNT(*) FROM club_members cm WHERE cm.club_id = c.id) AS members,
            (SELECT COUNT(*) FROM games g WHERE g.club_id = c.id) AS games
     FROM clubs c
     JOIN users o ON o.id = c.owner_id
     ORDER BY c.created_at DESC, c.id DESC
     LIMIT 200`
  );
  res.json(rows.map((r) => ({ ...r, members: num(r.members), games: num(r.games) })));
}));

// DELETE /api/admin/clubs/:id
router.delete('/clubs/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await db.query('SELECT id FROM clubs WHERE id = ?', [id]);
  if (!rows[0]) throw new HttpError(404, 'Club not found');

  try {
    await db.query('DELETE FROM clubs WHERE id = ?', [id]);
  } catch (err) {
    blockedByLinks(err, 'This club still has games or other records linked to it. Cancel or remove those first.');
  }
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------
// VENUES
// ---------------------------------------------------------------------

// GET /api/admin/venues
router.get('/venues', wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT v.id, v.name, v.address, v.city, v.sports, v.courts, v.rate_per_hour, v.created_at,
            u.name AS created_by_name,
            (SELECT COUNT(*) FROM games g WHERE g.venue_id = v.id) AS games
     FROM venues v
     LEFT JOIN users u ON u.id = v.created_by
     ORDER BY v.created_at DESC, v.id DESC
     LIMIT 200`
  );
  res.json(
    rows.map((r) => ({
      ...r,
      rate_per_hour: r.rate_per_hour === null ? null : Number(r.rate_per_hour),
      games: num(r.games),
    }))
  );
}));

// DELETE /api/admin/venues/:id
router.delete('/venues/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await db.query('SELECT id FROM venues WHERE id = ?', [id]);
  if (!rows[0]) throw new HttpError(404, 'Venue not found');

  try {
    await db.query('DELETE FROM venues WHERE id = ?', [id]);
  } catch (err) {
    blockedByLinks(err, 'Games are still linked to this venue, so it cannot be deleted.');
  }
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------
// REPORTED CONTENT
// ---------------------------------------------------------------------

// GET /api/admin/reports?status=open|resolved|dismissed
router.get('/reports', wrap(async (req, res) => {
  const status = ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';

  const [rows] = await db.query(
    `SELECT r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, r.resolved_at,
            ru.name AS reporter_name,
            CASE r.target_type
              WHEN 'post' THEN (SELECT LEFT(p.body, 300) FROM posts p WHERE p.id = r.target_id)
              WHEN 'comment' THEN (SELECT LEFT(cm.body, 300) FROM comments cm WHERE cm.id = r.target_id)
            END AS preview,
            CASE r.target_type
              WHEN 'post' THEN (SELECT u.name FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = r.target_id)
              WHEN 'comment' THEN (SELECT u.name FROM comments cm JOIN users u ON u.id = cm.user_id WHERE cm.id = r.target_id)
            END AS author_name
     FROM reports r
     JOIN users ru ON ru.id = r.reporter_id
     WHERE r.status = ?
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT 100`,
    [status]
  );

  // preview is null when the content was already deleted
  res.json(rows.map((r) => ({ ...r, content_missing: r.preview === null })));
}));

// POST /api/admin/reports/:id/dismiss   (the content stays)
router.post('/reports/:id/dismiss', wrap(async (req, res) => {
  const [r] = await db.query(
    "UPDATE reports SET status = 'dismissed', resolved_by = ?, resolved_at = NOW() WHERE id = ? AND status = 'open'",
    [req.user.id, Number(req.params.id)]
  );
  if (!r.affectedRows) throw new HttpError(404, 'No open report with that id');
  res.json({ ok: true });
}));

// POST /api/admin/reports/:id/remove   (deletes the reported post or comment)
router.post('/reports/:id/remove', wrap(async (req, res) => {
  const [rows] = await db.query("SELECT target_type, target_id FROM reports WHERE id = ? AND status = 'open'", [
    Number(req.params.id),
  ]);
  const rep = rows[0];
  if (!rep) throw new HttpError(404, 'No open report with that id');

  if (rep.target_type === 'post') {
    await db.query('DELETE FROM comments WHERE post_id = ?', [rep.target_id]);
    await db.query('DELETE FROM post_likes WHERE post_id = ?', [rep.target_id]);
    await db.query('DELETE FROM posts WHERE id = ?', [rep.target_id]);
  } else {
    await db.query('DELETE FROM comments WHERE id = ?', [rep.target_id]);
  }

  // Close every open report about the same content
  await db.query(
    "UPDATE reports SET status = 'resolved', resolved_by = ?, resolved_at = NOW() WHERE target_type = ? AND target_id = ? AND status = 'open'",
    [req.user.id, rep.target_type, rep.target_id]
  );

  res.json({ ok: true });
}));

module.exports = router;