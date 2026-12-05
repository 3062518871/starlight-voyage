// The things that change the next move: pirate ambushes, wormhole shortcuts, derelict
// ships worth boarding, and the ancient beacons that hide the relics.
import { PIRATE, PIRATE_LEASH, PIRATE_SYSTEMS, RELICS_TO_WIN, TURRET } from './config.js';
import { angleDifference, clamp, distance } from './random.js';
import { addLog, currentSystem, damageShip, setBanner, spawnParticles, stateRandom } from './world.js';

/** Everything that is not the ship, the scan or the beam, one step at a time. */
export function stepEvents(state, input, dt, sounds) {
  watchSystemEntry(state, sounds);
  stepPirates(state, dt, sounds);
  stepProjectiles(state, dt, sounds);
  stepWormholes(state, sounds);
  stepSites(state, sounds);
}

/** Entering a pirate system for the first time springs the ambush. */
function watchSystemEntry(state, sounds) {
  const system = currentSystem(state);
  const id = system ? system.id : state.currentSystemId;
  if (id !== state.currentSystemId) {
    state.currentSystemId = id;
    if (system) {
      system.visited = true;
      if (PIRATE_SYSTEMS.includes(id) && !system.piratesCleared && state.pirates.length === 0) {
        spawnPirates(state, system, sounds);
      }
    }
  }
}

function spawnPirates(state, system, sounds) {
  const count = system.id === 8 ? 2 : 1;
  for (let i = 0; i < count; i += 1) {
    const angle = stateRandom(state) * Math.PI * 2;
    state.pirates.push({
      x: state.ship.x + Math.cos(angle) * 750,
      y: state.ship.y + Math.sin(angle) * 750,
      vx: 0, vy: 0, angle: 0,
      hull: PIRATE.hull, fireCooldown: 1 + stateRandom(state),
      systemId: system.id,
    });
  }
  addLog(state, `警报：${system.name}星系有海盗埋伏！自动炮塔已启动，设法甩掉或击毁他们。`);
  setBanner(state, '海盗埋伏！', '自动炮塔已启动 · 击毁他们可获得战利品');
  if (sounds) sounds.push('alarm');
}

/** Pirate steering, firing, and the player's point-defence turret answering back. */
function stepPirates(state, dt, sounds) {
  const ship = state.ship;
  for (let i = state.pirates.length - 1; i >= 0; i -= 1) {
    const pirate = state.pirates[i];
    // A pirate that has chased the ship far from its home system gives up and
    // turns for home: running away is a real answer to an ambush.
    const homeSystem = state.systems[pirate.systemId];
    if (homeSystem && distance(pirate.x, pirate.y, homeSystem.cx, homeSystem.cy) > PIRATE_LEASH) {
      addLog(state, '甩掉了海盗——他们不敢追出自己的星系。');
      state.pirates.splice(i, 1);
      continue;
    }
    const d = distance(pirate.x, pirate.y, ship.x, ship.y);
    const targetAngle = Math.atan2(ship.y - pirate.y, ship.x - pirate.x);
    const diff = angleDifference(pirate.angle, targetAngle);
    pirate.angle += clamp(diff, -2.2 * dt, 2.2 * dt);
    // Close in, but hold a standoff ring and strafe around the player.
    const want = d > PIRATE.standOff + 60 ? 1 : d < PIRATE.standOff - 60 ? -0.4 : 0.25;
    pirate.vx += Math.cos(pirate.angle) * PIRATE.speed * want * dt * 2;
    pirate.vy += Math.sin(pirate.angle) * PIRATE.speed * want * dt * 2;
    const speed = Math.hypot(pirate.vx, pirate.vy);
    if (speed > PIRATE.speed) {
      pirate.vx = (pirate.vx / speed) * PIRATE.speed;
      pirate.vy = (pirate.vy / speed) * PIRATE.speed;
    }
    pirate.x += pirate.vx * dt;
    pirate.y += pirate.vy * dt;

    pirate.fireCooldown -= dt;
    if (d < PIRATE.fireRange && pirate.fireCooldown <= 0) {
      pirate.fireCooldown = PIRATE.fireCooldown * (0.9 + stateRandom(state) * 0.3);
      const spread = (stateRandom(state) - 0.5) * 0.14;
      state.projectiles.push({
        x: pirate.x + Math.cos(pirate.angle) * 20,
        y: pirate.y + Math.sin(pirate.angle) * 20,
        vx: Math.cos(pirate.angle + spread) * PIRATE.projectileSpeed + ship.vx * 0.2,
        vy: Math.sin(pirate.angle + spread) * PIRATE.projectileSpeed + ship.vy * 0.2,
        life: 3, from: 'pirate', damage: PIRATE.damage,
      });
      if (sounds) sounds.push('pirateFire');
    }

    // The turret answers on its own, so a mouse-only player can still fight.
    if (d < TURRET.range) {
      pirate.turretCooldown = (pirate.turretCooldown ?? 0) - dt;
      if (pirate.turretCooldown <= 0) {
        pirate.turretCooldown = TURRET.cooldown;
        const lead = d / TURRET.projectileSpeed;
        const aimX = ship.x + ship.vx * lead;
        const aimY = ship.y + ship.vy * lead;
        const aim = Math.atan2(aimY - ship.y, aimX - ship.x);
        state.projectiles.push({
          x: ship.x + Math.cos(aim) * 22,
          y: ship.y + Math.sin(aim) * 22,
          vx: Math.cos(aim) * TURRET.projectileSpeed,
          vy: Math.sin(aim) * TURRET.projectileSpeed,
          life: 2, from: 'player', damage: TURRET.damage, target: pirate,
        });
        if (sounds) sounds.push('laser');
      }
    }

    if (pirate.hull <= 0) {
      spawnParticles(state, pirate.x, pirate.y, 26, '#ff9f43', 260, 0.9);
      spawnParticles(state, pirate.x, pirate.y, 12, '#ff6b6b', 160, 0.6);
      state.resources.credits += PIRATE.salvageCredits;
      state.resources.alloy += PIRATE.salvageAlloy;
      addLog(state, `击毁海盗船！缴获 ${PIRATE.salvageCredits} 信用点和 ${PIRATE.salvageAlloy} 合金。`);
      setBanner(state, '海盗船已被击毁', `缴获 ${PIRATE.salvageCredits} 信用点 · ${PIRATE.salvageAlloy} 合金`);
      if (sounds) sounds.push('explosion');
      state.pirates.splice(i, 1);
      const system = state.systems[pirate.systemId];
      if (system && state.pirates.every((p) => p.systemId !== pirate.systemId)) {
        system.piratesCleared = true;
      }
    }
  }
}

/** Projectiles fly straight and hit whatever they reach first. */
function stepProjectiles(state, dt, sounds) {
  const ship = state.ship;
  for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
    const p = state.projectiles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    let hit = p.life <= 0;
    if (p.from === 'pirate' && !hit) {
      if (distance(p.x, p.y, ship.x, ship.y) < 18) {
        damageShip(state, p.damage, sounds);
        spawnParticles(state, p.x, p.y, 8, '#ff6b6b', 140, 0.4);
        hit = true;
      }
    }
    if (p.from === 'player' && !hit) {
      for (const pirate of state.pirates) {
        if (distance(p.x, p.y, pirate.x, pirate.y) < 20) {
          pirate.hull -= p.damage;
          spawnParticles(state, p.x, p.y, 6, '#5ec8ff', 120, 0.35);
          hit = true;
          break;
        }
      }
    }
    if (hit) state.projectiles.splice(i, 1);
  }
}

/** Flying into a wormhole drops the ship at its partner, far across the sector. */
function stepWormholes(state, sounds) {
  if (state.wormholeCooldown > 0) return;
  for (const site of state.sites) {
    if (site.kind !== 'wormhole') continue;
    if (distance(state.ship.x, state.ship.y, site.x, site.y) < 130) {
      const partner = state.sites.find((s) => s.kind === 'wormhole' && s.id !== site.id);
      if (!partner) return;
      state.ship.x = partner.x + 220;
      state.ship.y = partner.y + 120;
      state.ship.vx *= 0.3;
      state.ship.vy *= 0.3;
      state.wormholeCooldown = 5;
      state.ship.waypoint = null;
      spawnParticles(state, partner.x, partner.y, 30, '#c98df2', 300, 1);
      addLog(state, '穿越虫洞！瞬间跨越了半个星区。');
      setBanner(state, '穿越虫洞', '你已出现在星区的另一端');
      if (sounds) sounds.push('wormhole');
      return;
    }
  }
}

/** Proximity prompts for derelicts and beacons; collecting a relic. */
function stepSites(state, sounds) {
  const ship = state.ship;
  state.nearDerelict = null;
  state.nearBeacon = null;
  for (const site of state.sites) {
    if (site.kind === 'derelict' && !site.salvaged) {
      if (distance(ship.x, ship.y, site.x, site.y) < 220) state.nearDerelict = site;
    }
    if (site.kind === 'beacon' && !site.collected) {
      // A beacon is a faint blip until the scanner finds it, or the ship gets close.
      if (distance(ship.x, ship.y, site.x, site.y) < 1500) site.revealed = true;
      if (distance(ship.x, ship.y, site.x, site.y) < 170) state.nearBeacon = site;
    }
  }
}

/** Board a derelict: a gamble. Most times it pays; sometimes it bites. */
export function salvageDerelict(state, sounds) {
  const site = state.nearDerelict;
  if (!site) return;
  site.salvaged = true;
  state.choice = null;
  const roll = stateRandom(state);
  if (roll < 0.65) {
    const alloy = 25 + Math.floor(stateRandom(state) * 20);
    const credits = 30 + Math.floor(stateRandom(state) * 25);
    state.resources.alloy += alloy;
    state.resources.credits += credits;
    state.resources.discoveries += 1;
    addLog(state, `登船打捞成功：在失联货船上找到 ${alloy} 合金和 ${credits} 信用点。`);
    setBanner(state, '打捞成功', `+${alloy} 合金 · +${credits} 信用点`);
    if (sounds) sounds.push('discovery');
  } else {
    damageShip(state, 15, sounds);
    addLog(state, '打捞触发了货船的残存防御系统！船体受损 -15。');
    setBanner(state, '残存防御系统开火了', '船体 -15 · 下次小心');
    if (sounds) sounds.push('alarm');
  }
}

/** Claim the relic at a beacon the ship is hovering over. */
export function collectRelic(state, sounds) {
  const site = state.nearBeacon;
  if (!site) return false;
  site.collected = true;
  state.resources.relics += 1;
  state.resources.discoveries += 1;
  addLog(state, `在 ${state.systems[site.systemId].name} 星系的古代信标取回古代遗物（${state.resources.relics}/${RELICS_TO_WIN}）。`);
  if (state.resources.relics >= RELICS_TO_WIN) {
    setBanner(state, '三件遗物集齐了！', '返回灯塔站，交付遗物，完成远航');
  } else {
    setBanner(state, '古代遗物已回收', `遗物 ${state.resources.relics}/${RELICS_TO_WIN}`);
  }
  if (sounds) sounds.push('relic');
  return true;
}
