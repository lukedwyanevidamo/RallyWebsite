const db = require('../config/db');

const HOURS_BEFORE = 24;
const EVERY_MINUTES = 10;

// "Game reminder" 24 hours before
async function sendReminders() {
  const now = new Date();
  const soon = new Date(now.getTime() + HOURS_BEFORE * 3600 * 1000);

  const [games] = await db.query(
    `SELECT id, title, club_id, host_id, starts_at, venue
     FROM games
     WHERE status = 'open' AND reminder_sent_at IS NULL AND starts_at > ? AND starts_at <= ?`,
    [now, soon]
  );

  for (const g of games) {
    const [claimed] = await db.query(
      'UPDATE games SET reminder_sent_at = NOW() WHERE id = ? AND reminder_sent_at IS NULL',
      [g.id]
    );
    if (!claimed.affectedRows) continue;

    const when = new Date(g.starts_at).toLocaleString('en-PH', {
      timeZone: 'Asia/Manila',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

    await db.query(
      `INSERT INTO messages (recipient_id, sender_id, club_id, game_id, category, subject, body)
       SELECT p.user_id, ?, ?, ?, 'activity', 'Game reminder', ?
       FROM game_players p WHERE p.game_id = ? AND p.status = 'joined'`,
      [g.host_id, g.club_id, g.id, `${g.title} starts ${when}${g.venue ? ` at ${g.venue}` : ''}. See you there!`, g.id]
    );
  }
}

// Sent once per game when its session ends
async function sendRatePromptFor(g) {
  const [claimed] = await db.query(
    'UPDATE games SET rate_prompt_sent_at = NOW() WHERE id = ? AND rate_prompt_sent_at IS NULL',
    [g.id]
  );
  if (!claimed.affectedRows) return;

  await db.query(
    `INSERT INTO messages (recipient_id, sender_id, club_id, game_id, category, subject, body)
     SELECT p.user_id, ?, ?, ?, 'activity', 'How was your game?', ?
     FROM game_players p
     WHERE p.game_id = ? AND p.status = 'joined' AND p.user_id <> ? AND (p.attended IS NULL OR p.attended = 1)`,
    [g.host_id, g.club_id, g.id, `Rate ${g.title} and your teammates in the game's Results tab.`, g.id, g.host_id]
  );
  await db.query(
    `INSERT INTO messages (recipient_id, sender_id, club_id, game_id, category, subject, body)
     VALUES (?, NULL, ?, ?, 'activity', 'Session ended', ?)`,
    [g.host_id, g.club_id, g.id, `${g.title} has ended. Check scores and attendance in the Results tab.`]
  );
}

// Games whose time ran out (games ended early are prompted right away)
async function sendRatePrompts() {
  const now = new Date();
  const since = new Date(now.getTime() - 48 * 3600 * 1000);
    const [games] = await db.query(
    `SELECT id, title, club_id, host_id
     FROM games
     WHERE status = 'open' AND rate_prompt_sent_at IS NULL AND started_at IS NOT NULL AND started_at >= ?
       AND (ended_at IS NOT NULL OR DATE_ADD(started_at, INTERVAL duration_hours HOUR) <= ?)`,
    [since, now]
  );
  for (const g of games) await sendRatePromptFor(g);
}

function startReminderJob() {
  const run = () =>
    Promise.all([sendReminders(), sendRatePrompts()]).catch((err) => console.error('Reminder job failed:', err.message));
  run();
  setInterval(run, EVERY_MINUTES * 60 * 1000);
}

module.exports = { startReminderJob, sendRatePromptFor };