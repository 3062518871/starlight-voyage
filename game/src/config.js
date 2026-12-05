// Every tuning number and colour in one place. The playfield is a fixed 1280x800 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// Starlight Voyage 《星光远航》: a 2D space exploration game. Pilot the survey ship
// "晨星号" across a procedurally generated sector of 9 star systems, scan and harvest
// planets, trade at Lighthouse Station, and bring home 3 Ancient Relics.

export const VIEW = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The sector is a 3x3 grid of star systems, this far apart in world units. */
export const SYSTEM_SPACING = 3200;

/** How far from a system's star a ship counts as being "in" that system. */
export const SYSTEM_RADIUS = 2100;

export const SHIP = {
  radius: 14,
  /** Thrust acceleration, world units per second squared. */
  thrust: 260,
  /** Top speed, world units per second. */
  maxSpeed: 310,
  turnRate: 3.4,
  /** Mild drag so the ship settles instead of drifting forever. */
  drag: 0.12,
  maxHull: 100,
  maxFuel: 100,
  /** Fuel burned per second of thrusting. */
  fuelBurn: 1.05,
  /** Fuel burned per second while the mining beam is running. */
  harvestFuelBurn: 0.25,
};

export const SCANNER = {
  baseRange: 1250,
  /** Range per scanner level: 1250 / 2200 / 3200. */
  rangePerLevel: [1250, 2200, 3200],
  /** Seconds for a scan pulse to reach full range. */
  pulseTime: 1.4,
  cooldown: 3,
};

/** Harvest rates, units per second while the beam is held on a planet. */
export const HARVEST = {
  alloy: 6,
  xenocrystal: 4,
  fuel: 14,
  /** The ship must be this slow (world units / s) to hold a mining orbit. */
  maxSpeed: 150,
};

/** Trading at Lighthouse Station, in credits. */
export const TRADE = {
  alloyPrice: 5,
  xenocrystalPrice: 18,
  /** 10 credits buys this much fuel. */
  fuelPack: 25,
  fuelPackPrice: 10,
  /** A rescue tow back to the station when stranded out of fuel. */
  rescuePrice: 40,
  rescueFuel: 30,
};

/** Station shop upgrades: each entry is bought once, in order. */
export const UPGRADES = [
  { id: 'tank', name: '大型燃料舱', desc: '燃料上限 +60', price: 60, apply: (ship) => { ship.maxFuel += 60; ship.fuel = ship.maxFuel; } },
  { id: 'scanner', name: '长程扫描仪', desc: '扫描范围 +950', price: 50, apply: (ship) => { ship.scannerLevel += 1; } },
  { id: 'engine', name: '高效引擎', desc: '推力与极速 +25%', price: 70, apply: (ship) => { ship.engineLevel += 1; } },
  { id: 'tank2', name: '超大型燃料舱', desc: '燃料上限 +60', price: 120, apply: (ship) => { ship.maxFuel += 60; ship.fuel = ship.maxFuel; } },
  { id: 'scanner2', name: '深空扫描仪', desc: '扫描范围 +1000', price: 100, apply: (ship) => { ship.scannerLevel += 1; } },
  { id: 'engine2', name: '离子引擎', desc: '推力与极速 +25%', price: 130, apply: (ship) => { ship.engineLevel += 1; } },
  { id: 'shield', name: '偏导护盾', desc: '吸收伤害，脱战后恢复', price: 80, apply: (ship) => { ship.hasShield = true; ship.shield = ship.maxShield; } },
];

/** Pirate raiders: the deep systems' welcoming committee. */
export const PIRATE = {
  hull: 30,
  speed: 210,
  /** Preferred standoff distance from the player. */
  standOff: 380,
  fireRange: 700,
  fireCooldown: 1.7,
  projectileSpeed: 430,
  damage: 8,
  /** What a destroyed pirate leaves behind. */
  salvageCredits: 25,
  salvageAlloy: 10,
};

/** The player's point-defence turret fires on its own at nearby pirates. */
export const TURRET = {
  range: 680,
  cooldown: 0.25,
  damage: 12,
  projectileSpeed: 620,
};

/** A pirate gives up the chase this far from its home system: fleeing is a real tactic. */
export const PIRATE_LEASH = 2600;

/** The two wormholes link these two systems (system ids). */
export const WORMHOLE_SYSTEMS = [1, 7];
/** The three ancient beacons hide in these systems; each holds one Ancient Relic. */
export const BEACON_SYSTEMS = [2, 6, 8];
/** Derelict ships drift in these systems; boarding one is a gamble. */
export const DERELICT_SYSTEMS = [3, 5];
/** Pirates patrol these systems. */
export const PIRATE_SYSTEMS = [2, 6, 8];

/** How many Ancient Relics win the game. */
export const RELICS_TO_WIN = 3;

/** Chinese names for the nine systems; index 4 is home, Lighthouse Station 灯塔站. */
export const SYSTEM_NAMES = ['天琴', '猎户', '天鹅', '仙后', '灯塔', '凤凰', '天狼', '船底', '织女'];
export const HOME_SYSTEM = 4;

export const PLANET_TYPES = {
  terran: { label: '类地行星', color: '#5da8e8', alloy: 80, xenocrystal: 0, fuel: 0 },
  gas: { label: '气态巨行星', color: '#e8b25d', alloy: 0, xenocrystal: 0, fuel: 600 },
  ice: { label: '冰封世界', color: '#bfe8f2', alloy: 20, xenocrystal: 0, fuel: 300 },
  crystal: { label: '晶矿世界', color: '#c98df2', alloy: 30, xenocrystal: 70, fuel: 0 },
  barren: { label: '荒芜行星', color: '#c98d6b', alloy: 120, xenocrystal: 0, fuel: 0 },
  ruined: { label: '废墟行星', color: '#9aa5b1', alloy: 50, xenocrystal: 10, fuel: 0 },
};

export const PALETTE = {
  backdrop: '#04060f',
  panel: 'rgba(6, 14, 30, 0.78)',
  panelBorder: 'rgba(94, 200, 255, 0.45)',
  text: '#eaf6ff',
  muted: '#9db8cc',
  cyan: '#5ec8ff',
  gold: '#ffd166',
  green: '#7ee787',
  red: '#ff6b6b',
  orange: '#ff9f43',
  violet: '#c98df2',
  hull: '#ff6b6b',
  fuel: '#ffb347',
  alloy: '#c7d2de',
  xenocrystal: '#c98df2',
  relic: '#ffd166',
  credits: '#7ee787',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
