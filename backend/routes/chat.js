const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/chat   (one row per person you have talked to, newest first)
router.get('/', requireAuth, wrap(async (req, res) => {
  const uid = req.user.id;
  const [rows] = await db.query(
    `SELECT u.id, u.name, u.avatar_url,
            m.body AS last_body, m.created_at AS last_at, (m.sender_id = ?) AS mine,
            (SELECT COUNT(*) FROM messages x
              WHERE x.recipient_id = ? AND x.sender_id = u.id AND x.category = 'direct' AND x.is_read = 0) AS unread
     FROM messages m
     JOIN users u ON u.id = IF(m.sender_id = ?, m.recipient_id, m.sender_id)
     WHERE m.category = 'direct' AND (m.sender_id = ? OR m.recipient_id = ?)
       AND m.id = (SELECT MAX(y.id) FROM messages y
                    WHERE y.category = 'direct'
                      AND ((y.sender_id = m.sender_id AND y.recipient_id = m.recipient_id)
                        OR (y.sender_id = m.recipient_id AND y.recipient_id = m.sender_id)))
     ORDER BY m.id DESC LIMIT 50`,
    [uid, uid, uid, uid, uid]
  );
  res.json(rows.map((r) => ({ ...r, mine: !!r.mine, unread: Number(r.unread) || 0 })));
}));

// GET /api/chat/:userId   (the conversation; also marks their messages as read)
router.get('/:userId', requireAuth, wrap(async (req, res) => {
  const uid = req.user.id;
  const other = Number(req.params.userId);
  if (!other || other === uid) return res.status(400).json({ error: 'Pick someone else to chat with' });

  const [people] = await db.query('SELECT id, name, avatar_url FROM users WHERE id = ?', [other]);
  if (!people.length) return res.status(404).json({ error: 'User not found' });

  const [rows] = await db.query(
    `SELECT id, sender_id, body, created_at FROM messages
     WHERE category = 'direct'
       AND ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?))
     ORDER BY id DESC LIMIT 100`,
    [uid, other, other, uid]
  );
  await db.query(
    "UPDATE messages SET is_read = 1 WHERE category = 'direct' AND recipient_id = ? AND sender_id = ? AND is_read = 0",
    [uid, other]
  );
  res.json({ user: people[0], messages: rows.reverse() });
}));

module.exports = router;