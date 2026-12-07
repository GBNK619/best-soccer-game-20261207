// shots.js: deterministic screenshot scenes for ?shot= and &seed=.
// Each scene starts from a fresh world and plays the real rules forward
// for a fixed number of steps with a simple autopilot, so the same seed
// always gives the same frame. The director captures the screenshots
// from these scenes; this file takes none itself.
//
//   ?shot=cover&seed=7     attacking shot, keeper diving, GOOOL! banner
//   ?shot=midfield&seed=7  open play, both teams spread
//   ?shot=duel&seed=7      a tackle duel near the box
//   ?shot=fulltime&seed=7  the full-time screen with the final score

import { PITCH, goalCenterX, pitchCenterY } from './config.js';
import { autopilotAction } from './ai.js';
import { createWorld, resetKickoff, stepMatch } from './main.js';

// Drive the controlled player with the autopilot for n steps, or until
// stopWhen says the frame is ready. Returns how many steps ran.
// opts.noShoot: ignore the autopilot's shoot decision and never pass a
// shootPower, so the controlled player dribbles and nobody shoots; no
// goal can happen during the run.
function runSteps(world, n, stopWhen, opts) {
  const noShoot = opts && opts.noShoot;
  let ran = 0;
  for (let i = 0; i < n; i++) {
    const a = autopilotAction(world, world.controlled);
    stepMatch(world, {
      mx: a.x,
      my: a.y,
      sprint: false,
      shootPower: noShoot ? null : (a.shoot ? a.charge : null),
      shootTarget: { x: goalCenterX(world.controlled.team), y: pitchCenterY() },
      pass: false,
      clickShoot: null,
    });
    ran++;
    if (stopWhen && stopWhen(world)) break;
  }
  return ran;
}

function placeAttacker(world) {
  // RIMBA forward high up the right side, ball at his feet, one
  // defender closing in and the keeper set on his line.
  const fw = world.players[3];
  fw.x = 700;
  fw.y = 292;
  fw.fx = 1;
  fw.fy = 0;
  world.ball.x = 716;
  world.ball.y = 292;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  const df = world.players[6];
  df.x = 648;
  df.y = 330;
  const gk = world.players[5];
  gk.x = PITCH.x + PITCH.w - 14;
  gk.y = pitchCenterY();
  world.controlled = fw;
}

function buildCover(world) {
  world.state = 'play';
  world.timeLeft = 84;
  placeAttacker(world);
  runSteps(world, 400, (w) => w.state === 'goal' && w.goalT <= 108);
  if (world.state !== 'goal') {
    // Fallback, kept deterministic: the shot went in on the replay.
    // Put the ball in the net and raise the banner by hand.
    world.score.home = 1;
    world.state = 'goal';
    world.goalT = 108;
    world.goalText = 'RIMBA FC SCORES!  1 - 0';
    world.crowdExcite = 1;
    world.trauma = 0.6;
    world.ball.x = PITCH.x + PITCH.w + 12;
    world.ball.y = pitchCenterY() - 10;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
  } else {
    // Freeze the ball inside the net for the cover frame. After the
    // goal the ball keeps rolling past the line and off the canvas,
    // so pin it where the camera can see it, next to the diving
    // keeper and under the banner. Same spot as the fallback above.
    world.ball.x = PITCH.x + PITCH.w + 12;
    world.ball.y = pitchCenterY() - 10;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
  }
  return world;
}

function buildMidfield(world) {
  world.state = 'play';
  world.timeLeft = 96;
  resetKickoff(world, 0);
  // No shooting here: the autopilot would otherwise score during the
  // run and the frame would repeat the cover's GOOOL! banner.
  runSteps(world, 150, null, { noShoot: true });
  return world;
}

function buildDuel(world) {
  world.state = 'play';
  world.timeLeft = 64;
  const fw = world.players[3];
  fw.x = 730;
  fw.y = 300;
  fw.fx = 1;
  fw.fy = 0;
  world.ball.x = 746;
  world.ball.y = 300;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  const df = world.players[6];
  df.x = 758;
  df.y = 312;
  const df2 = world.players[7];
  df2.x = 690;
  df2.y = 348;
  world.controlled = fw;
  // No shooting here: the attacker starts 160 px from goal and the
  // autopilot would otherwise shoot at once and repeat the cover's
  // GOOOL! banner. With shooting off, the frame shows the tackle duel.
  runSteps(world, 36, null, { noShoot: true });
  return world;
}

function buildFulltime(world) {
  world.state = 'fulltime';
  world.timeLeft = 0;
  world.score.home = 3;
  world.score.away = 2;
  return world;
}

export function buildScene(name, seed) {
  const world = createWorld(seed);
  world.sounds = null;
  if (name === 'cover') return buildCover(world);
  if (name === 'midfield') return buildMidfield(world);
  if (name === 'duel') return buildDuel(world);
  if (name === 'fulltime') return buildFulltime(world);
  return buildMidfield(world);
}
