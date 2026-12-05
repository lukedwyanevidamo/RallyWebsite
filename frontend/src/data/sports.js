export const FORMAT_LABELS = {
  open_play: "Open play",
  round_robin: "Round robin",
  pickup: "Pickup games",
  tournament: "Tournament",
  casual: "Casual games",
  swiss: "Swiss",
  knockout: "Knockout",
};

// scoring: "points" = one score per side, "sets" = sets won, "result" = win / draw / loss
export const SPORTS = {
  badminton: {
    label: "Badminton", unit: "Court", scoring: "points",
    teamSizes: [1, 2], teamSize: 2,
    formats: ["open_play", "round_robin"], format: "open_play",
  },
  pickleball: {
    label: "Pickleball", unit: "Court", scoring: "points",
    teamSizes: [1, 2], teamSize: 2,
    formats: ["open_play", "round_robin"], format: "open_play",
  },
  tennis: {
    label: "Tennis", unit: "Court", scoring: "sets",
    teamSizes: [1, 2], teamSize: 1,
    formats: ["open_play", "round_robin", "tournament"], format: "open_play",
  },
  tabletennis: {
    label: "Table Tennis", unit: "Table", scoring: "sets",
    teamSizes: [1, 2], teamSize: 1,
    formats: ["open_play", "round_robin", "tournament"], format: "open_play",
  },
  basketball: {
    label: "Basketball", unit: "Court", scoring: "points",
    teamSizes: [3, 5], teamSize: 5,
    formats: ["pickup", "round_robin", "tournament"], format: "pickup",
  },
  volleyball: {
    label: "Volleyball", unit: "Court", scoring: "sets",
    teamSizes: [2, 4, 6], teamSize: 6,
    formats: ["open_play", "round_robin", "tournament"], format: "open_play",
  },
  chess: {
    label: "Chess", unit: "Board", scoring: "result",
    teamSizes: [1], teamSize: 1,
    formats: ["casual", "swiss", "round_robin", "knockout"], format: "casual",
  },
  futsal: {
    label: "Futsal", unit: "Court", scoring: "points",
    teamSizes: [3, 4, 5], teamSize: 5,
    formats: ["pickup", "round_robin", "tournament"], format: "pickup",
  },
};

export const GENERIC = {
  label: "Other", unit: "Court", scoring: "points",
  teamSizes: [1, 2, 3, 4, 5, 6], teamSize: 2,
  formats: ["open_play", "round_robin"], format: "open_play",
};

export function sportConfig(name) {
  const key = String(name || "").toLowerCase().replace(/[^a-z]/g, "");
  return SPORTS[key] || GENERIC;
}

export const SPORT_NAMES = Object.values(SPORTS).map((s) => s.label);

export const teamLabel = (n) =>
  n === 1 ? "Singles · 1 vs 1" : n === 2 ? "Doubles · 2 vs 2" : `${n} vs ${n}`;