// Procedural sound: every effect is an oscillator (or two) shaped in code, so the game
// needs no audio files at all. The context only starts after a user gesture, and M mutes.
let context = null;
let muted = false;
let thrustNodes = null;

/** Create the audio context on the first user gesture; safe to call any time. */
export function ensureAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume().catch(() => {});
    return;
  }
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    context = new AudioContext();
  } catch {
    context = null;
  }
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (muted) stopThrustHum();
  return muted;
}

/** One shaped tone: frequency slide, gain envelope, then silence. */
function tone(freqFrom, freqTo, duration, type, volume, delay = 0) {
  if (!context || muted) return;
  try {
    const t0 = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqFrom), t0);
    if (freqTo !== freqFrom) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + duration);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(context.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  } catch {
    // Audio is decoration: a failure never stops the game.
  }
}

/** The engine hum while thrusting: a low sawtooth that follows the throttle. */
export function setThrustHum(on) {
  if (!context || muted) {
    if (!on) stopThrustHum();
    return;
  }
  if (on && !thrustNodes) {
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 52;
      gain.gain.value = 0.035;
      osc.connect(gain).connect(context.destination);
      osc.start();
      thrustNodes = { osc, gain };
    } catch {
      thrustNodes = null;
    }
  } else if (!on) {
    stopThrustHum();
  }
}

function stopThrustHum() {
  if (!thrustNodes) return;
  try {
    thrustNodes.gain.gain.linearRampToValueAtTime(0, context.currentTime + 0.08);
    thrustNodes.osc.stop(context.currentTime + 0.12);
  } catch {
    // Already stopped.
  }
  thrustNodes = null;
}

/** Play one of the game's named sounds. */
export function playSound(name) {
  if (!context || muted) return;
  switch (name) {
    case 'scan':
      tone(880, 1760, 0.5, 'sine', 0.12);
      tone(440, 880, 0.5, 'sine', 0.06, 0.05);
      break;
    case 'scanReveal':
      tone(660, 660, 0.12, 'triangle', 0.1);
      tone(990, 990, 0.18, 'triangle', 0.1, 0.1);
      break;
    case 'harvest':
      tone(300 + Math.random() * 120, 240, 0.08, 'square', 0.04);
      break;
    case 'discovery':
      tone(523, 523, 0.16, 'sine', 0.12);
      tone(659, 659, 0.16, 'sine', 0.12, 0.12);
      tone(784, 784, 0.3, 'sine', 0.12, 0.24);
      break;
    case 'relic':
      tone(392, 392, 0.2, 'sine', 0.12);
      tone(523, 523, 0.2, 'sine', 0.12, 0.15);
      tone(659, 659, 0.2, 'sine', 0.12, 0.3);
      tone(1047, 1047, 0.5, 'sine', 0.12, 0.45);
      break;
    case 'laser':
      tone(1400, 300, 0.12, 'sawtooth', 0.05);
      break;
    case 'pirateFire':
      tone(220, 110, 0.18, 'square', 0.05);
      break;
    case 'explosion':
      tone(160, 40, 0.7, 'sawtooth', 0.16);
      tone(90, 30, 0.9, 'triangle', 0.14, 0.05);
      break;
    case 'hit':
      tone(200, 90, 0.2, 'square', 0.1);
      break;
    case 'thud':
      tone(120, 60, 0.25, 'triangle', 0.12);
      break;
    case 'heat':
      tone(180, 240, 0.3, 'sawtooth', 0.04);
      break;
    case 'alarm':
      tone(660, 660, 0.16, 'square', 0.08);
      tone(660, 660, 0.16, 'square', 0.08, 0.22);
      break;
    case 'wormhole':
      tone(200, 1200, 0.6, 'sine', 0.1);
      tone(1200, 200, 0.6, 'sine', 0.08, 0.1);
      break;
    case 'rescue':
      tone(440, 440, 0.2, 'triangle', 0.1);
      tone(554, 554, 0.3, 'triangle', 0.1, 0.18);
      break;
    case 'buy':
      tone(880, 880, 0.1, 'triangle', 0.1);
      tone(1175, 1175, 0.2, 'triangle', 0.1, 0.09);
      break;
    case 'dock':
      tone(330, 330, 0.15, 'sine', 0.1);
      tone(440, 440, 0.25, 'sine', 0.1, 0.14);
      break;
    case 'victory':
      [523, 659, 784, 1047, 1319].forEach((freq, i) => tone(freq, freq, 0.4, 'sine', 0.12, i * 0.16));
      break;
    case 'gameover':
      [392, 370, 349, 311].forEach((freq, i) => tone(freq, freq * 0.94, 0.45, 'triangle', 0.1, i * 0.22));
      break;
    case 'thrust':
      break;
    default:
      break;
  }
}
