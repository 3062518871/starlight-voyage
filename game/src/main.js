// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between screens: title, play, shop, choice, paused, victory and
// game over; help is an overlay over play.
//
// ?seed=N fixes the sector. ?shot=cover|scan|deep|victory (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?selftest=1 runs a scripted playthrough of the real rules and prints its
// result into the page, for headless checking.
import { STEP, VIEW } from './config.js';
import { checkVictory, createGame, stepGame } from './world.js';
import { collectRelic, salvageDerelict } from './events.js';
import { ACTION_CONFIRM, ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { drawOverlay } from './ui.js';
import { ensureAudio, isMuted, playSound, setThrustHum, toggleMute } from './audio.js';
import { runSelfTest, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
/** Seconds of input ignored right after starting, so the starting keypress is not a scan. */
const START_GRACE = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createGame(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);

function announce(message) {
  status.textContent = message;
}

/** Play every sound the last step asked for. */
function playSounds(sounds) {
  for (const name of sounds) playSound(name);
}

/** Start a fresh run: a new sector from a new seed, the title left behind. */
function startGame() {
  const fresh = createGame(Math.floor(Math.random() * 4294967296));
  Object.keys(state).forEach((key) => delete state[key]);
  Object.assign(state, fresh);
  state.attract = false;
  state.screen = 'play';
  announce('Playing. Collect 3 Ancient Relics and bring them back to Lighthouse Station.');
}

/** Dock at the station: open the shop, or win when the relics are all aboard. */
function dock() {
  state.docked = true;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.waypoint = null;
  if (checkVictory(state)) {
    playSound('victory');
    announce('Victory. Three relics home.');
    return 'victory';
  }
  state.screen = 'shop';
  playSound('dock');
  announce('Docked at Lighthouse Station. Shop open.');
  return 'shop';
}

function runShot(name) {
  state.attract = false;
  const scene = stageShot(name, state);
  state.screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(state);
    drawOverlay(state, state.screen, renderer.ctx, input, playSound);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runSelftestMode() {
  const result = runSelfTest();
  const pre = document.createElement('pre');
  pre.id = 'selftest-result';
  pre.textContent = JSON.stringify(result, null, 2);
  document.body.appendChild(pre);
  document.title = result.pass ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  window.__selftest = result;
}

function runGame() {
  let screen = 'title';
  let grace = 0;
  let last = performance.now();
  let accumulator = 0;

  function toScreen(next) {
    screen = next;
    state.screen = next;
  }

  /** The mouse click this frame: a waypoint, or a shot at a pirate. */
  function handleClick(inputState) {
    const clicked = input.takeClick();
    if (clicked !== 'game') return;
    if (screen !== 'play' || state.helpOpen) return;
    // Clicking a pirate fires at it; clicking empty space sets a waypoint.
    const worldX = state.camera.x + (inputState.mouseX - VIEW.width / 2);
    const worldY = state.camera.y + (inputState.mouseY - VIEW.height / 2);
    for (const pirate of state.pirates) {
      if (Math.hypot(pirate.x - worldX, pirate.y - worldY) < 40) {
        const aim = Math.atan2(pirate.y - state.ship.y, pirate.x - state.ship.x);
        state.projectiles.push({
          x: state.ship.x + Math.cos(aim) * 22,
          y: state.ship.y + Math.sin(aim) * 22,
          vx: Math.cos(aim) * 620,
          vy: Math.sin(aim) * 620,
          life: 2, from: 'player', damage: 10, target: pirate,
        });
        playSound('laser');
        return;
      }
    }
    state.ship.waypoint = { x: worldX, y: worldY };
  }

  /** Edge-triggered interaction: dock, board, collect, or open the shop's keys. */
  function handleInteract(inputState) {
    if (!inputState.interactPressed) return;
    if (screen !== 'play') return;
    if (state.nearBeacon) {
      const sounds = [];
      if (collectRelic(state, sounds)) playSounds(sounds);
      return;
    }
    if (state.nearDerelict) {
      state.choice = state.nearDerelict;
      toScreen('choice');
      return;
    }
    if (state.nearStation) toScreen(dock());
  }

  /** Keyboard shortcuts inside the shop and the derelict's choice. */
  function handlePanelKeys(inputState) {
    if (screen === 'shop') {
      if (inputState.pressedKeys.includes('e') || inputState.pressedKeys.includes('escape')) {
        state.docked = false;
        toScreen('play');
      }
    } else if (screen === 'choice') {
      if (inputState.pressedKeys.includes('1')) {
        const sounds = [];
        salvageDerelict(state, sounds);
        playSounds(sounds);
        toScreen('play');
      } else if (inputState.pressedKeys.includes('2') || inputState.pressedKeys.includes('escape')) {
        state.choice = null;
        toScreen('play');
      }
    }
  }

  function handleActions(actions, inputState) {
    if (actions & ACTION_MUTE) {
      toggleMute();
      announce(isMuted() ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_HELP && screen === 'play') {
      state.helpOpen = !state.helpOpen;
      return;
    }
    if (actions & ACTION_RESTART && (screen === 'victory' || screen === 'gameover')) {
      startGame();
      toScreen('play');
      grace = START_GRACE;
      return;
    }
    if (actions & ACTION_CONFIRM && screen === 'title') {
      ensureAudio();
      startGame();
      toScreen('play');
      grace = START_GRACE;
      return;
    }
    if (actions & ACTION_PAUSE && screen === 'play' && !state.helpOpen) {
      toScreen('paused');
      announce('Paused.');
      return;
    }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'paused') {
      toScreen('play');
      announce('Playing.');
    }
  }

  function step(inputState, dt) {
    if (grace > 0) {
      grace -= dt;
      inputState.scan = false;
      inputState.interactPressed = false;
      inputState.thrust = false;
    }
    const sounds = stepGame(state, inputState, dt);
    playSounds(sounds);
    setThrustHum(state.ship.thrusting && screen === 'play');
    if (state.screen === 'gameover' && screen === 'play') {
      toScreen('gameover');
      announce(state.gameOverReason === 'fuel' ? 'Game over. Out of fuel.' : 'Game over. Hull destroyed.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const inputState = input.read();
    ensureAudioOnGesture(inputState);
    handleActions(actions, inputState);
    handlePanelKeys(inputState);
    if (screen === 'title') {
      while (accumulator >= STEP) {
        playSounds(stepGame(state, blankInput(), STEP));
        accumulator -= STEP;
      }
    } else if (screen === 'play') {
      handleInteract(inputState);
      while (accumulator >= STEP && screen === 'play') {
        step(inputState, STEP);
        accumulator -= STEP;
        if (state.screen === 'gameover') break;
      }
      if (screen === 'play' && state.screen === 'gameover') toScreen('gameover');
    } else {
      accumulator = 0;
    }
    renderer.draw(state);
    drawOverlay(state, screen, renderer.ctx, input, playSound);
    handleClick(inputState);
    if (state.helpOpen && screen === 'play') {
      // The help overlay freezes play while it is open.
      accumulator = 0;
    }
  }

  /** The first gesture unlocks audio; the click that starts the game counts. */
  function ensureAudioOnGesture(inputState) {
    if (inputState.mouseClicked || inputState.pressedKeys.length > 0) ensureAudio();
  }

  // Leaving the tab pauses a running game rather than letting pirates fire unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      toScreen('paused');
      announce('Paused.');
    }
  });

  announce('Starlight Voyage. Press Space or click to start.');
  requestAnimationFrame(frame);
}

/** An empty input for the title screen's attract mode. */
function blankInput() {
  return {
    thrust: false, left: false, right: false, brake: false,
    scan: false, interact: false, interactPressed: false, fire: false,
    mouseDown: false, mouseClicked: false, mouseX: 0, mouseY: 0, waypoint: null,
    pressedKeys: [],
  };
}

if (selftest) runSelftestMode();
else if (shot) runShot(shot);
else runGame();
