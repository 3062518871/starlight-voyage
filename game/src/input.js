// Keyboard and mouse: held keys, pressed-this-frame edges, and clicks, translated into
// one input object the simulation reads every step. Buttons the UI draws register here,
// so a click on a panel button never also sets a waypoint.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_HELP = 4;
export const ACTION_MUTE = 8;
export const ACTION_RESTART = 16;

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const buttons = [];
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let mouseClicked = false;

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    const key = keyName(event);
    if (!event.repeat) pressed.add(key);
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyName(event));
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });

  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
  }

  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('mousedown', (event) => {
    updateMouse(event);
    mouseDown = true;
    mouseClicked = true;
  });
  window.addEventListener('mouseup', () => {
    mouseDown = false;
  });

  /** The UI calls this each frame for every button it drew, topmost last. */
  function registerButton(x, y, width, height, onClick) {
    buttons.push({ x, y, width, height, onClick });
  }

  /** Read the held keys as a simulation input for this step. */
  function read() {
    const thrust = keys.has('w') || keys.has('arrowup');
    const left = keys.has('a') || keys.has('arrowleft');
    const right = keys.has('d') || keys.has('arrowright');
    const brake = keys.has('s') || keys.has('arrowdown');
    const input = {
      thrust, left, right, brake,
      scan: pressed.has(' '),
      interact: keys.has('e'),
      interactPressed: pressed.has('e'),
      fire: pressed.has('f'),
      mouseDown,
      mouseClicked,
      mouseX, mouseY,
      waypoint: null,
      pressedKeys: [...pressed],
    };
    pressed.clear();
    return input;
  }

  /** Actions that are edges, not holds: confirm, pause, help, mute, restart. */
  function takeActions() {
    let actions = 0;
    if (pressed.has(' ') || pressed.has('enter')) actions |= ACTION_CONFIRM;
    if (pressed.has('p') || pressed.has('escape')) actions |= ACTION_PAUSE;
    if (pressed.has('h')) actions |= ACTION_HELP;
    if (pressed.has('m')) actions |= ACTION_MUTE;
    if (pressed.has('r')) actions |= ACTION_RESTART;
    return actions;
  }

  /** Deliver a click: the topmost button under the mouse wins, else it is a game click. */
  function takeClick() {
    if (!mouseClicked) return null;
    mouseClicked = false;
    for (let i = buttons.length - 1; i >= 0; i -= 1) {
      const b = buttons[i];
      if (mouseX >= b.x && mouseX <= b.x + b.width && mouseY >= b.y && mouseY <= b.y + b.height) {
        buttons.length = 0;
        b.onClick();
        return 'button';
      }
    }
    buttons.length = 0;
    return 'game';
  }

  function clearButtons() {
    buttons.length = 0;
  }

  return { read, takeActions, takeClick, registerButton, clearButtons };
}
