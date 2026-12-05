// The sector: nine star systems, their planets and their sites, plus the one simulation
// step that advances all of it. Everything here is deterministic from the seed: the same
// seed builds the same sector, so screenshots and scripted playthroughs repeat exactly.
import {
  BEACON_SYSTEMS, DERELICT_SYSTEMS, HOME_SYSTEM, PIRATE_SYSTEMS, PLANET_TYPES,
  RELICS_TO_WIN, SHIP, SYSTEM_NAMES, SYSTEM_RADIUS, SYSTEM_SPACING, TRADE,
  UPGRADES, WORMHOLE_SYSTEMS,
} from './config.js';
import { angleDifference, clamp, createRandom, distance, randomInt, randomPick, randomRange, romanNumeral } from './random.js';
import { stepShip } from './ship.js';
import { stepScan, tryHarvest } from './scan.js';
import { stepEvents } from './events.js';

/** The ship's home: Lighthouse Station 灯塔站, parked well clear of the gas giant's orbit. */
const STATION_OFFSET = { x: 900, y: -500 };

/** Add a line to the captain's log, newest last, capped so it never grows unbounded. */
export function addLog(state, text) {
  state.log.push({ time: state.time, text });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

/** Flash a big discovery banner across the middle of the screen. */
export function setBanner(state, text, sub = '') {
  state.banner = { text, sub, t: 0 };
}

/** Build one planet of `type` on its orbit around its system's star. */
function createPlanet(random, system, index, type, orbitRadius) {
  const def = PLANET_TYPES[type];
  const radius = type === 'gas' ? randomRange(random, 58, 74) : randomRange(random, 30, 52);
  const resources = {
    alloy: def.alloy + randomInt(random, 0, 20),
    xenocrystal: def.xenocrystal + randomInt(random, 0, 10),
    fuel: def.fuel,
  };
  return {
    id: `${system.id}-${index}`,
    name: `${system.name}-${romanNumeral(index)}`,
    systemId: system.id,
    type,
    typeLabel: def.label,
    color: def.color,
    radius,
    orbitRadius,
    orbitAngle: random() * Math.PI * 2,
    orbitSpeed: randomRange(random, 0.02, 0.06) * (random() < 0.5 ? 1 : -1),
    x: 0,
    y: 0,
    resources,
    scanned: false,
    depleted: false,
    hasRing: type === 'gas' || random() < 0.18,
    seed: Math.floor(random() * 4294967296),
  };
}

/** Which planet types a system may hold: home is gentle, deep systems are richer. */
function planetTypesFor(random, systemId) {
  const depth = systemId === HOME_SYSTEM ? 0 : 1 + Math.floor(distance(
    (systemId % 3) - 1, Math.floor(systemId / 3) - 1, 0, 0,
  ));
  const pool = ['terran', 'barren', 'ice', 'gas'];
  if (depth >= 1) pool.push('crystal', 'ruined');
  if (depth >= 2) pool.push('crystal');
  const count = randomInt(random, 2, 4);
  const types = [];
  for (let i = 0; i < count; i += 1) types.push(randomPick(random, pool));
  return types;
}

/** Build one star system: its star, its planets, and its sites. */
function createSystem(random, id) {
  const col = id % 3;
  const row = Math.floor(id / 3);
  const cx = (col - 1) * SYSTEM_SPACING;
  const cy = (row - 1) * SYSTEM_SPACING;
  const system = {
    id,
    name: SYSTEM_NAMES[id],
    cx,
    cy,
    starRadius: randomRange(random, 90, 130),
    starColor: randomPick(random, ['#ffd166', '#ffb347', '#ff9f43', '#ffe9a8', '#ff8f6b']),
    planets: [],
    visited: false,
    piratesCleared: false,
  };
  const types = planetTypesFor(random, id);
  // Home system always opens with a big ringed gas giant: the cover shot's planet.
  if (id === HOME_SYSTEM) types[0] = 'gas';
  let orbitRadius = 380;
  for (let i = 0; i < types.length; i += 1) {
    const planet = createPlanet(random, system, i, types[i], orbitRadius);
    if (id === HOME_SYSTEM && i === 0) {
      planet.radius = 72;
      planet.hasRing = true;
      planet.orbitRadius = 520;
      planet.orbitAngle = -0.6;
    }
    system.planets.push(planet);
    orbitRadius += randomRange(random, 260, 340);
  }
  return system;
}

/** Build the sector's sites: wormholes, derelicts and ancient beacons. */
function createSites(random, systems) {
  const sites = [];
  for (const systemId of WORMHOLE_SYSTEMS) {
    const system = systems[systemId];
    sites.push({
      kind: 'wormhole', id: `wormhole-${systemId}`, name: '虫洞',
      systemId, x: system.cx + randomRange(random, -900, 900), y: system.cy + randomRange(random, -900, 900),
      partner: WORMHOLE_SYSTEMS.find((id) => id !== systemId),
      revealed: true,
    });
  }
  for (const systemId of DERELICT_SYSTEMS) {
    const system = systems[systemId];
    sites.push({
      kind: 'derelict', id: `derelict-${systemId}`, name: '失联货船',
      systemId, x: system.cx + randomRange(random, -1100, 1100), y: system.cy + randomRange(random, -1100, 1100),
      salvaged: false, revealed: false,
    });
  }
  for (const systemId of BEACON_SYSTEMS) {
    const system = systems[systemId];
    sites.push({
      kind: 'beacon', id: `beacon-${systemId}`, name: '古代信标',
      systemId, x: system.cx + randomRange(random, -1200, 1200), y: system.cy + randomRange(random, -1200, 1200),
      collected: false, revealed: false,
    });
  }
  return sites;
}

/** A fresh game state for `seed`: the whole sector, the ship, and an empty log. */
export function createGame(seed) {
  const random = createRandom(seed);
  const systems = [];
  for (let id = 0; id < 9; id += 1) systems.push(createSystem(random, id));
  const home = systems[HOME_SYSTEM];
  const state = {
    seed,
    // A second seeded stream for run-time chance (pirate fire, salvage): the same seed
    // then gives the same game, not just the same sector.
    rng: createRandom((seed * 2654435761 + 97) | 0),
    time: 0,
    screen: 'title',
    attract: true,
    ship: {
      x: home.cx + STATION_OFFSET.x + 260,
      y: home.cy + STATION_OFFSET.y + 120,
      vx: 0, vy: 0, angle: -Math.PI / 2,
      hull: SHIP.maxHull, maxHull: SHIP.maxHull,
      fuel: SHIP.maxFuel, maxFuel: SHIP.maxFuel,
      scannerLevel: 0, engineLevel: 0,
      hasShield: false, shield: 0, maxShield: 40, shieldRegenAt: 0,
      thrusting: false, waypoint: null,
    },
    resources: { alloy: 0, xenocrystal: 0, relics: 0, credits: 60, discoveries: 0 },
    systems,
    sites: createSites(random, systems),
    station: { x: home.cx + STATION_OFFSET.x, y: home.cy + STATION_OFFSET.y, systemId: HOME_SYSTEM },
    pirates: [],
    projectiles: [],
    particles: [],
    scan: null,
    scanCooldown: 0,
    log: [],
    banner: null,
    selectedPlanet: null,
    nearStation: false,
    nearDerelict: null,
    nearBeacon: null,
    nearPlanet: null,
    harvesting: false,
    docked: false,
    choice: null,
    currentSystemId: HOME_SYSTEM,
    wormholeCooldown: 0,
    collisionCooldown: 0,
    strandedTimer: 0,
    gameOverReason: '',
    victoryStats: null,
    camera: { x: home.cx, y: home.cy },
    shotTitle: false,
    upgradesBought: [],
    lastDamageAt: -99,
  };
  for (const system of systems) {
    for (const planet of system.planets) placePlanet(planet, system);
  }
  addLog(state, '晨星号离开灯塔站，开始首次深空勘测。');
  addLog(state, '任务：收集 3 件古代遗物，带回灯塔站。');
  addLog(state, '提示：靠近行星按 空格 扫描，按住 E 采集。');
  return state;
}

/** Put a planet on its orbit around its star. */
export function placePlanet(planet, system) {
  planet.x = system.cx + Math.cos(planet.orbitAngle) * planet.orbitRadius;
  planet.y = system.cy + Math.sin(planet.orbitAngle) * planet.orbitRadius;
}

/** The system whose star is nearest the ship, when within its radius. */
export function currentSystem(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const system of state.systems) {
    const d = distance(state.ship.x, state.ship.y, system.cx, system.cy);
    if (d < bestDistance) {
      bestDistance = d;
      best = system;
    }
  }
  return bestDistance < SYSTEM_RADIUS ? best : null;
}

/** Advance the whole simulation one fixed step. Returns sound names to play. */
export function stepGame(state, input, dt) {
  const sounds = [];
  state.time += dt;
  if (state.banner) {
    state.banner.t += dt;
    if (state.banner.t > 3.2) state.banner = null;
  }
  if (state.scanCooldown > 0) state.scanCooldown -= dt;
  if (state.wormholeCooldown > 0) state.wormholeCooldown -= dt;
  if (state.collisionCooldown > 0) state.collisionCooldown -= dt;

  // Planets keep orbiting even on the title screen: the attract mode is alive.
  for (const system of state.systems) {
    for (const planet of system.planets) {
      planet.orbitAngle += planet.orbitSpeed * dt;
      placePlanet(planet, system);
    }
  }
  if (state.attract) {
    // Title screen: the camera drifts slowly around the home system.
    state.camera.x = state.systems[HOME_SYSTEM].cx + Math.cos(state.time * 0.05) * 500;
    state.camera.y = state.systems[HOME_SYSTEM].cy + Math.sin(state.time * 0.05) * 320;
    return sounds;
  }

  stepShip(state, input, dt, sounds);
  stepScan(state, input, dt, sounds);
  tryHarvest(state, input, dt, sounds);
  stepEvents(state, input, dt, sounds);

  // Camera follows the ship.
  const cam = state.camera;
  cam.x += (state.ship.x - cam.x) * Math.min(1, dt * 4);
  cam.y += (state.ship.y - cam.y) * Math.min(1, dt * 4);

  // Particles fade.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  // The nearest scanned planet becomes the info panel's subject.
  state.selectedPlanet = nearestScannedPlanet(state);

  // Docking prompt: slow and close to the station.
  const shipSpeed = Math.hypot(state.ship.vx, state.ship.vy);
  state.nearStation = distance(state.ship.x, state.ship.y, state.station.x, state.station.y) < 280 && shipSpeed < 110;

  // Stranded out of fuel, far from help: rescue, or the run ends.
  if (state.ship.fuel <= 0 && !state.docked) {
    state.strandedTimer += dt;
    if (state.strandedTimer > 15) {
      if (state.resources.credits >= TRADE.rescuePrice) {
        state.resources.credits -= TRADE.rescuePrice;
        state.ship.x = state.station.x + 160;
        state.ship.y = state.station.y + 80;
        state.ship.vx = 0;
        state.ship.vy = 0;
        state.ship.fuel = TRADE.rescueFuel;
        state.strandedTimer = 0;
        addLog(state, `燃料耗尽，救援拖船把晨星号拖回灯塔站（-${TRADE.rescuePrice} 信用点）。`);
        setBanner(state, '救援拖船已将你带回灯塔站', `花费 ${TRADE.rescuePrice} 信用点`);
        sounds.push('rescue');
      } else {
        state.gameOverReason = 'fuel';
        state.screen = 'gameover';
        sounds.push('gameover');
      }
    }
  } else {
    state.strandedTimer = 0;
  }

  if (state.ship.hull <= 0) {
    state.ship.hull = 0;
    state.gameOverReason = 'hull';
    state.screen = 'gameover';
    sounds.push('gameover');
  }
  return sounds;
}

/** The nearest scanned planet within info-panel range, or null. */
function nearestScannedPlanet(state) {
  let best = null;
  let bestDistance = 900;
  for (const system of state.systems) {
    for (const planet of system.planets) {
      if (!planet.scanned) continue;
      const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = planet;
      }
    }
  }
  return best;
}

/** Burst of exhaust / explosion particles at a point. */
export function spawnParticles(state, x, y, count, color, speed, life) {
  const random = state.rng;
  for (let i = 0; i < count; i += 1) {
    const angle = random() * Math.PI * 2;
    const v = speed * (0.3 + random() * 0.7);
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
      life: life * (0.5 + random() * 0.5), maxLife: life,
      color, size: 1 + random() * 2.5,
    });
  }
}

/** The run-time random stream: seeded, so a seeded game plays the same every time. */
export function stateRandom(state) {
  return state.rng();
}

/** Sell every unit of alloy at the station. Returns the credits earned. */
export function sellAlloy(state) {
  const value = Math.floor(state.resources.alloy) * TRADE.alloyPrice;
  state.resources.credits += value;
  state.resources.alloy = 0;
  return value;
}

/** Sell every unit of xenocrystal at the station. Returns the credits earned. */
export function sellXenocrystal(state) {
  const value = Math.floor(state.resources.xenocrystal) * TRADE.xenocrystalPrice;
  state.resources.credits += value;
  state.resources.xenocrystal = 0;
  return value;
}

/** Fill the tank at the station. Returns the credits spent, or 0 when it cannot. */
export function buyFuel(state) {
  const need = state.ship.maxFuel - state.ship.fuel;
  if (need <= 1) return 0;
  const packs = Math.ceil(need / TRADE.fuelPack);
  const cost = packs * TRADE.fuelPackPrice;
  if (!Number.isFinite(cost) || state.resources.credits < cost) return 0;
  state.resources.credits -= cost;
  state.ship.fuel = state.ship.maxFuel;
  return cost;
}

/** Buy one station upgrade by id. Returns true when the purchase went through. */
export function buyUpgrade(state, id) {
  const upgrade = UPGRADES.find((u) => u.id === id);
  if (!upgrade || state.upgradesBought.includes(id)) return false;
  if (state.resources.credits < upgrade.price) return false;
  state.resources.credits -= upgrade.price;
  state.upgradesBought.push(upgrade.id);
  upgrade.apply(state.ship);
  return true;
}

/** Docked with all three relics: the voyage is won. Returns true on victory. */
export function checkVictory(state) {
  if (state.resources.relics < RELICS_TO_WIN || !state.docked) return false;
  state.screen = 'victory';
  state.victoryStats = {
    time: state.time,
    credits: state.resources.credits,
    discoveries: state.resources.discoveries,
    upgrades: [...state.upgradesBought],
  };
  return true;
}

/** Damage the ship, letting the shield absorb what it can. Returns the hull damage taken. */
export function damageShip(state, amount, sounds) {
  const ship = state.ship;
  let rest = amount;
  if (ship.hasShield && ship.shield > 0) {
    const absorbed = Math.min(ship.shield, rest);
    ship.shield -= absorbed;
    rest -= absorbed;
    ship.shieldRegenAt = state.time + 5;
  }
  if (rest > 0) {
    ship.hull = Math.max(0, ship.hull - rest);
    state.lastDamageAt = state.time;
  }
  if (sounds) sounds.push('hit');
  return rest;
}

/** How far the ship can see with its current scanner. */
export function scannerRange(state) {
  return [1250, 2200, 3200][clamp(state.ship.scannerLevel, 0, 2)];
}

/** Clamp a value, re-exported for the autopilot. */
export { angleDifference, clamp };
export { RELICS_TO_WIN };
