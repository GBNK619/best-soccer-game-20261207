// config.js: every number the match runs on, in one place.
// Pitch, teams, match length, speeds and limits live here so tuning
// never means hunting through the simulation or the renderer.

export const VIEW_W = 960;
export const VIEW_H = 600;

// The marked pitch, in canvas pixels. The crowd ring sits outside it.
export const PITCH = { x: 70, y: 84, w: 820, h: 432 };
export const GOAL_MOUTH = 132;
export const GOAL_DEPTH = 26;
export const CROSSBAR_Z = 26;

export const MATCH_SECONDS = 120;
export const WIN_GOALS = 3;

export const PLAYER_R = 11;
export const BALL_R = 7;

export const WALK_SPEED = 2.5;
export const SPRINT_SPEED = 3.9;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 26;
export const STAMINA_REGEN = 11;

export const BALL_FRICTION = 0.988;
export const BALL_STOP = 0.12;
export const SHOT_BASE = 6.2;
export const SHOT_EXTRA = 7.0;
export const PASS_SPEED = 7.5;
export const KICK_RANGE = 26;
export const TACKLE_RANGE = 20;
export const TACKLE_COOLDOWN = 55;

export const TEAMS = [
  {
    name: 'RIMBA FC',
    short: 'RIM',
    kit: '#1faa55',
    kitDark: '#0d7a38',
    trim: '#ffffff',
    skin: ['#f2c89b', '#e8b07e', '#c98d5f', '#8a5a34', '#f7d7ae'],
    attackDir: 1,
  },
  {
    name: 'HARIMAU FC',
    short: 'HAR',
    kit: '#ff7a1a',
    kitDark: '#c85a08',
    trim: '#1c1c1c',
    skin: ['#f2c89b', '#e8b07e', '#c98d5f', '#8a5a34', '#f7d7ae'],
    attackDir: -1,
  },
];

// Home spots for a 5-a-side shape: keeper, two defenders, two forwards.
// x is a fraction across the pitch from the team's own goal.
export const FORMATION = [
  { role: 'GK', fx: 0.05, fy: 0.50 },
  { role: 'DF', fx: 0.28, fy: 0.24 },
  { role: 'DF', fx: 0.28, fy: 0.76 },
  { role: 'FW', fx: 0.58, fy: 0.30 },
  { role: 'FW', fx: 0.58, fy: 0.70 },
];

export const PLAYER_NAMES = [
  ['Budi', 'Agus', 'Rizky', 'Dedi', 'Fajar'],
  ['Andi', 'Joko', 'Slamet', 'Bambang', 'Yudi'],
];

export function goalCenterX(team) {
  // The goal the given team attacks.
  return TEAMS[team].attackDir === 1
    ? PITCH.x + PITCH.w
    : PITCH.x;
}

export function ownGoalCenterX(team) {
  return TEAMS[team].attackDir === 1
    ? PITCH.x
    : PITCH.x + PITCH.w;
}

export function pitchCenterY() {
  return PITCH.y + PITCH.h / 2;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

export function formatClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' + r : '' + r);
}
