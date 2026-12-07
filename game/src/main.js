// main.js: the match itself. It builds the world, steps it sixty times
// a second, turns keyboard and mouse input into actions, and owns the
// state machine: menu, countdown, play, goal, fulltime.
// The screenshot scenes in shots.js reuse createWorld and stepMatch,
// so a scene frame and a live frame come from the same rules.

import {
  FORMATION, GOAL_MOUTH, MATCH_SECONDS, PASS_SPEED, PITCH, PLAYER_NAMES,
  PLAYER_R, SHOT_BASE, SHOT_EXTRA, SPRINT_SPEED, STAMINA_DRAIN,
  STAMINA_MAX, STAMINA_REGEN, VIEW_H, VIEW_W, WALK_SPEED, clamp, dist,
  goalCenterX, pitchCenterY,
} from './config.js';
import { Input } from './input.js';
import { makeRng } from './random.js';
import { SoundBank } from './audio.js';
import { ballCarrier, checkGoal, dribbleBall, movePlayer, separatePlayers, stepBall } from './physics.js';
import { bestPassTarget, homeSpot, updateAiPlayer } from './ai.js';
import { drawWorld } from './render.js';
import { buildScene } from './shots.js';

export function createWorld(seed) {
  const players = [];
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < 5; i++) {
      const spot = homeSpot(team, i);
      players.push({
        team, num: i, role: FORMATION[i].role, name: PLAYER_NAMES[team][i],
        x: spot.x, y: spot.y, vx: 0, vy: 0, fx: team === 0 ? 1 : -1, fy: 0,
        stamina: STAMINA_MAX, tackleCd: 0, diving: 0, dvx: 0, dvy: 0,
      });
    }
  }
  const cy = pitchCenterY();
  return {
    seed: seed || 7,
    rng: makeRng(seed || 7),
    step: 0,
    time: 0,
    timeLeft: MATCH_SECONDS,
    state: 'menu',
    countdownT: 0,
    countdownText: '3',
    score: { home: 0, away: 0 },
    ball: { x: PITCH.x + PITCH.w / 2, y: cy, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, trail: [] },
    players,
    posts: [
      { x: PITCH.x, y: cy - GOAL_MOUTH / 2 },
      { x: PITCH.x, y: cy + GOAL_MOUTH / 2 },
      { x: PITCH.x + PITCH.w, y: cy - GOAL_MOUTH / 2 },
      { x: PITCH.x + PITCH.w, y: cy + GOAL_MOUTH / 2 },
    ],
    controlled: players[3],
    charge: 0,
    charging: false,
    trauma: 0,
    confetti: [],
    crowdExcite: 0,
    goalT: 0,
    goalText: '',
    lastTackleAt: -999,
    sounds: null,
    startButton: { x: VIEW_W / 2 - 130, y: 330, w: 260, h: 56 },
    againButton: { x: VIEW_W / 2 - 130, y: 310, w: 260, h: 56 },
  };
}

export function resetKickoff(world, kickTeam) {
  for (const p of world.players) {
    const spot = homeSpot(p.team, p.num);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.diving = 0;
    p.tackleCd = 0;
    p.stamina = Math.max(p.stamina, 60);
  }
  const cy = pitchCenterY();
  world.ball.x = PITCH.x + PITCH.w / 2;
  world.ball.y = cy;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.trail = [];
  world.charge = 0;
  world.charging = false;
  world.trauma = 0;
  // Kickoff goes to the team that just conceded, or RIMBA at the start.
  const kickers = world.players.filter((p) => p.team === kickTeam && p.role === 'FW');
  const kicker = kickers[0];
  world.ball.x = kicker.x + (kickTeam === 0 ? 18 : -18);
  world.ball.y = kicker.y;
  world.controlled = nearestOutfield(world, 0);
}

function nearestOutfield(world, team) {
  const b = world.ball;
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best || world.players[3];
}

function spawnConfetti(world) {
  const colors = ['#ffe14d', '#ff5a5a', '#4fc3f7', '#7dff9e', '#ff9ff3', '#ffffff'];
  // Confetti draws from the world's seeded RNG, so a scene replays exactly.
  const rnd = world.rng ? () => world.rng.next() : Math.random;
  for (let i = 0; i < 90; i++) {
    world.confetti.push({
      x: VIEW_W / 2 + (rnd() - 0.5) * 420,
      y: 120 + rnd() * 120,
      vx: (rnd() - 0.5) * 2.4,
      vy: 1 + rnd() * 2.2,
      rot: rnd() * Math.PI,
      vr: (rnd() - 0.5) * 0.2,
      color: colors[i % colors.length],
      life: 150 + Math.floor(rnd() * 60),
    });
  }
}

function scoreGoal(world, side) {
  world.score[side]++;
  const scorer = side === 'home' ? 'RIMBA FC' : 'HARIMAU FC';
  world.goalText = scorer + ' SCORES!  ' + world.score.home + ' - ' + world.score.away;
  world.state = 'goal';
  world.goalT = 132;
  world.crowdExcite = 1;
  world.trauma = 1;
  spawnConfetti(world);
  if (world.sounds) world.sounds.cheer(true);
}

function startCountdown(world, frames) {
  world.state = 'countdown';
  world.countdownT = frames;
  world.countdownText = '3';
}

function endMatch(world) {
  world.state = 'fulltime';
  world.charging = false;
  world.charge = 0;
  if (world.sounds) world.sounds.whistle(3);
}

export function shootBall(world, p, tx, ty, power) {
  const b = world.ball;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = SHOT_BASE + SHOT_EXTRA * clamp(power, 0.1, 1);
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  // A charged shot chips: the ball leaves the ground and grows as it rises.
  b.vz = clamp(power, 0, 1) * 8;
  b.x += (dx / d) * 14;
  b.y += (dy / d) * 14;
  if (world.sounds) world.sounds.kick(power);
}

export function passBall(world, p) {
  const target = bestPassTarget(world, p);
  if (!target) return;
  const b = world.ball;
  const tx = target.x + target.vx * 8;
  const ty = target.y + target.vy * 8;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  b.vx = (dx / d) * PASS_SPEED;
  b.vy = (dy / d) * PASS_SPEED;
  b.vz = 0;
  if (world.sounds) world.sounds.kick(0.4);
}

// One fixed step of the match. act is the controlled player's action:
// { mx, my, sprint, shootPower, shootTarget, pass, clickShoot }.
export function stepMatch(world, act) {
  world.step++;
  world.time += 1 / 60;
  world.trauma = Math.max(0, world.trauma - 0.018);
  world.crowdExcite = Math.max(0, world.crowdExcite - 0.004);
  for (const c of world.confetti) {
    c.x += c.vx;
    c.y += c.vy;
    c.rot += c.vr;
    c.life--;
  }
  world.confetti = world.confetti.filter((c) => c.life > 0 && c.y < VIEW_H + 20);

  if (world.state === 'countdown') {
    world.countdownT--;
    const t = world.countdownT;
    world.countdownText = t > 100 ? '3' : t > 50 ? '2' : t > 25 ? '1' : 'GO!';
    if (t <= 0) {
      world.state = 'play';
      if (world.sounds) world.sounds.whistle(1);
    }
    return;
  }

  if (world.state === 'goal') {
    world.goalT--;
    stepBall(world, 1);
    if (world.goalT <= 0) {
      if (world.score.home >= 3 || world.score.away >= 3) {
        endMatch(world);
      } else {
        resetKickoff(world, world.score.home > world.score.away ? 1 : 0);
        startCountdown(world, 75);
      }
    }
    return;
  }

  if (world.state !== 'play') return;

  world.timeLeft -= 1 / 60;
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    endMatch(world);
    return;
  }

  const ctrl = world.controlled;
  const carrier = ballCarrier(world);

  // The controlled player moves, sprinting only while stamina lasts.
  if (act) {
    const wantSprint = act.sprint && ctrl.stamina > 1;
    const speed = wantSprint ? SPRINT_SPEED : WALK_SPEED;
    if (act.mx !== 0 || act.my !== 0) {
      ctrl.fx = act.mx;
      ctrl.fy = act.my;
      movePlayer(ctrl, act.mx, act.my, speed);
      ctrl.vx = act.mx * speed;
      ctrl.vy = act.my * speed;
    } else {
      ctrl.vx = 0;
      ctrl.vy = 0;
    }
    if (wantSprint) ctrl.stamina = Math.max(0, ctrl.stamina - STAMINA_DRAIN / 60);
    else ctrl.stamina = Math.min(STAMINA_MAX, ctrl.stamina + STAMINA_REGEN / 60);

    if (carrier === ctrl) {
      if (act.shootPower != null && act.shootPower > 0) {
        const target = act.shootTarget || { x: goalCenterX(0), y: pitchCenterY() };
        shootBall(world, ctrl, target.x, target.y, act.shootPower);
      } else if (act.pass) {
        passBall(world, ctrl);
      } else if (act.clickShoot) {
        const d = dist(world.ball.x, world.ball.y, act.clickShoot.x, act.clickShoot.y);
        shootBall(world, ctrl, act.clickShoot.x, act.clickShoot.y, clamp(d / 420, 0.35, 1));
      }
    }
  }

  // Everyone else plays their own game.
  const nowCarrier = ballCarrier(world);
  for (const p of world.players) {
    if (p === ctrl) continue;
    if (p.tackleCd > 0) p.tackleCd--;
    updateAiPlayer(world, p, 1, nowCarrier);
  }

  if (nowCarrier) dribbleBall(world, nowCarrier);
  separatePlayers(world.players);
  stepBall(world, 1);

  // A weak shot at the keeper gets saved: the dive deflects it wide.
  // Strong shots (speed 9 or more) beat him, and a dribbled ball is too
  // slow to count as a shot, so attacking play is not punished.
  for (const gk of world.players) {
    if (gk.role !== 'GK') continue;
    const b = world.ball;
    const towardGoal = (gk.team === 0 && b.vx < -3) || (gk.team === 1 && b.vx > 3);
    const speed = Math.hypot(b.vx, b.vy);
    if (towardGoal && speed > 4.5 && speed < 9 && b.z < 20 && dist(b.x, b.y, gk.x, gk.y) < 20) {
      b.vx = -b.vx * 0.45 + (gk.team === 0 ? 2 : -2);
      b.vy = (b.y - gk.y) * 0.25 + b.vy * 0.3;
      b.vz = 3;
      b.x = gk.x + (gk.team === 0 ? 16 : -16);
      if (world.sounds) world.sounds.tackle();
    }
  }

  // Control switches to the RIMBA outfield player nearest the ball.
  const next = nearestOutfield(world, 0);
  if (next && next !== ctrl) world.controlled = next;

  const goal = checkGoal(world);
  if (goal) scoreGoal(world, goal);
}

function startMatch(world) {
  world.score.home = 0;
  world.score.away = 0;
  world.timeLeft = MATCH_SECONDS;
  world.confetti = [];
  world.crowdExcite = 0;
  resetKickoff(world, 0);
  startCountdown(world, 150);
  if (world.sounds) world.sounds.whistle(1);
}

function insideButton(x, y, b) {
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}

export function start() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seed = parseInt(params.get('seed') || '7', 10) || 7;

  if (shotName) {
    // Screenshot mode: build one frozen deterministic scene and keep
    // painting that exact frame, so the capture is stable.
    const world = buildScene(shotName, seed);
    world.sounds = null;
    const paint = () => {
      drawWorld(ctx, world);
      requestAnimationFrame(paint);
    };
    paint();
    return;
  }

  const world = createWorld(seed);
  world.sounds = new SoundBank();
  const input = new Input(canvas);
  let prevShootHeld = false;
  let wasCharging = false;

  function frame() {
    const click = input.consumeClick();
    if (world.state === 'menu') {
      if (input.wasPressed('start')) {
        world.sounds.ensure();
        world.sounds.click();
        startMatch(world);
      } else if (click && insideButton(click.x, click.y, world.startButton)) {
        world.sounds.ensure();
        world.sounds.click();
        startMatch(world);
      }
    } else if (world.state === 'fulltime') {
      if (input.wasPressed('restart')) {
        world.sounds.click();
        startMatch(world);
      } else if (click && insideButton(click.x, click.y, world.againButton)) {
        world.sounds.click();
        startMatch(world);
      }
    } else if (world.state === 'play') {
      const axis = input.moveAxis();
      const carrier = ballCarrier(world);
      const shootHeld = input.held('shoot');
      let shootPower = null;
      let clickShoot = null;
      if (carrier === world.controlled) {
        if (shootHeld) {
          world.charging = true;
          world.charge = Math.min(1, world.charge + 1 / 54);
        } else if (prevShootHeld && wasCharging && world.charge > 0.08) {
          shootPower = world.charge;
          world.charging = false;
          world.charge = 0;
        } else {
          world.charging = false;
          world.charge = 0;
        }
        if (click && !shootHeld) clickShoot = click;
      } else {
        world.charging = false;
        world.charge = 0;
      }
      wasCharging = world.charging;
      prevShootHeld = shootHeld;
      stepMatch(world, {
        mx: axis.x,
        my: axis.y,
        sprint: input.held('sprint'),
        shootPower,
        shootTarget: null,
        pass: input.wasPressed('pass'),
        clickShoot,
      });
    } else {
      stepMatch(world, null);
    }
    drawWorld(ctx, world);
    input.endFrame();
    requestAnimationFrame(frame);
  }

  canvas.addEventListener('mousedown', () => world.sounds.ensure());
  frame();
}

start();
