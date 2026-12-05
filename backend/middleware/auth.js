const jwt = require('jsonwebtoken');
const db = require('../config/db');

function getToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

// Must be logged in.
// The account is checked in the database on every request, so a suspended
// user is blocked right away and a changed role takes effect immediately.
async function requireAuth(req, res, next) {
  const token = getToken(req);
  if (!token) return res.status(401).json({ error: 'Please log in' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Session expired, please log in again' });
  }

  try {
    const [rows] = await db.query('SELECT role, suspended FROM users WHERE id = ?', [payload.id]);
    if (!rows[0]) return res.status(401).json({ error: 'Account not found, please log in again' });
    if (rows[0].suspended) {
      return res.status(403).json({ error: 'Your account is suspended. Contact an administrator.' });
    }
    req.user = { ...payload, role: rows[0].role };
    next();
  } catch (err) {
    next(err);
  }
}

// Works for guests too, but fills req.user when a valid token is sent
function optionalAuth(req, res, next) {
  const token = getToken(req);
  if (token) {
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      /* ignore bad token, treat as guest */
    }
  }
  next();
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admins only' });
  next();
}

module.exports = { requireAuth, optionalAuth, requireAdmin };