// render.js: everything the eye sees, drawn on one canvas.
// Striped pitch and marked lines, netted goals, the crowd ring, the
// players and the ball, then the HUD, the banners and the menu screens.
// The camera is the whole pitch at once, plus a trauma shake offset.

import {
  BALL_R, GOAL_DEPTH, GOAL_MOUTH, PITCH, PLAYER_R, TEAMS, VIEW_H, VIEW_W,
  clamp, formatClock, pitchCenterY,
} from './config.js';
import { CROWD_SEED, makeRng } from './random.js';

// The crowd is generated once from a fixed seed: hundreds of coloured
// dots in the ring around the pitch, each with its own jump phase.
const crowdRng = makeRng(CROWD_SEED);
const CROWD_COLORS = ['#ff5a5a', '#ffd23f', '#4fc3f7', '#ffffff', '#ff9ff3', '#7CFC98', '#ffa94d'];
const CROWD = [];
for (let i = 0; i < 420; i++) {
  const side = i % 4;
  let x;
  let y;
  if (side === 0) { x = crowdRng.range(8, VIEW_W - 8); y = crowdRng.range(6, PITCH.y - 14); }
  else if (side === 1) { x = crowdRng.range(8, VIEW_W - 8); y = crowdRng.range(PITCH.y + PITCH.h + 14, VIEW_H - 8); }
  else if (side === 2) { x = crowdRng.range(8, PITCH.x - 14); y = crowdRng.range(PITCH.y + 10, PITCH.y + PITCH.h - 10); }
  else { x = crowdRng.range(PITCH.x + PITCH.w + 14, VIEW_W - 8); y = crowdRng.range(PITCH.y + 10, PITCH.y + PITCH.h - 10); }
  CROWD.push({
    x, y,
    color: CROWD_COLORS[i % CROWD_COLORS.length],
    phase: crowdRng.range(0, Math.PI * 2),
    size: crowdRng.range(2.2, 3.6),
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  // Mown stripes, alternating light and dark green.
  const stripes = 10;
  const sw = PITCH.w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2fae4e' : '#279c44';
    ctx.fillRect(PITCH.x + i * sw, PITCH.y, sw + 1, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  const cx = PITCH.x + PITCH.w / 2;
  const cy = pitchCenterY();
  // Halfway line and centre circle with spot.
  ctx.beginPath();
  ctx.moveTo(cx, PITCH.y);
  ctx.lineTo(cx, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  // Boxes, six-yard boxes, penalty spots and corner arcs, both ends.
  for (const dir of [1, -1]) {
    const gx = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const s = dir;
    ctx.strokeRect(dir === 1 ? PITCH.x : PITCH.x + PITCH.w - 118, cy - 108, 118, 216);
    ctx.strokeRect(dir === 1 ? PITCH.x : PITCH.x + PITCH.w - 52, cy - 58, 52, 116);
    ctx.beginPath();
    ctx.arc(gx + s * 82, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc outside the box.
    ctx.beginPath();
    ctx.arc(gx + s * 82, cy, 52, dir === 1 ? -0.9 : Math.PI - 0.9, dir === 1 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
    // Corner arcs.
    for (const cornerY of [PITCH.y, PITCH.y + PITCH.h]) {
      ctx.beginPath();
      ctx.arc(gx, cornerY, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const cy = pitchCenterY();
  for (const dir of [1, -1]) {
    const gx = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const netX = dir === 1 ? gx - GOAL_DEPTH : gx;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(netX, cy - GOAL_MOUTH / 2, GOAL_DEPTH, GOAL_MOUTH);
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const y = cy - GOAL_MOUTH / 2 + (GOAL_MOUTH / 6) * i;
      ctx.beginPath();
      ctx.moveTo(netX, y);
      ctx.lineTo(netX + GOAL_DEPTH, y);
      ctx.stroke();
    }
    for (let i = 1; i < 4; i++) {
      const x = netX + (GOAL_DEPTH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(x, cy - GOAL_MOUTH / 2);
      ctx.lineTo(x, cy + GOAL_MOUTH / 2);
      ctx.stroke();
    }
    // Posts and crossbar, bright white so the target reads.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(gx, cy - GOAL_MOUTH / 2);
    ctx.lineTo(gx, cy + GOAL_MOUTH / 2);
    ctx.stroke();
  }
}

function drawCrowd(ctx, world) {
  const jump = world.crowdExcite;
  for (const dot of CROWD) {
    const lift = jump > 0 ? Math.abs(Math.sin(world.time * 6 + dot.phase)) * 7 * jump : 0;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - lift, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
  // Simple stand boards behind each goal, in the team colours.
}

function drawPlayer(ctx, world, p, controlled) {
  const team = TEAMS[p.team];
  // Shadow, then the body, then the kit number.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + PLAYER_R - 2, PLAYER_R, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.kit;
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Skin dot for the head direction, and a white ring on the controlled player.
  ctx.fillStyle = team.skin[p.num % team.skin.length];
  ctx.beginPath();
  ctx.arc(p.x + (p.fx || 0) * 4, p.y + (p.fy || 0) * 4 - 2, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num + 1), p.x, p.y + 4);
  ctx.textBaseline = 'alphabetic';
  if (controlled === p) {
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2);
    ctx.stroke();
    // Small marker above the controlled player.
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 12);
    ctx.lineTo(p.x - 5, p.y - PLAYER_R - 5);
    ctx.lineTo(p.x + 5, p.y - PLAYER_R - 5);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  // Trail: fading white ghosts of where the ball just travelled.
  for (let i = b.trail.length - 1; i >= 1; i--) {
    const t = b.trail[i];
    const alpha = 0.22 * (1 - i / b.trail.length);
    ctx.fillStyle = 'rgba(255,255,255,' + alpha.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_R * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // The shadow stays on the ground and shrinks as the ball rises.
  // Height is clamped at zero first, so a bad height can never make
  // the shadow scale or the ball radius go negative and throw in arc.
  const h = Math.max(0, b.z || 0);
  const shadowScale = clamp(1 - h / 90, 0.4, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 3, BALL_R * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself grows while airborne, so a chip reads as height.
  // Radius is floored at 1 so arc can never be handed a negative value.
  const r = Math.max(1, BALL_R + h * 0.09);
  const by = b.y - h;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(b.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Dark patches that spin with the ball, so speed reads at a glance.
  ctx.fillStyle = '#222222';
  const a = b.spin || 0;
  for (let i = 0; i < 3; i++) {
    const ang = a + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(ang) * r * 0.55, by + Math.sin(ang) * r * 0.55, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawConfetti(ctx, world) {
  for (const c of world.confetti) {
    ctx.fillStyle = c.color;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillRect(-3, -2, 6, 4);
    ctx.restore();
  }
}

function drawHud(ctx, world) {
  // Scoreboard, top centre: team names, big score, clock beside it.
  const bw = 440;
  const bx = VIEW_W / 2 - bw / 2;
  ctx.fillStyle = 'rgba(10,20,14,0.88)';
  roundRect(ctx, bx, 8, bw, 46, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, bx, 8, bw, 46, 8);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7dff9e';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('RIMBA FC', bx + 62, 31);
  ctx.fillStyle = '#ffb066';
  ctx.fillText('HARIMAU FC', bx + bw - 62, 31);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(world.score.home + ' - ' + world.score.away, bx + 170, 31);
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(formatClock(world.timeLeft), bx + 270, 31);
  ctx.textBaseline = 'alphabetic';

  // Stamina bar, bottom left, with a label and a sprint hint.
  const sx = 14;
  const sy = VIEW_H - 34;
  ctx.fillStyle = 'rgba(10,20,14,0.85)';
  roundRect(ctx, sx - 4, sy - 18, 208, 40, 7);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STAMINA', sx, sy - 4);
  const frac = clamp(world.controlled.stamina / 100, 0, 1);
  ctx.fillStyle = '#123524';
  roundRect(ctx, sx, sy + 2, 190, 10, 5);
  ctx.fill();
  ctx.fillStyle = frac > 0.3 ? '#37d67a' : '#ff5a5a';
  if (frac > 0) {
    roundRect(ctx, sx, sy + 2, 190 * frac, 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD move  SPACE hold to shoot  X pass  SHIFT sprint  Click to shoot', 232, VIEW_H - 12);
}

function drawCharge(ctx, world) {
  if (!world.charging || world.charge <= 0.02) return;
  const p = world.controlled;
  const w = 54;
  const x = p.x - w / 2;
  const y = p.y - PLAYER_R - 24;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 2, y - 2, w + 4, 10, 4);
  ctx.fill();
  ctx.fillStyle = world.charge > 0.75 ? '#ff5a5a' : '#ffe14d';
  roundRect(ctx, x, y, w * clamp(world.charge, 0, 1), 6, 3);
  ctx.fill();
}

function drawBanner(ctx, world) {
  if (world.state !== 'goal') return;
  const t = world.goalT;
  const pop = t < 0.25 ? t / 0.25 : 1;
  const size = 74 * (0.7 + 0.3 * pop);
  ctx.save();
  ctx.translate(VIEW_W / 2, 250);
  ctx.rotate(Math.sin(world.time * 2) * 0.02);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + Math.round(size) + 'px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText('GOOOL!', 0, 0);
  ctx.fillStyle = '#ffe14d';
  ctx.fillText('GOOOL!', 0, 0);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeText(world.goalText, 0, 52);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(world.goalText, 0, 52);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

function drawCountdown(ctx, world) {
  if (world.state !== 'countdown') return;
  const n = world.countdownText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.strokeText(n, VIEW_W / 2, 270);
  ctx.fillStyle = n === 'GO!' ? '#37d67a' : '#ffffff';
  ctx.fillText(n, VIEW_W / 2, 270);
  ctx.textBaseline = 'alphabetic';
}

function drawMenu(ctx, world) {
  ctx.fillStyle = 'rgba(6,18,10,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('KAMPUNG CUP', VIEW_W / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Five-a-Side Street Soccer', VIEW_W / 2, 192);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#c9f7d4';
  ctx.fillText('RIMBA FC  vs  HARIMAU FC   -   First to 3 goals, or 2:00 on the clock', VIEW_W / 2, 228);
  ctx.fillText('WASD or arrows to move  -  Hold SPACE to charge a shot, release to shoot', VIEW_W / 2, 258);
  ctx.fillText('X or K to pass  -  SHIFT to sprint  -  Click anywhere to shoot there', VIEW_W / 2, 284);
  // Start button.
  const b = world.startButton;
  ctx.fillStyle = '#ffe14d';
  roundRect(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fill();
  ctx.fillStyle = '#123524';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('KICK OFF', VIEW_W / 2, b.y + b.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('or press ENTER', VIEW_W / 2, b.y + b.h + 28);
}

function drawFulltime(ctx, world) {
  ctx.fillStyle = 'rgba(6,18,10,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW_W / 2, 150);
  const home = world.score.home;
  const away = world.score.away;
  const result = home > away ? 'RIMBA FC WIN THE CUP!' : away > home ? 'HARIMAU FC WIN THE CUP!' : 'A DRAW UNDER THE FLOODLIGHTS';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('RIMBA FC  ' + home + ' - ' + away + '  HARIMAU FC', VIEW_W / 2, 215);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#7dff9e';
  ctx.fillText(result, VIEW_W / 2, 260);
  const b = world.againButton;
  ctx.fillStyle = '#ffe14d';
  roundRect(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fill();
  ctx.fillStyle = '#123524';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('PLAY AGAIN', VIEW_W / 2, b.y + b.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('or press R', VIEW_W / 2, b.y + b.h + 28);
}

export function drawWorld(ctx, world) {
  ctx.save();
  // Trauma shake, from game feel: offset only, never the simulation.
  const s = world.trauma * world.trauma;
  if (s > 0.001) {
    const t = world.time * 31;
    ctx.translate(s * 10 * Math.sin(t * 1.7), s * 8 * Math.sin(t * 2.3));
  }
  ctx.fillStyle = '#14532a';
  ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
  drawCrowd(ctx, world);
  drawPitch(ctx);
  drawGoals(ctx);
  // Players, sorted so lower ones draw last.
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, world, p, world.controlled);
  drawBall(ctx, world);
  drawConfetti(ctx, world);
  ctx.restore();
  drawHud(ctx, world);
  drawCharge(ctx, world);
  drawBanner(ctx, world);
  drawCountdown(ctx, world);
  if (world.state === 'menu') drawMenu(ctx, world);
  if (world.state === 'fulltime') drawFulltime(ctx, world);
}
