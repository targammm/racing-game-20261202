// Ember Ridge GP — keyboard input.
// WASD or arrows to drive, Space to handbrake-drift, R to restart,
// M to mute. Keys are tracked as a set so diagonal input just works.

const KEYS = new Set();

export function initInput(onRestart, onMute) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === 'r' && !e.repeat) onRestart();
    if (key === 'm' && !e.repeat) onMute();
    KEYS.add(key);
  });
  window.addEventListener('keyup', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    KEYS.delete(key);
  });
  window.addEventListener('blur', () => KEYS.clear());
}

function held(...names) {
  return names.some((n) => KEYS.has(n));
}

// Read the current driving intent: throttle 0..1, brake, steer -1..1.
export function readDrive() {
  const throttle = held('w', 'ArrowUp') ? 1 : 0;
  const brake = held('s', 'ArrowDown');
  let steer = 0;
  if (held('a', 'ArrowLeft')) steer -= 1;
  if (held('d', 'ArrowRight')) steer += 1;
  return {
    throttle,
    brake,
    steer,
    handbrake: held(' '),
  };
}

export function anyDriveKey() {
  return held('w', 'ArrowUp', 's', 'ArrowDown', 'a', 'ArrowLeft', 'd', 'ArrowRight', ' ');
}

// Enter starts the race from the menu.
export function startPressed() {
  return KEYS.has('Enter');
}
