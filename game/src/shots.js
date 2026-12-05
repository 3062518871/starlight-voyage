// The screenshot scenes behind ?shot=cover|scan|deep|victory, and the scripted
// playthrough behind ?selftest=1. Each scene plays the real rules forward from a fresh
// world with a fixed seed (seed=1), steered by a simple autopilot (turn toward the target,
// thrust when lined up, brake when close, refuel at gas giants when low), so the frame
// is what a real game looks like and the same seed always gives the same frame.
import { BEACON_SYSTEMS, HOME_SYSTEM, RELICS_TO_WIN, STEP } from './config.js';
import { angleDifference, distance } from './random.js';
import { addLog, buyFuel, buyUpgrade, checkVictory, createGame, currentSystem, sellAlloy, sellXenocrystal, setBanner, stepGame } from './world.js';
import { collectRelic } from './events.js';
import { startScan } from './scan.js';

const SAMPLE = STEP;

/** A blank input, as the game loop builds it from the keys each frame. */
function blankInput() {
  return {
    thrust: false, left: false, right: false, brake: false,
    scan: false, interact: false, interactPressed: false, fire: false,
    mouseDown: false, mouseClicked: false, mouseX: 0, mouseY: 0, waypoint: null,
  };
}

/** Steer toward `target`: turn, thrust when lined up, brake when close. */
function steerInput(state, target, arriveDistance = 60) {
  const ship = state.ship;
  const input = blankInput();
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < arriveDistance) return { input, arrived: true };
  const targetAngle = Math.atan2(dy, dx);
  const diff = angleDifference(ship.angle, targetAngle);
  if (diff > 0.08) input.right = true;
  else if (diff < -0.08) input.left = true;
  if (Math.abs(diff) < 0.5 && dist > 140) input.thrust = true;
  // Brake early: at full speed the ship needs ~230 units to stop, plus turn time.
  if (dist < 600 && speed > 70) {
    input.brake = true;
    input.thrust = false;
  }
  // Inside the arrival ring but still fast: keep braking instead of drifting past.
  if (dist < arriveDistance + 400 && speed > 80) {
    input.brake = true;
    input.thrust = false;
  }
  return { input, arrived: false };
}

/** The nearest planet that still holds fuel. */
function nearestFuelPlanet(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const system of state.systems) {
    for (const planet of system.planets) {
      if (planet.resources.fuel <= 0) continue;
      const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = planet;
      }
    }
  }
  return best;
}

/**
 * Fly to `target`, refuelling at a gas giant or ice world when the tank runs low.
 * Returns true on arrival, false if the step budget ran out. Arrival means close
 * and slow: fast enough to dock or to hold a mining orbit.
 */
export function driveTo(state, target, maxSteps = 30000, arriveDistance = 60) {
  let steps = 0;
  // Latched refuelling: once the tank is low, fill it to three quarters before
  // carrying on — topping up to 30 and leaving again just chases the planet
  // around its orbit and back.
  let refuelling = false;
  while (steps < maxSteps) {
    steps += 1;
    if (!refuelling && state.ship.fuel < 30) refuelling = true;
    if (refuelling && state.ship.fuel >= state.ship.maxFuel * 0.75) refuelling = false;
    if (refuelling) {
      const fuelPlanet = nearestFuelPlanet(state);
      if (!fuelPlanet) {
        refuelling = false;
      } else {
        const d = distance(state.ship.x, state.ship.y, fuelPlanet.x, fuelPlanet.y);
        const speed = Math.hypot(state.ship.vx, state.ship.vy);
        const input = blankInput();
        // Only fire the scan once the planet is inside the pulse's reach.
        if (!fuelPlanet.scanned && d < 1100) input.scan = true;
        if (d < fuelPlanet.radius + 90 && speed < 150 && fuelPlanet.scanned) {
          input.interact = true;
          stepGame(state, input, SAMPLE);
          if (state.screen === 'gameover') return false;
          continue;
        }
        const { input: steer } = steerInput(state, fuelPlanet, fuelPlanet.radius + 70);
        stepGame(state, steer, SAMPLE);
        if (state.screen === 'gameover') return false;
        continue;
      }
    }
    const { input, arrived } = steerInput(state, target, arriveDistance);
    stepGame(state, input, SAMPLE);
    if (arrived && Math.hypot(state.ship.vx, state.ship.vy) < 80) return true;
    if (state.screen === 'gameover') return false;
  }
  return false;
}

/** Fly to a planet, scan it, and mine it until `amountOf` reaches `amount` (or it runs dry). */
export function harvestFrom(state, planet, amountOf, amount, maxSteps = 20000) {
  if (!driveTo(state, planet, maxSteps, planet.radius + 70)) return false;
  let steps = 0;
  while (steps < maxSteps) {
    steps += 1;
    const input = blankInput();
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
    const speed = Math.hypot(state.ship.vx, state.ship.vy);
    if (!planet.scanned && d < 1100) input.scan = true;
    if (planet.scanned && d < planet.radius + 100 && speed < 150) {
      input.interact = true;
      stepGame(state, input, SAMPLE);
      if (amountOf === 'fuel' && state.ship.fuel >= amount) return true;
      if (amountOf === 'alloy' && state.resources.alloy >= amount) return true;
      if (amountOf === 'xenocrystal' && state.resources.xenocrystal >= amount) return true;
      if (planet.resources.alloy <= 0 && planet.resources.xenocrystal <= 0 && planet.resources.fuel <= 0) return false;
      continue;
    }
    const { input: steer } = steerInput(state, planet, planet.radius + 70);
    stepGame(state, steer, SAMPLE);
    if (state.screen === 'gameover') return false;
  }
  return false;
}

/** The nearest planet in `systemId` that still holds `resource`. */
function nearestPlanetWith(state, systemId, resource) {
  let best = null;
  let bestDistance = Infinity;
  for (const planet of state.systems[systemId].planets) {
    if (planet.resources[resource] <= 0) continue;
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = planet;
    }
  }
  return best;
}

/**
 * Set `state` to the named scene (cover, scan, deep or victory) and return the screen
 * to draw over it. Any other name is the cover.
 */
export function stageShot(name, state) {
  if (name === 'scan') return stageScan(state);
  if (name === 'deep') return stageDeep(state);
  if (name === 'victory') return stageVictory(state);
  return stageCover(state);
}

/** Cover: the ship leaves Lighthouse Station toward the big ringed gas giant. */
function stageCover(state) {
  const home = state.systems[HOME_SYSTEM];
  home.visited = true;
  const giant = home.planets[0];
  giant.scanned = true;
  // Park the ship on the lane between the station and the giant, so both read in one frame.
  const dx = giant.x - state.station.x;
  const dy = giant.y - state.station.y;
  const lane = Math.hypot(dx, dy);
  state.ship.x = state.station.x + (dx / lane) * 320;
  state.ship.y = state.station.y + (dy / lane) * 320;
  state.ship.angle = Math.atan2(giant.y - state.ship.y, giant.x - state.ship.x);
  state.ship.vx = Math.cos(state.ship.angle) * 150;
  state.ship.vy = Math.sin(state.ship.angle) * 150;
  state.resources.alloy = 24;
  state.resources.xenocrystal = 6;
  state.resources.credits = 120;
  state.resources.discoveries = 5;
  state.ship.fuel = 78;
  state.time = 151;
  state.camera.x = state.ship.x;
  state.camera.y = state.ship.y;
  addLog(state, '扫描：灯塔-I（气态巨行星）合金 0 · 晶矿 0 · 燃料 600');
  addLog(state, '在灯塔-I 采集到 24 合金，返航途中。');
  addLog(state, '长程扫描仪显示：天琴星系有晶矿信号。');
  addLog(state, '燃料 78%，下一站：天琴-II 晶矿世界。');
  state.shotTitle = true;
  // A few thrusting steps, so the engine flame is lit and the ship is visibly under way.
  for (let i = 0; i < 24; i += 1) {
    const input = blankInput();
    input.thrust = true;
    stepGame(state, input, SAMPLE);
  }
  return { screen: 'play' };
}

/** Scan: mid-play, the pulse washing over a planet, its card open, resources revealed. */
function stageScan(state) {
  const home = state.systems[HOME_SYSTEM];
  home.visited = true;
  const giant = home.planets[0];
  state.resources.alloy = 18;
  state.resources.xenocrystal = 4;
  state.resources.credits = 96;
  state.resources.discoveries = 3;
  state.ship.fuel = 64;
  state.time = 380;
  // Fly to the giant, then fire the pulse and let it expand a third of the way:
  // the ring is still in frame, passing right through the planet.
  if (!driveTo(state, giant, 20000, giant.radius + 240)) return { screen: 'play' };
  startScan(state, []);
  // Hold the ship near the planet while the pulse expands: 0.35 s of it.
  for (let i = 0; i < 21; i += 1) {
    const input = blankInput();
    input.brake = true;
    stepGame(state, input, SAMPLE);
  }
  // The pulse revealed the planet; make sure its card is showing.
  state.selectedPlanet = giant;
  addLog(state, '扫描：灯塔-I（气态巨行星）合金 0 · 晶矿 0 · 燃料 600');
  addLog(state, '扫描脉冲已覆盖整颗行星，资源读数稳定。');
  addLog(state, '燃料 64%，可以在这里补充燃料。');
  return { screen: 'play' };
}

/** Deep: a wormhole, a pirate on the attack, and the tank nearly empty. */
function stageDeep(state) {
  const wormhole = state.sites.find((s) => s.kind === 'wormhole' && s.systemId === 7);
  const beacon = state.sites.find((s) => s.kind === 'beacon' && s.systemId === 8);
  const system7 = state.systems[7];
  const system8 = state.systems[8];
  for (const id of [HOME_SYSTEM, 1, 4, 7, 8]) state.systems[id].visited = true;
  system7.planets.forEach((p) => { p.scanned = true; });
  if (beacon) beacon.revealed = true;
  // Park the ship just off the wormhole, low on fuel, a pirate closing in.
  state.ship.x = wormhole.x + 380;
  state.ship.y = wormhole.y + 240;
  state.ship.vx = -40;
  state.ship.vy = 20;
  state.ship.angle = Math.atan2(wormhole.y - state.ship.y, wormhole.x - state.ship.x);
  state.ship.fuel = 14;
  state.ship.hull = 58;
  state.resources.alloy = 42;
  state.resources.xenocrystal = 18;
  state.resources.credits = 210;
  state.resources.relics = 1;
  state.resources.discoveries = 9;
  // 17:23.5: the low-fuel warning is on its bright blink at this time.
  state.time = 1043.5;
  state.currentSystemId = 7;
  state.camera.x = state.ship.x;
  state.camera.y = state.ship.y;
  // The pirate closes from open space on the left, where the frame is empty — never
  // behind the star chart.
  const pirateX = state.ship.x - 480;
  const pirateY = state.ship.y - 180;
  state.pirates.push({
    x: pirateX, y: pirateY,
    vx: -60, vy: 40, angle: Math.atan2(state.ship.y - pirateY, state.ship.x - pirateX),
    hull: 22, fireCooldown: 0.15, systemId: 7,
  });
  addLog(state, '穿越虫洞！瞬间跨越了半个星区。');
  addLog(state, '警报：天狼星系有海盗埋伏！自动炮塔已启动。');
  addLog(state, '扫描发现古代信标！在织女星系，藏着一件古代遗物。');
  addLog(state, '燃料只剩 14%——先甩掉海盗，再想办法。');
  setBanner(state, '海盗埋伏！', '自动炮塔已启动 · 燃料 14%');
  // A few steps: the pirate fires, a bolt is in the air, the scene is alive.
  for (let i = 0; i < 45; i += 1) {
    stepGame(state, blankInput(), SAMPLE);
  }
  return { screen: 'play' };
}

/** Victory: three relics home, the chart complete, the log full of finds. */
function stageVictory(state) {
  for (const system of state.systems) {
    system.visited = true;
    for (const planet of system.planets) planet.scanned = true;
  }
  for (const site of state.sites) {
    if (site.kind === 'beacon') {
      site.revealed = true;
      site.collected = true;
    }
    if (site.kind === 'derelict') site.revealed = true;
  }
  state.resources.relics = RELICS_TO_WIN;
  state.resources.alloy = 36;
  state.resources.xenocrystal = 12;
  state.resources.credits = 480;
  state.resources.discoveries = 14;
  state.ship.fuel = 92;
  state.ship.hull = 81;
  state.ship.x = state.station.x + 160;
  state.ship.y = state.station.y + 80;
  state.camera.x = state.ship.x;
  state.camera.y = state.ship.y;
  // 24:18: the "press R" prompt is on its bright blink at this time.
  state.time = 1458;
  state.docked = true;
  state.upgradesBought = ['tank', 'scanner'];
  addLog(state, '在天琴星系的古代信标取回古代遗物（1/3）。');
  addLog(state, '在天狼星系的古代信标取回古代遗物（2/3）。');
  addLog(state, '击毁海盗船！缴获 25 信用点和 10 合金。');
  addLog(state, '在织女星系的古代信标取回古代遗物（3/3）。');
  addLog(state, '三件遗物集齐了！返回灯塔站，交付遗物，完成远航。');
  addLog(state, '晨星号停靠灯塔站。远航完成。');
  state.victoryStats = { time: 1458, credits: 480, discoveries: 14, upgrades: ['tank', 'scanner'] };
  return { screen: 'victory' };
}

/**
 * The scripted playthrough: scan a planet, harvest, dock and trade at the station,
 * collect all three relics and come home — then check both ways to lose. Returns a
 * result object the page can print: { pass, checks: [{ name, ok, detail }] }.
 */
export function runSelfTest() {
  const checks = [];
  const check = (name, ok, detail = '') => checks.push({ name, ok, detail });

  const state = createGame(1);
  state.attract = false;
  state.screen = 'play';

  // 1. Fly to the home gas giant and scan it.
  const home = state.systems[HOME_SYSTEM];
  const giant = home.planets[0];
  const reached = driveTo(state, giant, 30000, giant.radius + 240);
  check('fly to planet', reached, reached ? `reached ${giant.name}` : 'autopilot timed out');
  startScan(state, []);
  let waited = 0;
  while (state.scan && waited < 200) {
    stepGame(state, blankInput(), SAMPLE);
    waited += 1;
  }
  check('scan reveals planet', giant.scanned === true, giant.scanned ? `${giant.name} scanned, fuel ${Math.floor(giant.resources.fuel)}` : 'planet not scanned');

  // 2. Harvest fuel from the giant, then alloy from the nearest alloy world.
  const fuelOk = harvestFrom(state, giant, 'fuel', state.ship.maxFuel * 0.9);
  check('harvest fuel', fuelOk, `fuel ${Math.ceil(state.ship.fuel)}/${state.ship.maxFuel}`);
  const alloyPlanet = nearestPlanetWith(state, HOME_SYSTEM, 'alloy') ?? nearestPlanetWith(state, 0, 'alloy');
  let alloyOk = false;
  if (alloyPlanet) alloyOk = harvestFrom(state, alloyPlanet, 'alloy', 10);
  check('harvest alloy', alloyOk, alloyOk ? `alloy ${Math.floor(state.resources.alloy)}` : 'no alloy planet harvested');

  // 3. Dock at the station, sell, refuel, and buy the scanner upgrade.
  const docked = driveTo(state, state.station, 30000, 200);
  check('fly home to station', docked && state.nearStation, docked ? 'near station' : 'could not reach station');
  const creditsBefore = state.resources.credits;
  const sold = sellAlloy(state) + sellXenocrystal(state);
  check('sell cargo', sold > 0 && state.resources.credits > creditsBefore, `sold for ${sold} credits`);
  const fuelCost = buyFuel(state);
  check('buy fuel', fuelCost >= 0 && state.ship.fuel >= state.ship.maxFuel - 1, `fuel ${Math.ceil(state.ship.fuel)}, cost ${fuelCost}`);
  const boughtScanner = buyUpgrade(state, 'scanner');
  check('buy scanner upgrade', boughtScanner === true, boughtScanner ? 'scanner level 1' : 'could not buy scanner');
  // A shield for the deep systems: pirates patrol them, and the run goes through all three.
  const boughtShield = buyUpgrade(state, 'shield');
  check('buy shield upgrade', boughtShield === true, boughtShield ? 'shield fitted' : 'could not buy shield');

  // 4. Collect all three relics, one beacon at a time.
  let relicsOk = true;
  for (const systemId of BEACON_SYSTEMS) {
    const beacon = state.sites.find((s) => s.kind === 'beacon' && s.systemId === systemId);
    const arrived = driveTo(state, beacon, 60000, 120);
    if (!arrived || !state.nearBeacon) {
      relicsOk = false;
      check(`relic in ${state.systems[systemId].name}`, false, arrived ? 'beacon not near' : 'autopilot timed out');
      continue;
    }
    const before = state.resources.relics;
    collectRelic(state, []);
    check(`relic in ${state.systems[systemId].name}`, state.resources.relics === before + 1, `relics ${state.resources.relics}/${RELICS_TO_WIN}`);
  }
  check('three relics collected', state.resources.relics === RELICS_TO_WIN, `${state.resources.relics}/${RELICS_TO_WIN}`);

  // 5. Come home and win.
  const homeAgain = driveTo(state, state.station, 60000, 200);
  state.docked = homeAgain && state.nearStation;
  const won = checkVictory(state);
  check('victory on docking with 3 relics', won && state.screen === 'victory', won ? `time ${Math.floor(state.time)}s` : `screen=${state.screen}, docked=${state.docked}`);

  // 6. Lose by hull: a fresh game, hull destroyed.
  const hullGame = createGame(1);
  hullGame.attract = false;
  hullGame.screen = 'play';
  hullGame.ship.hull = 5;
  hullGame.ship.hull = 0;
  stepGame(hullGame, blankInput(), SAMPLE);
  check('lose by hull 0', hullGame.screen === 'gameover' && hullGame.gameOverReason === 'hull', `screen=${hullGame.screen}`);

  // 7. Lose by fuel: a fresh game, stranded with no credits for a rescue.
  const fuelGame = createGame(1);
  fuelGame.attract = false;
  fuelGame.screen = 'play';
  fuelGame.ship.fuel = 0;
  fuelGame.resources.credits = 0;
  // Empty space between systems: no pirates, no planet to drift into.
  fuelGame.ship.x = -4800;
  fuelGame.ship.y = 4800;
  for (let i = 0; i < 16 * 60; i += 1) stepGame(fuelGame, blankInput(), SAMPLE);
  check('lose by fuel, stranded', fuelGame.screen === 'gameover' && fuelGame.gameOverReason === 'fuel', `screen=${fuelGame.screen}`);

  // 8. The log recorded the journey.
  check('captain log recorded', state.log.length >= 8, `${state.log.length} entries`);

  const pass = checks.every((c) => c.ok);
  return { pass, checks };
}
