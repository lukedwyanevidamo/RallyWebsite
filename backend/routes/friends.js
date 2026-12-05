const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

async function nameOf(id) {
  const [[u]] = await db.query('SELECT name FROM users WHERE id = ?', [id]);
  return u ? u.name : 'Someone';
}

async function notify(to, from, subject, body) {
  await db.query(
    `INSERT INTO messages (recipient_id, sender_id, category, subject, body)
     VALUES (?, ?, 'activity', ?, ?)`,
    [to, from, subject, body]
  );
}

// 'friends' | 'sent' | 'received' | 'none'
async function relation(me, other) {
  const [[r]] = await db.query(
    `SELECT
       EXISTS(SELECT 1 FROM network WHERE user_id = ? AND contact_id = ?) AS friend,
       EXISTS(SELECT 1 FROM friend_requests WHERE sender_id = ? AND receiver_id = ?) AS sent,
       EXISTS(SELECT 1 FROM friend_requests WHERE sender_id = ? AND receiver_id = ?) AS received`,
    [me, other, me, other, other, me]
  );
  return r.friend ? 'friends' : r.sent ? 'sent' : r.received ? 'received' : 'none';
}

// Friendship is stored in both directions so every privacy query keeps working
async function makeFriends(a, b) {
  await db.query(
    'INSERT IGNORE INTO network (user_id, contact_id) VALUES (?, ?), (?, ?)',
    [a, b, b, a]
  );
  await db.query(
    `DELETE FROM friend_requests
     WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)`,
    [a, b, b, a]
  );
}

function targetId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid user' });
    return null;
  }
  if (id === req.user.id) {
    res.status(400).json({ error: "You can't add yourself" });
    return null;
  }
  return id;
}

// GET /api/friends  -> my friends
router.get('/', wrap(async (req, res) => {
  const me = req.user.id;
  const [rows] = await db.query(
    `SELECT u.id, u.name, u.avatar_url,
       (SELECT COUNT(*) FROM club_members a JOIN club_members b ON a.club_id = b.club_id
         WHERE a.user_id = u.id AND b.user_id = ?) AS shared_clubs,
       (SELECT COUNT(*) FROM game_players a JOIN game_players b ON a.game_id = b.game_id
         WHERE a.user_id = u.id AND b.user_id = ?
           AND a.status = 'joined' AND b.status = 'joined') AS games_together
     FROM network n
     JOIN users u ON u.id = n.contact_id
     WHERE n.user_id = ?
     ORDER BY u.name`,
    [me, me, me]
  );
  res.json(rows);
}));

// GET /api/friends/status -> ids only, used for buttons on Feed and profiles
router.get('/status', wrap(async (req, res) => {
  const me = req.user.id;
  const [[f], [s], [r]] = await Promise.all([
    db.query('SELECT contact_id AS id FROM network WHERE user_id = ?', [me]),
    db.query('SELECT receiver_id AS id FROM friend_requests WHERE sender_id = ?', [me]),
    db.query('SELECT sender_id AS id FROM friend_requests WHERE receiver_id = ?', [me]),
  ]);
  res.json({
    friends: f.map((x) => x.id),
    sent: s.map((x) => x.id),
    received: r.map((x) => x.id),
  });
}));

// GET /api/friends/requests -> { incoming, outgoing }
router.get('/requests', wrap(async (req, res) => {
  const me = req.user.id;
  const list = (join, where) => `
    SELECT u.id, u.name, u.avatar_url, r.created_at,
      (SELECT COUNT(*) FROM club_members a JOIN club_members b ON a.club_id = b.club_id
        WHERE a.user_id = u.id AND b.user_id = ?) AS shared_clubs
    FROM friend_requests r
    JOIN users u ON u.id = r.${join}
    WHERE r.${where} = ?
    ORDER BY r.created_at DESC`;
  const [[incoming], [outgoing]] = await Promise.all([
    db.query(list('sender_id', 'receiver_id'), [me, me]),
    db.query(list('receiver_id', 'sender_id'), [me, me]),
  ]);
  res.json({ incoming, outgoing });
}));

// GET /api/friends/search?q=  (min 2 characters)
router.get('/search', wrap(async (req, res) => {
  const me = req.user.id;
  const q = (req.query.q || '').trim();
  if (q.length < 2) return res.json([]);
  const [rows] = await db.query(
    `SELECT u.id, u.name, u.avatar_url,
       EXISTS(SELECT 1 FROM network n WHERE n.user_id = ? AND n.contact_id = u.id) AS is_friend,
       EXISTS(SELECT 1 FROM friend_requests r WHERE r.sender_id = ? AND r.receiver_id = u.id) AS sent,
       EXISTS(SELECT 1 FROM friend_requests r WHERE r.sender_id = u.id AND r.receiver_id = ?) AS received
     FROM users u
     WHERE u.id <> ? AND u.name LIKE ?
     ORDER BY u.name
     LIMIT 20`,
    [me, me, me, me, `%${q}%`]
  );
  res.json(rows.map((r) => ({
    ...r,
    is_friend: !!r.is_friend,
    sent: !!r.sent,
    received: !!r.received,
  })));
}));

// POST /api/friends/request/:id -> send a request
router.post('/request/:id', wrap(async (req, res) => {
  const me = req.user.id;
  const other = targetId(req, res);
  if (!other) return;

  const [[target]] = await db.query('SELECT id FROM users WHERE id = ?', [other]);
  if (!target) return res.status(404).json({ error: 'User not found' });

  const rel = await relation(me, other);
  if (rel === 'friends' || rel === 'sent') return res.json({ status: rel });

  // They already asked me, so asking back just accepts
  if (rel === 'received') {
    await makeFriends(me, other);
    await notify(other, me, 'Friend request accepted', `${await nameOf(me)} accepted your friend request.`);
    return res.json({ status: 'friends' });
  }

  await db.query(
    'INSERT IGNORE INTO friend_requests (sender_id, receiver_id) VALUES (?, ?)',
    [me, other]
  );
  await notify(other, me, 'Friend request', `${await nameOf(me)} sent you a friend request.`);
  res.json({ status: 'sent' });
}));

// DELETE /api/friends/request/:id -> cancel a request I sent
router.delete('/request/:id', wrap(async (req, res) => {
  const other = targetId(req, res);
  if (!other) return;
  await db.query(
    'DELETE FROM friend_requests WHERE sender_id = ? AND receiver_id = ?',
    [req.user.id, other]
  );
  res.json({ status: 'none' });
}));

// POST /api/friends/accept/:id -> accept a request from user :id
router.post('/accept/:id', wrap(async (req, res) => {
  const me = req.user.id;
  const other = targetId(req, res);
  if (!other) return;

  const [pending] = await db.query(
    'SELECT 1 FROM friend_requests WHERE sender_id = ? AND receiver_id = ?',
    [other, me]
  );
  if (!pending.length) return res.status(404).json({ error: 'No request from this person' });

  await makeFriends(me, other);
  await notify(other, me, 'Friend request accepted', `${await nameOf(me)} accepted your friend request.`);
  res.json({ status: 'friends' });
}));

// POST /api/friends/decline/:id -> delete a request from user :id
router.post('/decline/:id', wrap(async (req, res) => {
  const other = targetId(req, res);
  if (!other) return;
  await db.query(
    'DELETE FROM friend_requests WHERE sender_id = ? AND receiver_id = ?',
    [other, req.user.id]
  );
  res.json({ status: 'none' });
}));

// DELETE /api/friends/:id -> unfriend
router.delete('/:id', wrap(async (req, res) => {
  const me = req.user.id;
  const other = targetId(req, res);
  if (!other) return;
  await db.query(
    `DELETE FROM network
     WHERE (user_id = ? AND contact_id = ?) OR (user_id = ? AND contact_id = ?)`,
    [me, other, other, me]
  );
  res.json({ status: 'none' });
}));

module.exports = router;