const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const HttpError = require('../middleware/httpError');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// POST /api/reports   { target_type: 'post' | 'comment', target_id, reason }
router.post('/', requireAuth, wrap(async (req, res) => {
  const type = String(req.body.target_type || '');
  const targetId = Number(req.body.target_id);
  const reason = String(req.body.reason || '').trim().slice(0, 255);

  if (!['post', 'comment'].includes(type) || !targetId) {
    throw new HttpError(400, 'Choose a post or comment to report');
  }
  if (reason.length < 3) {
    throw new HttpError(400, 'Tell us briefly why you are reporting this');
  }

  // type is checked against the list above, so this table name is safe
  const table = type === 'post' ? 'posts' : 'comments';
  const [found] = await db.query(`SELECT user_id FROM ${table} WHERE id = ?`, [targetId]);
  if (!found.length) throw new HttpError(404, 'That content no longer exists');
  if (found[0].user_id === req.user.id) throw new HttpError(400, 'You cannot report your own content');

  const [dup] = await db.query(
    "SELECT id FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'open'",
    [req.user.id, type, targetId]
  );
  if (dup.length) throw new HttpError(409, 'You already reported this. An admin will review it.');

  await db.query('INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES (?, ?, ?, ?)', [
    req.user.id,
    type,
    targetId,
    reason,
  ]);

  res.status(201).json({ ok: true });
}));

module.exports = router;