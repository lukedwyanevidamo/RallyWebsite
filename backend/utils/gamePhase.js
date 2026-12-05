const START_EARLY_MS = 60 * 60 * 1000; // host may start up to 1 hour early

// A session runs for its duration, counted from when the host started it
// (or from the scheduled time if it was never started).
const endsAt = (g) =>
  new Date(new Date(g.started_at || g.starts_at).getTime() + Number(g.duration_hours || 2) * 3600 * 1000);

// upcoming -> (waiting) -> live -> finished, or cancelled
function phaseOf(g) {
  if (g.status === 'cancelled') return 'cancelled';
  if (g.ended_at) return 'finished';

  const now = new Date();

  if (g.started_at) return now < endsAt(g) ? 'live' : 'finished';

  if (now < new Date(g.starts_at)) return 'upcoming';
  // Time has arrived but the host has not pressed Start
  return now < endsAt(g) ? 'waiting' : 'finished';
}

module.exports = { START_EARLY_MS, endsAt, phaseOf };