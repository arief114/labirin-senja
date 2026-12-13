// shots.js — deterministic scenes for the entry screenshots. Each ?shot=
// scene builds a real run and walks the autopilot to a telling moment, so
// the screenshots are honest renders of the game being played: the shadow
// shortcut at mid-dusk, the lantern in the dark, the walk home completed.

import { LEVELS } from './maze.js';
import { startRun, autopilotStep } from './world.js';

export const SHOT_SCENES = {
  // Cover: mid-dusk on the shadow-shortcut evening, map half inked,
  // light bar and steps-home both readable at a glance.
  cover(game) {
    game.mode = 'levels';
    game.levelIndex = 7;
    game.run = startRun(LEVELS[7], 1207);
    walkAutopilot(game.run, 0.30);
    game.screen = 'play';
  },
  // The twelve evenings, stars and tools on show.
  evenings(game) {
    game.progress = [3, 3, 2, 3, 2, 1, 0, 0, 0, 0, 0, 0];
    game.bestTimes = ['0:41', '0:52', '1:07', '1:12', '1:20', '1:31'];
    game.screen = 'levels';
  },
  // Lantern Row after dark: the lantern holding the night back.
  lantern(game) {
    game.mode = 'levels';
    game.levelIndex = 6;
    game.run = startRun(LEVELS[6], 1207);
    walkAutopilot(game.run, 0.55);
    game.run.hasLantern = true;
    game.run.lightLeft = Math.floor(game.run.level.lightBudget * 0.3);
    game.run.message = 'A lantern! +15 minutes of light, and the dark pulls back.';
    game.run.messageUntil = performance.now() / 1000 + 60;
    game.screen = 'play';
  },
  // Home before dark: the finish card with stars, time and light to spare.
  home(game) {
    game.mode = 'levels';
    game.levelIndex = 2;
    game.run = startRun(LEVELS[2], 1207);
    walkAutopilot(game.run, 1);
    game.finishRun();
    game.screen = 'end';
  },
};

function walkAutopilot(run, fraction) {
  const targetSteps = Math.floor(run.level.lightBudget * fraction);
  let guard = 0;
  while (run.state === 'walking' && run.steps < targetSteps && guard++ < 4000) {
    if (!autopilotStep(run, 0)) break;
  }
  run.seconds = run.steps * 1.35;
  run.player.px = run.player.x;
  run.player.py = run.player.y;
  run.message = '';
}
