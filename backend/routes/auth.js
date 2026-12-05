const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const LEVELS = ['beginner', 'intermediate', 'advanced', 'professional'];
const SPORTS = ['Badminton', 'Basketball', 'Volleyball', 'Pickleball', 'Futsal', 'Tennis', 'Table Tennis', 'Chess'];

// Array or "a,b" -> "a,b" with only known sports; null means "not sent"
const toSports = (v) => {
  if (v === undefined || v === null) return null;
  const list = Array.isArray(v) ? v : String(v).split(',');
  return [...new Set(list.map((s) => String(s).trim()).filter((s) => SPORTS.includes(s)))].join(',');
};
const sportsList = (s) => (s ? s.split(',').filter(Boolean) : []);

const signToken = (u) =>
  jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' });

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  level: u.level,
  sports: sportsList(u.sports),
  bio: u.bio,
  avatar_url: u.avatar_url,
});

// POST /api/auth/register
router.post('/register', wrap(async (req, res) => {
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const { password, level } = req.body;

  if (!name || !email || typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'Name, email and password are required' });
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

  const [taken] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
  if (taken.length) return res.status(409).json({ error: 'That email is already registered' });

  const hash = await bcrypt.hash(password, 10);
  const [result] = await db.query(
    'INSERT INTO users (name, email, password_hash, level, sports) VALUES (?, ?, ?, ?, ?)',
    [name, email, hash, LEVELS.includes(level) ? level : 'beginner', toSports(req.body.sports) || null]
  );

  // Welcome message so the Support tab is not empty
  await db.query(
    "INSERT INTO messages (recipient_id, category, subject, body) VALUES (?, 'support', 'Welcome to Rally', 'Find a club, join a game and post to the feed. Reply here if you need help.')",
    [result.insertId]
  );

  const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
  res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
}));

// POST /api/auth/login
router.post('/login', wrap(async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const { password } = req.body;

  const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
  const user = rows[0];
  if (!user || typeof password !== 'string' || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
}));

// GET /api/auth/me
router.get('/me', requireAuth, wrap(async (req, res) => {
  const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!rows[0]) return res.status(401).json({ error: 'Account no longer exists' });
  res.json(publicUser(rows[0]));
}));

// PUT /api/auth/me  (name, bio, level, sports, avatar_url: send only what changed)
router.put('/me', requireAuth, wrap(async (req, res) => {
  const { name, bio, level, avatar_url } = req.body;
  await db.query(
    `UPDATE users SET
       name = COALESCE(?, name),
       bio = COALESCE(?, bio),
       level = COALESCE(?, level),
       sports = COALESCE(?, sports),
       avatar_url = COALESCE(?, avatar_url)
     WHERE id = ?`,
    [
      name?.trim() || null,
      bio ?? null,
      LEVELS.includes(level) ? level : null,
      toSports(req.body.sports),
      avatar_url ?? null,
      req.user.id,
    ]
  );
  const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
  res.json(publicUser(rows[0]));
}));

// PUT /api/auth/password   { current_password, new_password }
router.put('/password', requireAuth, wrap(async (req, res) => {
  const { current_password, new_password } = req.body;
  if (typeof new_password !== 'string' || new_password.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  }
  const [rows] = await db.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!rows[0] || typeof current_password !== 'string' || !(await bcrypt.compare(current_password, rows[0].password_hash))) {
    return res.status(400).json({ error: 'Your current password is wrong' });
  }
  await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(new_password, 10), req.user.id]);
  res.json({ ok: true });
}));

// PUT /api/auth/email   { new_email, current_password }
router.put('/email', requireAuth, wrap(async (req, res) => {
  const newEmail = (req.body.new_email || '').trim().toLowerCase();
  const { current_password } = req.body;

  if (!/^\S+@\S+\.\S+$/.test(newEmail)) {
    return res.status(400).json({ error: 'Enter a valid email' });
  }

  const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
  const user = rows[0];

  if (!user || typeof current_password !== 'string' || !(await bcrypt.compare(current_password, user.password_hash))) {
    return res.status(400).json({ error: 'Your current password is wrong' });
  }

  if (newEmail === user.email) {
    return res.status(400).json({ error: 'That is already your email' });
  }

  const [taken] = await db.query('SELECT id FROM users WHERE email = ? AND id <> ?', [newEmail, req.user.id]);
  if (taken.length) {
    return res.status(409).json({ error: 'That email is already registered' });
  }

  await db.query('UPDATE users SET email = ? WHERE id = ?', [newEmail, req.user.id]);

  const [fresh] = await db.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
  res.json(publicUser(fresh[0]));
}));

module.exports = router;