const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// The first "?" in this query is the current user's id (for is_member)
const SELECT_CLUB = `
  SELECT c.*, u.name AS owner_name,
         (SELECT COUNT(*) FROM club_members m WHERE m.club_id = c.id) AS member_count,
         EXISTS(SELECT 1 FROM club_members m WHERE m.club_id = c.id AND m.user_id = ?) AS is_member
  FROM clubs c
  JOIN users u ON u.id = c.owner_id`;

const shape = (c) => ({ ...c, is_member: !!c.is_member });

// Loads the club and checks the user is its owner (or an admin). Returns null after replying on failure.
async function loadManageable(req, res) {
  const [rows] = await db.query('SELECT * FROM clubs WHERE id = ?', [req.params.id]);
  const club = rows[0];
  if (!club) {
    res.status(404).json({ error: 'Club not found' });
    return null;
  }
  if (req.user.role !== 'admin' && club.owner_id !== req.user.id) {
    res.status(403).json({ error: 'Only the club owner can do that' });
    return null;
  }
  return club;
}

// GET /api/clubs?sport=&location=&q=
router.get('/', optionalAuth, wrap(async (req, res) => {
  const { sport, location, q } = req.query;
  const where = [];
  const params = [req.user?.id || 0];
  if (sport) { where.push('c.sport = ?'); params.push(sport); }
  if (location) { where.push('c.location = ?'); params.push(location); }
  if (q) { where.push('(c.name LIKE ? OR c.description LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }

  const [rows] = await db.query(
    `${SELECT_CLUB} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY member_count DESC, c.created_at DESC`,
    params
  );
  res.json(rows.map(shape));
}));

// GET /api/clubs/mine   (My Clubs; must stay above /:id)
router.get('/mine', requireAuth, wrap(async (req, res) => {
  const [rows] = await db.query(
    `${SELECT_CLUB}
     JOIN club_members mine ON mine.club_id = c.id AND mine.user_id = ?
     ORDER BY c.name`,
    [req.user.id, req.user.id]
  );
  res.json(rows.map(shape));
}));

// GET /api/clubs/:id
router.get('/:id', optionalAuth, wrap(async (req, res) => {
  const [rows] = await db.query(`${SELECT_CLUB} WHERE c.id = ?`, [req.user?.id || 0, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Club not found' });
  res.json(shape(rows[0]));
}));

// GET /api/clubs/:id/members
router.get('/:id/members', wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT u.id, u.name, u.avatar_url, u.level, m.role, m.joined_at
     FROM club_members m JOIN users u ON u.id = m.user_id
     WHERE m.club_id = ?
     ORDER BY m.role = 'owner' DESC, m.joined_at`,
    [req.params.id]
  );
  res.json(rows);
}));

// POST /api/clubs   (creator becomes the owner)
router.post('/', requireAuth, wrap(async (req, res) => {
  const { name, sport, location, description, rules, image_url } = req.body;
  if (!name?.trim() || !sport?.trim() || !location?.trim()) {
    return res.status(400).json({ error: 'Name, sport and location are required' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO clubs (name, sport, location, description, rules, image_url, owner_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name.trim(), sport.trim(), location.trim(), description || null, rules || null, image_url || null, req.user.id]
    );
    await conn.query(
      "INSERT INTO club_members (club_id, user_id, role) VALUES (?, ?, 'owner')",
      [result.insertId, req.user.id]
    );
    await conn.commit();
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}));

// PUT /api/clubs/:id
router.put('/:id', requireAuth, wrap(async (req, res) => {
  const club = await loadManageable(req, res);
  if (!club) return;
  const b = req.body;
    await db.query(
    'UPDATE clubs SET name = ?, sport = ?, location = ?, description = ?, rules = ?, image_url = ?, cover_url = ? WHERE id = ?',
    [
      b.name?.trim() || club.name,
      b.sport?.trim() || club.sport,
      b.location?.trim() || club.location,
      b.description ?? club.description,
      b.rules ?? club.rules,
      b.image_url ?? club.image_url,
      b.cover_url ?? club.cover_url,
      club.id,
    ]
  );
  res.json({ ok: true });
}));

// DELETE /api/clubs/:id
router.delete('/:id', requireAuth, wrap(async (req, res) => {
  const club = await loadManageable(req, res);
  if (!club) return;
  await db.query('DELETE FROM clubs WHERE id = ?', [club.id]);
  res.json({ ok: true });
}));

// POST /api/clubs/:id/join
router.post('/:id/join', requireAuth, wrap(async (req, res) => {
  const [rows] = await db.query('SELECT id, name, owner_id FROM clubs WHERE id = ?', [req.params.id]);
  const club = rows[0];
  if (!club) return res.status(404).json({ error: 'Club not found' });

  const [result] = await db.query(
    'INSERT IGNORE INTO club_members (club_id, user_id) VALUES (?, ?)',
    [club.id, req.user.id]
  );

  // Tell the owner (shows up in their Activity tab)
  if (result.affectedRows) {
    const [[me]] = await db.query('SELECT name FROM users WHERE id = ?', [req.user.id]);
    await db.query(
      "INSERT INTO messages (recipient_id, sender_id, club_id, category, subject, body) VALUES (?, ?, ?, 'activity', 'New member', ?)",
      [club.owner_id, req.user.id, club.id, `${me.name} joined ${club.name}`]
    );
  }
  res.json({ is_member: true });
}));

// DELETE /api/clubs/:id/leave
router.delete('/:id/leave', requireAuth, wrap(async (req, res) => {
  const [result] = await db.query(
    "DELETE FROM club_members WHERE club_id = ? AND user_id = ? AND role <> 'owner'",
    [req.params.id, req.user.id]
  );
  if (!result.affectedRows) {
    return res.status(400).json({ error: 'You are not a member, or you own this club' });
  }
  res.json({ is_member: false });
}));

// DELETE /api/clubs/:id/members/:userId   (owner removes a member)
router.delete('/:id/members/:userId', requireAuth, wrap(async (req, res) => {
  const club = await loadManageable(req, res);
  if (!club) return;
  await db.query(
    "DELETE FROM club_members WHERE club_id = ? AND user_id = ? AND role <> 'owner'",
    [club.id, req.params.userId]
  );
  res.json({ ok: true });
}));



module.exports = router;