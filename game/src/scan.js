// Scanning and harvesting: the scan pulse answers what a planet holds, and the mining
// beam takes it, a little at a time, while the ship holds a slow orbit.
import { HARVEST, PLANET_TYPES, SCANNER, SHIP } from './config.js';
import { clamp, distance } from './random.js';
import { addLog, scannerRange, setBanner } from './world.js';

/** Fire a scan pulse (Space), if the scanner has cooled down. */
export function startScan(state, sounds) {
  if (state.scan || state.scanCooldown > 0) return false;
  state.scan = { t: 0, maxRange: scannerRange(state), x: state.ship.x, y: state.ship.y };
  state.scanCooldown = SCANNER.cooldown;
  if (sounds) sounds.push('scan');
  return true;
}

/** Advance the scan pulse; planets and sites it washes over are revealed. */
export function stepScan(state, input, dt, sounds) {
  if (input.scan) startScan(state, sounds);
  if (!state.scan) return;
  const pulse = state.scan;
  pulse.t += dt;
  const radius = (pulse.t / SCANNER.pulseTime) * pulse.maxRange;
  let revealed = 0;
  for (const system of state.systems) {
    for (const planet of system.planets) {
      if (planet.scanned) continue;
      const d = distance(pulse.x, pulse.y, planet.x, planet.y);
      if (d < radius + planet.radius) {
        planet.scanned = true;
        state.resources.discoveries += 1;
        revealed += 1;
        addLog(state, `扫描：${planet.name}（${planet.typeLabel}）合金 ${planet.resources.alloy} · 晶矿 ${planet.resources.xenocrystal} · 燃料 ${planet.resources.fuel}`);
      }
    }
  }
  for (const site of state.sites) {
    if (site.revealed || site.kind === 'wormhole') continue;
    const d = distance(pulse.x, pulse.y, site.x, site.y);
    if (d < radius) {
      site.revealed = true;
      state.resources.discoveries += 1;
      if (site.kind === 'beacon') {
        addLog(state, `扫描发现古代信标！在 ${systemName(state, site.systemId)} 星系，藏着一件古代遗物。`);
        setBanner(state, '发现古代信标', '星图上已标出遗物位置');
      } else if (site.kind === 'derelict') {
        addLog(state, `扫描发现一艘失联货船，漂浮在 ${systemName(state, site.systemId)} 星系。靠近后可以登船打捞。`);
        setBanner(state, '发现失联货船', '靠近后按 E 登船打捞');
      }
      if (sounds) sounds.push('discovery');
    }
  }
  if (revealed > 0 && sounds) sounds.push('scanReveal');
  if (pulse.t >= SCANNER.pulseTime) state.scan = null;
}

/** The mining beam: hold E in a slow orbit to draw resources out of a planet. */
export function tryHarvest(state, input, dt, sounds) {
  state.harvesting = false;
  state.nearPlanet = null;
  if (!input.interact) return;
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > HARVEST.maxSpeed) return;
  let best = null;
  let bestDistance = Infinity;
  for (const system of state.systems) {
    for (const planet of system.planets) {
      const d = distance(ship.x, ship.y, planet.x, planet.y);
      if (d < planet.radius + 110 && d < bestDistance) {
        bestDistance = d;
        best = planet;
      }
    }
  }
  if (!best) return;
  state.nearPlanet = best;
  if (!best.scanned) {
    // An unscanned planet gives nothing: scan first, then mine.
    return;
  }
  const res = best.resources;
  let took = false;
  if (res.alloy > 0) {
    const amount = Math.min(res.alloy, HARVEST.alloy * dt);
    res.alloy -= amount;
    state.resources.alloy += amount;
    took = true;
  }
  if (res.xenocrystal > 0) {
    const amount = Math.min(res.xenocrystal, HARVEST.xenocrystal * dt);
    res.xenocrystal -= amount;
    state.resources.xenocrystal += amount;
    took = true;
  }
  if (res.fuel > 0) {
    const amount = Math.min(res.fuel, HARVEST.fuel * dt);
    res.fuel -= amount;
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + amount);
    took = true;
  }
  if (took) {
    state.harvesting = true;
    ship.fuel = Math.max(0, ship.fuel - SHIP.harvestFuelBurn * dt);
    if (sounds && Math.random() < dt * 4) sounds.push('harvest');
    if (res.alloy <= 0 && res.xenocrystal <= 0 && res.fuel <= 0 && !best.depleted) {
      best.depleted = true;
      addLog(state, `${best.name} 的资源已采尽。`);
    }
  }
}

function systemName(state, systemId) {
  const system = state.systems[systemId];
  return system ? system.name : '未知';
}

/** What the info panel shows for a planet: its type and what is left to mine. */
export function planetSummary(planet) {
  const def = PLANET_TYPES[planet.type];
  return {
    name: planet.name,
    label: def.label,
    alloy: Math.floor(planet.resources.alloy),
    xenocrystal: Math.floor(planet.resources.xenocrystal),
    fuel: Math.floor(planet.resources.fuel),
    scanned: planet.scanned,
    depleted: planet.depleted,
  };
}

export { clamp };
