# best-soccer-game-20261207

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/GBNK619/best-soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/GBNK619/best-soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Kampung Cup is a top-down arcade street soccer game for the make.fun Best Soccer Game bounty (best-soccer-game-20261207-1600). RIMBA FC in green takes on HARIMAU FC in orange on a marked five-a-side pitch under the floodlights, with a 2:00 clock and the first team to 3 goals taking the cup. You control the teammate nearest the ball, shape moves with passes and charged chip shots, manage sprint stamina, and watch the crowd jump when the ball crosses the line.

## Run it

```sh
python3 -m http.server --directory game 8080
```

Then open http://localhost:8080 in a desktop browser. No build step and no network requests: every file the game loads sits under game/.

## Controls

- WASD or arrow keys: move the controlled player
- Hold SPACE: charge a shot, release to shoot toward the opponent goal
- X or K: pass to the best-placed teammate
- SHIFT: sprint (drains stamina, shown bottom-left)
- Mouse click: shoot the ball toward the clicked point
- Click KICK OFF or press ENTER to start; R or PLAY AGAIN to restart after full time

## Screenshot scenes

The game ships deterministic scenes for screenshots, driven by `?shot=` plus `&seed=`:

- `?shot=cover&seed=7`: an attacking shot on goal with the keeper diving and the GOOOL! banner up
- `?shot=midfield&seed=7`: open play with both teams spread
- `?shot=duel&seed=7`: a tackle duel near the box
- `?shot=fulltime&seed=7`: the full-time screen with the final score

Each scene plays the real rules forward from a fresh world for a fixed number of steps with an autopilot, so the same seed always gives the same frame.

## Files

- `game/index.html`, `game/style.css`: the page and its surround
- `game/src/config.js`: pitch, teams, speeds and match rules
- `game/src/random.js`: the seeded PRNG behind the crowd and the scenes
- `game/src/input.js`: keyboard and mouse, read as named actions
- `game/src/audio.js`: whistle, kick and crowd cheer, synthesised in WebAudio
- `game/src/physics.js`: ball, dribble, posts and goal-line checks
- `game/src/ai.js`: runs, pressing, tackling and the diving keeper
- `game/src/render.js`: pitch, crowd, players, ball, HUD and banners
- `game/src/shots.js`: the deterministic screenshot scenes
- `game/src/main.js`: the match loop and state machine
- `main.ts`: the entry program that hands game/ and screenshots/ in

---

<sub>Entered on [make.fun](https://make.fun/?ref=7f0qee22&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
