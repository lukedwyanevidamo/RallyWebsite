const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Inbox tabs -> SQL filter
const TABS = {
  unread: 'm.is_read = 0 AND m.is_archived = 0',
  direct: "m.category = 'direct' AND m.is_archived = 0",
  activity: "m.category = 'activity' AND m.is_archived = 0",
  clubs: "m.category = 'club' AND m.is_archived = 0",
  support: "m.category = 'support' AND m.is_archived = 0",
  archived: 'm.is_archived = 1',
};

// GET /api/messages?tab=unread|direct|activity|clubs|support|archived
router.get('/', requireAuth, wrap(async (req, res) => {
  const filter = TABS[req.query.tab] || TABS.unread;
  const [rows] = await db.query(
    `SELECT m.id, m.category, m.subject, m.body, m.is_read, m.is_archived, m.created_at, m.game_id,
            u.id AS sender_id, u.name AS sender_name, u.avatar_url AS sender_avatar,
            c.id AS club_id, c.name AS club_name
     FROM messages m
     LEFT JOIN users u ON u.id = m.sender_id
     LEFT JOIN clubs c ON c.id = m.club_id
     WHERE m.recipient_id = ? AND ${filter}
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT 50`,
    [req.user.id]
  );
  res.json(rows.map((r) => ({ ...r, is_read: !!r.is_read, is_archived: !!r.is_archived })));
}));

// GET /api/messages/unread-count   (badge in the header and dropdown)
router.get('/unread-count', requireAuth, wrap(async (req, res) => {
  const [[row]] = await db.query(
    'SELECT COUNT(*) AS unread FROM messages WHERE recipient_id = ? AND is_read = 0 AND is_archived = 0',
    [req.user.id]
  );
  res.json(row);
}));

// POST /api/messages/read-all
router.post('/read-all', requireAuth, wrap(async (req, res) => {
  await db.query('UPDATE messages SET is_read = 1 WHERE recipient_id = ? AND is_archived = 0', [req.user.id]);
  res.json({ ok: true });
}));

// POST /api/messages/support   { subject, body }  -> goes to every admin's Support tab
router.post('/support', requireAuth, wrap(async (req, res) => {
  const { subject, body } = req.body;
  if (!body?.trim()) return res.status(400).json({ error: 'Write a message first' });
  await db.query(
    `INSERT INTO messages (recipient_id, sender_id, category, subject, body)
     SELECT id, ?, 'support', ?, ? FROM users WHERE role = 'admin'`,
    [req.user.id, subject?.trim() || 'Support request', body.trim()]
  );
  res.status(201).json({ ok: true });
}));

// POST /api/messages   { recipient_id, subject?, body }   (direct message)
router.post('/', requireAuth, wrap(async (req, res) => {
  const { recipient_id, subject, body } = req.body;
  if (!recipient_id || !body?.trim()) {
    return res.status(400).json({ error: 'Recipient and message are required' });
  }
  if (Number(recipient_id) === req.user.id) {
    return res.status(400).json({ error: 'You cannot message yourself' });
  }
  const [target] = await db.query('SELECT id FROM users WHERE id = ?', [recipient_id]);
  if (!target.length) return res.status(404).json({ error: 'User not found' });

  const [result] = await db.query(
    "INSERT INTO messages (recipient_id, sender_id, category, subject, body) VALUES (?, ?, 'direct', ?, ?)",
    [recipient_id, req.user.id, subject?.trim() || null, body.trim()]
  );
  res.status(201).json({ id: result.insertId });
}));

// PATCH /api/messages/:id   { is_read?, is_archived? }
router.patch('/:id', requireAuth, wrap(async (req, res) => {
  const { is_read, is_archived } = req.body;
  await db.query(
    `UPDATE messages SET
       is_read = COALESCE(?, is_read),
       is_archived = COALESCE(?, is_archived)
     WHERE id = ? AND recipient_id = ?`,
    [
      is_read === undefined ? null : Number(!!is_read),
      is_archived === undefined ? null : Number(!!is_archived),
      req.params.id,
      req.user.id,
    ]
  );
  res.json({ ok: true });
}));

// DELETE /api/messages/:id
router.delete('/:id', requireAuth, wrap(async (req, res) => {
  await db.query('DELETE FROM messages WHERE id = ? AND recipient_id = ?', [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

module.exports = router;