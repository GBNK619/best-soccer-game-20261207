// ai.js: how the nine players who are not yours behave.
// Teammates hold a shape and make runs into space, opponents press the
// carrier and tackle, and the keeper tracks the ball and dives at shots.
// The same brain drives the deterministic autopilot in shots.js.

import {
  FORMATION, GOAL_MOUTH, PITCH, SPRINT_SPEED, TACKLE_COOLDOWN,
  TACKLE_RANGE, WALK_SPEED, clamp, dist, goalCenterX, ownGoalCenterX,
  pitchCenterY,
} from './config.js';
import { movePlayer } from './physics.js';

export function homeSpot(team, index) {
  const f = FORMATION[index];
  const dir = team === 0 ? 1 : -1;
  const x = dir === 1
    ? PITCH.x + f.fx * PITCH.w
    : PITCH.x + PITCH.w - f.fx * PITCH.w;
  const y = PITCH.y + f.fy * PITCH.h;
  return { x, y };
}

function teamPlayers(world, team) {
  return world.players.filter((p) => p.team === team);
}

function nearestTo(players, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// The best pass target: the teammate furthest upfield who is open,
// preferring the wing opposite the carrier so the move switches play.
export function bestPassTarget(world, passer) {
  const mates = teamPlayers(world, passer.team).filter((p) => p !== passer);
  let best = null;
  let bestScore = -Infinity;
  const dir = passer.team === 0 ? 1 : -1;
  for (const m of mates) {
    const progress = (m.x - passer.x) * dir;
    let nearestFoe = Infinity;
    for (const f of teamPlayers(world, 1 - passer.team)) {
      nearestFoe = Math.min(nearestFoe, dist(m.x, m.y, f.x, f.y));
    }
    const score = progress * 1.4 + Math.min(nearestFoe, 220) - Math.abs(m.y - pitchCenterY()) * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

// One AI player, one step. The controlled player is skipped by the caller.
export function updateAiPlayer(world, p, dt, carrier) {
  const b = world.ball;
  const mates = teamPlayers(world, p.team);
  const foes = teamPlayers(world, 1 - p.team);
  const dir = p.team === 0 ? 1 : -1;
  const spot = homeSpot(p.team, p.num);

  if (p.role === 'GK') {
    updateKeeper(world, p, dt, carrier);
    return;
  }

  let tx;
  let ty;
  let speed = WALK_SPEED;

  if (carrier && carrier.team === p.team && carrier !== p) {
    // Off the ball, make a run: push upfield and wide into space.
    const lane = p.num % 2 === 0 ? -1 : 1;
    tx = clamp(spot.x + dir * 130, PITCH.x + 40, PITCH.x + PITCH.w - 40);
    ty = clamp(pitchCenterY() + lane * 150, PITCH.y + 40, PITCH.y + PITCH.h - 40);
    // The forward furthest from the ball sprints behind the defence.
    if (p.role === 'FW') {
      tx = clamp(b.x + dir * 150, PITCH.x + 60, PITCH.x + PITCH.w - 60);
      speed = WALK_SPEED * 1.15;
    }
  } else if (carrier && carrier.team !== p.team) {
    // Defending: the two nearest press, the rest drop to their shape.
    const ranked = [...mates].filter((m) => m.role !== 'GK')
      .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
    const pressers = ranked.slice(0, 2);
    if (pressers.includes(p)) {
      tx = b.x;
      ty = b.y;
      speed = SPRINT_SPEED * 0.92;
      tryTackle(world, p, carrier, foes);
    } else {
      tx = spot.x + dir * 40;
      ty = spot.y;
    }
  } else if (!carrier) {
    // Loose ball: the nearest outfield player chases it.
    const chaser = nearestTo(mates.filter((m) => m.role !== 'GK'), b.x, b.y);
    if (chaser === p) {
      tx = b.x;
      ty = b.y;
      speed = SPRINT_SPEED * 0.95;
    } else {
      tx = spot.x;
      ty = spot.y;
    }
  } else {
    tx = spot.x;
    ty = spot.y;
  }

  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    p.fx = dx / d;
    p.fy = dy / d;
    movePlayer(p, dx, dy, speed);
    p.vx = (dx / d) * speed;
    p.vy = (dy / d) * speed;
  } else {
    p.vx = 0;
    p.vy = 0;
  }
}

function updateKeeper(world, p, dt, carrier) {
  const b = world.ball;
  const gx = ownGoalCenterX(p.team);
  const cy = pitchCenterY();
  const ballSpeed = Math.hypot(b.vx, b.vy);
  const comingAtMe = (p.team === 0 && b.vx < -3) || (p.team === 1 && b.vx > 3);
  const nearGoal = Math.abs(b.x - gx) < 300;

  if (p.diving > 0) {
    // Mid-dive: keep flying toward the shot line.
    p.diving -= dt;
    p.x += p.dvx * dt;
    p.y += p.dvy * dt;
    p.x = clamp(p.x, PITCH.x - 30, PITCH.x + PITCH.w + 30);
    p.y = clamp(p.y, cy - GOAL_MOUTH, cy + GOAL_MOUTH);
    return;
  }

  if (comingAtMe && nearGoal && ballSpeed > 5 && b.z < 20) {
    // Dive at the shot: launch toward where the ball will cross the line.
    const t = Math.abs((gx - b.x) / (b.vx || 1));
    const aimY = clamp(b.y + b.vy * t, cy - GOAL_MOUTH / 2, cy + GOAL_MOUTH / 2);
    const dx = gx - p.x;
    const dy = aimY - p.y;
    const d = Math.hypot(dx, dy) || 1;
    p.diving = 26;
    p.dvx = (dx / d) * 7.5;
    p.dvy = (dy / d) * 7.5;
    return;
  }

  // Otherwise shuffle along the line, tracking the ball's height.
  const gxLine = p.team === 0 ? PITCH.x + 14 : PITCH.x + PITCH.w - 14;
  const targetY = clamp(cy + (b.y - cy) * 0.45, cy - GOAL_MOUTH / 2 - 10, cy + GOAL_MOUTH / 2 + 10);
  const dy = targetY - p.y;
  const dx = gxLine - p.x;
  const d = Math.hypot(dx, dy);
  if (d > 3) {
    p.fx = dx / (d || 1);
    p.fy = dy / (d || 1);
    movePlayer(p, dx, dy, WALK_SPEED * 1.1);
    p.vx = (dx / d) * WALK_SPEED;
    p.vy = (dy / d) * WALK_SPEED;
  } else {
    p.vx = 0;
    p.vy = 0;
  }
}

function tryTackle(world, p, carrier, foes) {
  if (p.tackleCd > 0) return;
  const b = world.ball;
  const d = dist(p.x, p.y, b.x, b.y);
  if (d < TACKLE_RANGE && b.z < 8) {
    p.tackleCd = TACKLE_COOLDOWN;
    // Win the ball: poke it loose toward the tackler's own half.
    const dir = p.team === 0 ? 1 : -1;
    // Tackles draw from the world's seeded RNG, so a scene replays exactly.
    const rnd = world.rng ? () => world.rng.next() : Math.random;
    b.vx = dir * 3.2 + (rnd() - 0.5) * 2;
    b.vy = (rnd() - 0.5) * 3;
    b.x += (p.x - carrier.x) * 0.1;
    b.y += (p.y - carrier.y) * 0.1;
    world.lastTackleAt = world.step;
    if (world.sounds) world.sounds.tackle();
  }
}

// Autopilot for the screenshot scenes: the controlled side plays itself.
// Returns the scripted action for this step: move vector, shoot, pass.
export function autopilotAction(world, controlled) {
  const b = world.ball;
  const dir = controlled.team === 0 ? 1 : -1;
  const gx = goalCenterX(controlled.team);
  const dBall = dist(controlled.x, controlled.y, b.x, b.y);
  const dGoal = dist(controlled.x, controlled.y, gx, pitchCenterY());
  const carrierHere = dBall < 26 && b.z < 8;

  if (carrierHere) {
    if (dGoal < 260) {
      return { x: 0, y: 0, shoot: true, charge: 0.8 };
    }
    // Dribble toward the goal, bending away from the nearest defender.
    let mx = dir;
    let my = (pitchCenterY() - controlled.y) * 0.004;
    const foes = teamPlayers(world, 1 - controlled.team);
    const near = nearestTo(foes, controlled.x, controlled.y);
    if (near && dist(near.x, near.y, controlled.x, controlled.y) < 60) {
      my += near.y > controlled.y ? -0.7 : 0.7;
    }
    const len = Math.hypot(mx, my) || 1;
    return { x: mx / len, y: my / len, shoot: false, charge: 0 };
  }
  const dx = b.x - controlled.x;
  const dy = b.y - controlled.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d, shoot: false, charge: 0 };
}
