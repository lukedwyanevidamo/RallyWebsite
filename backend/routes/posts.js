
const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// Who can see a post:
// - the author
// - members of the club, for club posts
// - the author's friends, for personal posts
async function canViewPost(postId, viewerId) {
  const v = viewerId || 0;

  const [rows] = await db.query(
    `SELECT p.id
     FROM posts p
     WHERE p.id = ?
       AND (
         p.user_id = ?
         OR (p.club_id IS NOT NULL AND EXISTS (
           SELECT 1 FROM club_members cmb
           WHERE cmb.club_id = p.club_id AND cmb.user_id = ?
         ))
         OR (p.club_id IS NULL AND EXISTS (
           SELECT 1 FROM network n
           WHERE n.user_id = ? AND n.contact_id = p.user_id
         ))
       )`,
    [postId, v, v, v]
  );

  return rows.length > 0;
}

// GET /api/posts?club_id=&user_id=&limit=20&offset=0
// Feed
router.get('/', optionalAuth, wrap(async (req, res) => {
  const limit = Math.min(
    Math.max(parseInt(req.query.limit, 10) || 20, 1),
    50
  );

  const offset = Math.max(
    parseInt(req.query.offset, 10) || 0,
    0
  );

  const viewer = req.user?.id || 0;

  const where = [];
  const params = [viewer];

  // Privacy: you only see your own posts, posts in clubs you joined,
  // and personal posts from your friends.
  where.push(`(
    p.user_id = ?
    OR (p.club_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM club_members cmb
      WHERE cmb.club_id = p.club_id AND cmb.user_id = ?
    ))
    OR (p.club_id IS NULL AND EXISTS (
      SELECT 1 FROM network n
      WHERE n.user_id = ? AND n.contact_id = p.user_id
    ))
  )`);

  params.push(viewer, viewer, viewer);

  if (req.query.club_id) {
    where.push('p.club_id = ?');
    params.push(req.query.club_id);
  }

  if (req.query.user_id) {
    where.push('p.user_id = ?');
    params.push(req.query.user_id);
  }

  const [rows] = await db.query(
    `SELECT
       p.id,
       p.body,
       p.image_url,
       p.created_at,
       p.club_id,
       u.id AS user_id,
       u.name AS author_name,
       u.avatar_url AS author_avatar,
       c.name AS club_name,

       (
         SELECT COUNT(*)
         FROM post_likes l
         WHERE l.post_id = p.id
       ) AS like_count,

       (
         SELECT COUNT(*)
         FROM comments cm
         WHERE cm.post_id = p.id
       ) AS comment_count,

       EXISTS (
         SELECT 1
         FROM post_likes l
         WHERE l.post_id = p.id
           AND l.user_id = ?
       ) AS liked

     FROM posts p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN clubs c ON c.id = p.club_id

     WHERE ${where.join(' AND ')}

     ORDER BY p.created_at DESC, p.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  res.json(rows.map((r) => ({
    ...r,
    liked: !!r.liked
  })));
}));

// POST /api/posts
// { body, image_url?, club_id? }
router.post('/', requireAuth, wrap(async (req, res) => {
  const body = (req.body.body || '').trim();
  const clubId = req.body.club_id || null;

  if (!body) {
    return res.status(400).json({
      error: 'Write something first'
    });
  }

  if (body.length > 2000) {
    return res.status(400).json({
      error: 'Posts are limited to 2000 characters'
    });
  }

  if (clubId) {
    const [member] = await db.query(
      `SELECT 1
       FROM club_members
       WHERE club_id = ? AND user_id = ?`,
      [clubId, req.user.id]
    );

    if (!member.length) {
      return res.status(403).json({
        error: 'Join the club before posting in it'
      });
    }
  }

  const [result] = await db.query(
    `INSERT INTO posts
      (user_id, club_id, body, image_url)
     VALUES (?, ?, ?, ?)`,
    [
      req.user.id,
      clubId,
      body,
      req.body.image_url || null
    ]
  );

  res.status(201).json({
    id: result.insertId
  });
}));

// DELETE /api/posts/:id
// Author or admin
router.delete('/:id', requireAuth, wrap(async (req, res) => {
  const [rows] = await db.query(
    'SELECT user_id FROM posts WHERE id = ?',
    [req.params.id]
  );

  if (!rows.length) {
    return res.status(404).json({
      error: 'Post not found'
    });
  }

  if (
    Number(rows[0].user_id) !== Number(req.user.id) &&
    req.user.role !== 'admin'
  ) {
    return res.status(403).json({
      error: 'You can only delete your own posts'
    });
  }

  await db.query(
    'DELETE FROM posts WHERE id = ?',
    [req.params.id]
  );

  res.json({ ok: true });
}));

// POST /api/posts/:id/like
// Toggle like
router.post('/:id/like', requireAuth, wrap(async (req, res) => {
  const postId = req.params.id;
  const userId = req.user.id;

  const canView = await canViewPost(postId, userId);

  if (!canView) {
    return res.status(404).json({
      error: 'Post not found'
    });
  }

  const [removed] = await db.query(
    `DELETE FROM post_likes
     WHERE post_id = ? AND user_id = ?`,
    [postId, userId]
  );

  let liked = false;

  if (!removed.affectedRows) {
    try {
      await db.query(
        `INSERT INTO post_likes (post_id, user_id)
         VALUES (?, ?)`,
        [postId, userId]
      );

      liked = true;
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') {
        throw error;
      }

      liked = true;
    }
  }

  const [[count]] = await db.query(
    `SELECT COUNT(*) AS n
     FROM post_likes
     WHERE post_id = ?`,
    [postId]
  );

  res.json({
    liked,
    like_count: count.n
  });
}));

// GET /api/posts/:id/comments
router.get('/:id/comments', optionalAuth, wrap(async (req, res) => {
  const viewerId = req.user?.id || 0;

  const canView = await canViewPost(
    req.params.id,
    viewerId
  );

  if (!canView) {
    return res.status(404).json({
      error: 'Post not found'
    });
  }

  const [rows] = await db.query(
    `SELECT
       c.id,
       c.body,
       c.created_at,
       u.id AS user_id,
       u.name AS author_name,
       u.avatar_url AS author_avatar

     FROM comments c
     JOIN users u ON u.id = c.user_id

     WHERE c.post_id = ?

     ORDER BY c.created_at ASC`,
    [req.params.id]
  );

  res.json(rows);
}));

// POST /api/posts/:id/comments
// { body }
router.post('/:id/comments', requireAuth, wrap(async (req, res) => {
  const body = (req.body.body || '').trim();

  if (!body) {
    return res.status(400).json({
      error: 'Write a comment first'
    });
  }

  if (body.length > 1000) {
    return res.status(400).json({
      error: 'Comments are limited to 1000 characters'
    });
  }

  const canView = await canViewPost(
    req.params.id,
    req.user.id
  );

  if (!canView) {
    return res.status(404).json({
      error: 'Post not found'
    });
  }

  const [post] = await db.query(
    'SELECT user_id FROM posts WHERE id = ?',
    [req.params.id]
  );

  const [result] = await db.query(
    `INSERT INTO comments (post_id, user_id, body)
     VALUES (?, ?, ?)`,
    [
      req.params.id,
      req.user.id,
      body
    ]
  );

  // Notify the post author unless they commented on their own post.
  if (Number(post[0].user_id) !== Number(req.user.id)) {
    const [[me]] = await db.query(
      'SELECT name FROM users WHERE id = ?',
      [req.user.id]
    );

    await db.query(
      `INSERT INTO messages
        (recipient_id, sender_id, category, subject, body)
       VALUES (?, ?, 'activity', 'New comment', ?)`,
      [
        post[0].user_id,
        req.user.id,
        `${me.name} commented on your post: ${body.slice(0, 80)}`
      ]
    );
  }

  res.status(201).json({
    id: result.insertId
  });
}));

module.exports = router;
