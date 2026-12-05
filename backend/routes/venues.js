const express = require('express');
const db = require('../config/db');
const wrap = require('../middleware/asyncHandler');
const HttpError = require('../middleware/httpError');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();
const SPORTS = ['Badminton', 'Basketball', 'Volleyball', 'Pickleball', 'Futsal', 'Tennis', 'Table Tennis', 'Chess']

// The first "?" is the current time (for counting upcoming games)
const VENUE_SELECT = `
  SELECT v.*, u.name AS created_by_name,
         (SELECT COUNT(*) FROM games g
           WHERE g.venue_id = v.id AND g.status = 'open' AND g.starts_at >= ?) AS upcoming_games
  FROM venues v
  JOIN users u ON u.id = v.created_by`;

const shape = (v) => ({
  ...v,
  sports: v.sports ? v.sports.split(',').filter(Boolean) : [],
  rate_per_hour: v.rate_per_hour === null ? null : Number(v.rate_per_hour),
  courts: v.courts === null ? null : Number(v.courts),
  upcoming_games: Number(v.upcoming_games || 0),
});

const canEdit = (venue, user) => user.role === 'admin' || venue.created_by === user.id;

async function canAddVenues(user) {
  if (user.role === 'admin') return true;
  const [rows] = await db.query('SELECT 1 FROM clubs WHERE owner_id = ? LIMIT 1', [user.id]);
  return rows.length > 0;
}

function parseVenue(b, base = {}) {
  const pick = (k) => (b[k] !== undefined ? b[k] : base[k]);
  const text = (k, max) => {
    const v = String(pick(k) ?? '').trim();
    return v ? v.slice(0, max) : null;
  };

  const name = text('name', 120);
  const address = text('address', 255);
  const city = text('city', 80);

  let sports = pick('sports') ?? [];
  if (typeof sports === 'string') sports = sports.split(',');
  sports = [...new Set(sports.map((s) => String(s).trim()).filter((s) => SPORTS.includes(s)))];

  const rateRaw = pick('rate_per_hour');
  const rate = rateRaw === '' || rateRaw === null || rateRaw === undefined ? null : Number(rateRaw);
  const courtsRaw = pick('courts');
  const courts = courtsRaw === '' || courtsRaw === null || courtsRaw === undefined ? null : parseInt(courtsRaw, 10);

  if (!name) throw new HttpError(400, 'Venue name is required');
  if (!address) throw new HttpError(400, 'Address is required');
  if (!city) throw new HttpError(400, 'City is required');
  if (!sports.length) throw new HttpError(400, 'Pick at least one sport played here');
  if (rate !== null && !(rate >= 0)) throw new HttpError(400, 'Enter a valid hourly rate');
  if (courts !== null && !(courts >= 1 && courts <= 100)) throw new HttpError(400, 'Courts must be between 1 and 100');

  return {
    name,
    address,
    city,
    sports: sports.join(','),
    courts,
    rate,
    rateNotes: text('rate_notes', 255),
    contact: text('contact', 120),
    imageUrl: text('image_url', 500),
    description: text('description', 2000),
  };
}

// GET /api/venues?q=&sport=
router.get('/', wrap(async (req, res) => {
  const where = [];
  const params = [new Date()];
  const q = String(req.query.q || '').trim();
  if (q) {
    const like = `%${q}%`;
    where.push('(v.name LIKE ? OR v.address LIKE ? OR v.city LIKE ?)');
    params.push(like, like, like);
  }
  if (req.query.sport) {
    where.push('FIND_IN_SET(?, v.sports)');
    params.push(String(req.query.sport));
  }
  const [rows] = await db.query(
    `${VENUE_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY v.city, v.name LIMIT 100`,
    params
  );
  res.json(rows.map(shape));
}));

// GET /api/venues/can-add   (so the page knows whether to show "Add venue")
router.get('/can-add', requireAuth, wrap(async (req, res) => {
  res.json({ can_add: await canAddVenues(req.user) });
}));

// GET /api/venues/:id   (venue + its upcoming games)
router.get('/:id', optionalAuth, wrap(async (req, res) => {
  const now = new Date();
  const [[venue]] = await db.query(`${VENUE_SELECT} WHERE v.id = ?`, [now, req.params.id]);
  if (!venue) throw new HttpError(404, 'Venue not found');

  const [games] = await db.query(
    `SELECT g.id, g.title, g.starts_at, g.duration_hours, g.level, g.slots, g.fee, g.payment_mode,
            c.id AS club_id, c.name AS club_name, c.image_url AS club_image, c.sport,
            (SELECT COUNT(*) FROM game_players p WHERE p.game_id = g.id AND p.status = 'joined') AS joined_count
     FROM games g JOIN clubs c ON c.id = g.club_id
     WHERE g.venue_id = ? AND g.status = 'open' AND g.starts_at >= ?
     ORDER BY g.starts_at LIMIT 30`,
    [venue.id, now]
  );

  res.json({
    ...shape(venue),
    can_edit: !!req.user && canEdit(venue, req.user),
    games: games.map((g) => ({ ...g, fee: Number(g.fee), joined_count: Number(g.joined_count) })),
  });
}));

// POST /api/venues   (club owners and admins)
router.post('/', requireAuth, wrap(async (req, res) => {
  if (!(await canAddVenues(req.user))) throw new HttpError(403, 'Only club owners can list venues');
  const v = parseVenue(req.body);
  const [r] = await db.query(
    `INSERT INTO venues (name, address, city, sports, courts, rate_per_hour, rate_notes, contact, image_url, description, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [v.name, v.address, v.city, v.sports, v.courts, v.rate, v.rateNotes, v.contact, v.imageUrl, v.description, req.user.id]
  );
  res.status(201).json({ id: r.insertId });
}));

// PUT /api/venues/:id
router.put('/:id', requireAuth, wrap(async (req, res) => {
  const [[venue]] = await db.query('SELECT * FROM venues WHERE id = ?', [req.params.id]);
  if (!venue) throw new HttpError(404, 'Venue not found');
  if (!canEdit(venue, req.user)) throw new HttpError(403, 'Only the person who listed this venue can edit it');
  const v = parseVenue(req.body, venue);
  await db.query(
    `UPDATE venues SET name = ?, address = ?, city = ?, sports = ?, courts = ?, rate_per_hour = ?,
            rate_notes = ?, contact = ?, image_url = ?, description = ?
     WHERE id = ?`,
    [v.name, v.address, v.city, v.sports, v.courts, v.rate, v.rateNotes, v.contact, v.imageUrl, v.description, venue.id]
  );
  res.json({ ok: true });
}));

// DELETE /api/venues/:id   (games keep their venue name as text)
router.delete('/:id', requireAuth, wrap(async (req, res) => {
  const [[venue]] = await db.query('SELECT * FROM venues WHERE id = ?', [req.params.id]);
  if (!venue) throw new HttpError(404, 'Venue not found');
  if (!canEdit(venue, req.user)) throw new HttpError(403, 'Only the person who listed this venue can delete it');
  await db.query('DELETE FROM venues WHERE id = ?', [venue.id]);
  res.json({ ok: true });
}));

module.exports = router;