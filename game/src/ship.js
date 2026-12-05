// The survey ship "晨星号": inertia flight, thrust and drift, fuel burn, and the bumps
// and burns of flying too close to a planet or a star.
import { SHIP } from './config.js';
import { angleDifference, clamp, distance } from './random.js';

/** Engine multiplier from the upgrades: +25% thrust and top speed per engine level. */
function engineMultiplier(ship) {
  return 1 + 0.25 * ship.engineLevel;
}

/** Fly the ship one fixed step. `input` carries the keys and the mouse waypoint. */
export function stepShip(state, input, dt, sounds) {
  const ship = state.ship;
  const mult = engineMultiplier(ship);
  let thrusting = false;
  let braking = false;

  // A mouse waypoint steers the ship on its own: turn toward it, thrust when lined up,
  // brake when close. Any manual key cancels the waypoint.
  if (ship.waypoint && !input.thrust && !input.left && !input.right && !input.brake) {
    const dx = ship.waypoint.x - ship.x;
    const dy = ship.waypoint.y - ship.y;
    const dist = Math.hypot(dx, dy);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (dist < 60) {
      ship.waypoint = null;
    } else {
      const targetAngle = Math.atan2(dy, dx);
      const diff = angleDifference(ship.angle, targetAngle);
      const turn = clamp(diff, -SHIP.turnRate * dt, SHIP.turnRate * dt);
      ship.angle += turn;
      if (Math.abs(diff) < 0.6 && dist > 140) thrusting = true;
      if (dist < 260 && speed > 90) braking = true;
    }
  } else if (input.thrust || input.left || input.right || input.brake) {
    ship.waypoint = null;
  }

  if (input.left) ship.angle -= SHIP.turnRate * dt;
  if (input.right) ship.angle += SHIP.turnRate * dt;
  if (input.thrust) thrusting = true;
  if (input.brake) braking = true;

  // Braking: retro-thrust against the velocity, for a soft landing at a planet.
  // It burns fuel at half rate, and never also fires the main engine.
  if (braking && ship.fuel > 0) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) {
      const brakeAccel = SHIP.thrust * 0.8 * mult * dt;
      const nx = ship.vx / speed;
      const ny = ship.vy / speed;
      const cut = Math.min(speed, brakeAccel);
      ship.vx -= nx * cut;
      ship.vy -= ny * cut;
    }
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * 0.5 * dt);
  }

  if (thrusting && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrust * mult * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrust * mult * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    if (sounds && Math.random() < dt * 8) sounds.push('thrust');
  }
  ship.thrusting = thrusting || braking;

  // Mild drag, then the speed cap.
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  const maxSpeed = SHIP.maxSpeed * mult;
  if (speed > maxSpeed) {
    ship.vx = (ship.vx / speed) * maxSpeed;
    ship.vy = (ship.vy / speed) * maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Shield recharges after 5 seconds out of combat.
  if (ship.hasShield && state.time > ship.shieldRegenAt && ship.shield < ship.maxShield) {
    ship.shield = Math.min(ship.maxShield, ship.shield + 4 * dt);
  }

  collideWithBodies(state, dt, sounds);
}

/** Bounce off planets and burn near stars; both cost hull, so flying is a decision. */
function collideWithBodies(state, dt, sounds) {
  const ship = state.ship;
  for (const system of state.systems) {
    const starDistance = distance(ship.x, ship.y, system.cx, system.cy);
    if (starDistance < system.starRadius + 26) {
      ship.hull = Math.max(0, ship.hull - 6 * dt);
      state.lastDamageAt = state.time;
      if (sounds) sounds.push('heat');
      const push = (system.starRadius + 26 - starDistance) || 1;
      const nx = (ship.x - system.cx) / (starDistance || 1);
      const ny = (ship.y - system.cy) / (starDistance || 1);
      ship.x += nx * push;
      ship.y += ny * push;
      ship.vx += nx * 60 * dt;
      ship.vy += ny * 60 * dt;
    }
    for (const planet of system.planets) {
      const d = distance(ship.x, ship.y, planet.x, planet.y);
      const minDistance = planet.radius + SHIP.radius;
      if (d < minDistance) {
        const nx = (ship.x - planet.x) / (d || 1);
        const ny = (ship.y - planet.y) / (d || 1);
        ship.x = planet.x + nx * minDistance;
        ship.y = planet.y + ny * minDistance;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= 1.5 * into * nx;
          ship.vy -= 1.5 * into * ny;
        }
        // Only a hard impact hurts: a planet drifting into a parked ship at orbital
        // speed is a nudge, not a crash. Mining in orbit must be safe.
        if (state.collisionCooldown <= 0 && into < -120) {
          ship.hull = Math.max(0, ship.hull - 4);
          state.collisionCooldown = 1;
          state.lastDamageAt = state.time;
          if (sounds) sounds.push('thud');
        }
      }
    }
  }
}
