// physics.js: the ball and the bodies. Friction, dribble, post bounces,
// goal-line checks and the airborne chip live here; nothing here draws.

import {
  BALL_FRICTION, BALL_R, BALL_STOP, CROSSBAR_Z, GOAL_DEPTH, GOAL_MOUTH,
  PITCH, PLAYER_R, clamp, dist, pitchCenterY,
} from './config.js';

export function ballInMouthY(y) {
  const cy = pitchCenterY();
  return y > cy - GOAL_MOUTH / 2 && y < cy + GOAL_MOUTH / 2;
}

export function stepBall(world, dt) {
  const b = world.ball;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  // Gravity pulls the ball down. The landing check sits outside the
  // airborne test on purpose: the old code nested it inside "z > 0",
  // so it could never fire, and a falling ball sank below the ground
  // forever. Now z is clamped at zero on landing and never goes below.
  b.z += b.vz * dt;
  if (b.z <= 0) {
    b.z = 0;
    b.vz = 0;
  } else {
    b.vz -= 0.55 * dt;
  }
  const groundDrag = b.z > 0 ? 0.995 : BALL_FRICTION;
  b.vx *= Math.pow(groundDrag, dt);
  b.vy *= Math.pow(groundDrag, dt);
  const speed = Math.hypot(b.vx, b.vy);
  if (b.z === 0 && speed < BALL_STOP) {
    b.vx = 0;
    b.vy = 0;
  }
  b.spin += speed * 0.02 * dt;
  b.trail.unshift({ x: b.x, y: b.y, z: b.z });
  if (b.trail.length > 14) b.trail.pop();

  // Goal posts: small hard circles at each mouth corner.
  for (const post of world.posts) {
    const d = dist(b.x, b.y, post.x, post.y);
    const min = BALL_R + 4;
    if (b.z < CROSSBAR_Z && d < min && d > 0.01) {
      const nx = (b.x - post.x) / d;
      const ny = (b.y - post.y) / d;
      const dot = b.vx * nx + b.vy * ny;
      if (dot < 0) {
        b.vx -= 2 * dot * nx;
        b.vy -= 2 * dot * ny;
        b.vx *= 0.82;
        b.vy *= 0.82;
      }
      b.x = post.x + nx * min;
      b.y = post.y + ny * min;
    }
  }

  // Pitch walls, except the goal mouths where the ball may cross the line.
  const top = PITCH.y + BALL_R;
  const bottom = PITCH.y + PITCH.h - BALL_R;
  if (b.y < top) { b.y = top; b.vy = Math.abs(b.vy) * 0.6; }
  if (b.y > bottom) { b.y = bottom; b.vy = -Math.abs(b.vy) * 0.6; }
  const left = PITCH.x + BALL_R;
  const right = PITCH.x + PITCH.w - BALL_R;
  if (b.x < left && !ballInMouthY(b.y)) { b.x = left; b.vx = Math.abs(b.vx) * 0.6; }
  if (b.x > right && !ballInMouthY(b.y)) { b.x = right; b.vx = -Math.abs(b.vx) * 0.6; }
}

// Returns the scoring side: 'home' when RIMBA FC (attacking right)
// put the ball in the right-hand goal, 'away' for the left-hand goal.
export function checkGoal(world) {
  const b = world.ball;
  if (b.z >= CROSSBAR_Z) return null;
  const cy = pitchCenterY();
  if (!ballInMouthY(b.y)) return null;
  if (b.x < PITCH.x - GOAL_DEPTH) return 'away';
  if (b.x > PITCH.x + PITCH.w + GOAL_DEPTH) return 'home';
  return null;
}

export function movePlayer(p, dx, dy, maxSpeed) {
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return;
  const s = Math.min(1, maxSpeed / len);
  p.x += dx * s;
  p.y += dy * s;
  p.x = clamp(p.x, PITCH.x - GOAL_DEPTH - 4, PITCH.x + PITCH.w + GOAL_DEPTH + 4);
  p.y = clamp(p.y, PITCH.y + PLAYER_R, PITCH.y + PITCH.h - PLAYER_R);
}

// Keep two players from standing inside each other.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// The carrier dribbles: the ball stays at the carrier's feet, just
// ahead of where the carrier is running.
export function dribbleBall(world, carrier) {
  const b = world.ball;
  const d = dist(b.x, b.y, carrier.x, carrier.y);
  const speed = Math.hypot(b.vx, b.vy);
  if (d < 24 && b.z < 8 && speed < 4.5) {
    const fx = carrier.fx || 0;
    const fy = carrier.fy || 0;
    const tx = carrier.x + fx * 16;
    const ty = carrier.y + fy * 16;
    b.x += (tx - b.x) * 0.35;
    b.y += (ty - b.y) * 0.35;
    b.vx = carrier.vx * 0.85;
    b.vy = carrier.vy * 0.85;
    return true;
  }
  return false;
}

// Who has the ball: the closest player inside kick range, if the ball
// is on the ground and moving slowly enough to control.
export function ballCarrier(world) {
  const b = world.ball;
  if (b.z > 10) return null;
  let best = null;
  let bestD = 26;
  for (const p of world.players) {
    const d = dist(b.x, b.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
