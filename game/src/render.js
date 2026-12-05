// Canvas drawing: a procedural sky (no image files), the sector, the ship, and every
// effect. Planets are painted once each into offscreen sprites, so the frame stays fast.
import { PALETTE, VIEW } from './config.js';
import { createRandom } from './random.js';

const STAR_LAYERS = [
  { factor: 0.12, count: 130, size: 1.2 },
  { factor: 0.3, count: 90, size: 1.8 },
  { factor: 0.55, count: 46, size: 2.6 },
];

function paintStarLayer(count, size, seed) {
  const random = createRandom(seed);
  const layer = document.createElement('canvas');
  layer.width = VIEW.width;
  layer.height = VIEW.height;
  const ctx = layer.getContext('2d');
  for (let i = 0; i < count; i += 1) {
    const x = random() * VIEW.width;
    const y = random() * VIEW.height;
    const r = size * (0.5 + random());
    const brightness = 0.5 + random() * 0.5;
    ctx.fillStyle = `rgba(${200 + Math.floor(random() * 55)}, ${210 + Math.floor(random() * 45)}, 255, ${brightness})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (random() < 0.12) {
      ctx.fillStyle = `rgba(255,255,255,${brightness * 0.5})`;
      ctx.fillRect(x - r * 3, y - 0.5, r * 6, 1);
      ctx.fillRect(x - 0.5, y - r * 3, 1, r * 6);
    }
  }
  return layer;
}

function paintNebula() {
  const random = createRandom(777);
  const nebula = document.createElement('canvas');
  nebula.width = VIEW.width;
  nebula.height = VIEW.height;
  const ctx = nebula.getContext('2d');
  const hues = [
    [88, 40, 160], [20, 90, 140], [160, 60, 90], [40, 120, 110], [120, 50, 150],
  ];
  for (let i = 0; i < 16; i += 1) {
    const x = random() * VIEW.width;
    const y = random() * VIEW.height;
    const r = 160 + random() * 320;
    const [cr, cg, cb] = hues[i % hues.length];
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.16)`);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return nebula;
}

/** Paint one planet's sprite: bands, craters, ice caps or crystal spikes, by type. */
function paintPlanetSprite(planet) {
  const pad = planet.hasRing ? planet.radius + 46 : 14;
  const size = (planet.radius + pad) * 2;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const random = createRandom(planet.seed);
  const r = planet.radius;

  const light = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.5, r * 0.1, cx, cy, r * 1.05);
  light.addColorStop(0, planet.color);
  light.addColorStop(0.55, shade(planet.color, -28));
  light.addColorStop(1, shade(planet.color, -70));
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = light;
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (planet.type === 'gas') {
    for (let i = 0; i < 9; i += 1) {
      const y = cy - r + (i / 8) * r * 2 + (random() - 0.5) * 10;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.05 + random() * 0.1})`;
      ctx.fillRect(cx - r, y, r * 2, 3 + random() * 8);
      ctx.fillStyle = `rgba(0, 0, 0, ${0.05 + random() * 0.08})`;
      ctx.fillRect(cx - r, y + 8, r * 2, 3 + random() * 6);
    }
    // The great storm: a darker oval that says "gas giant" in one glance.
    ctx.fillStyle = 'rgba(120, 40, 20, 0.35)';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.25, cy + r * 0.3, r * 0.32, r * 0.16, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (planet.type === 'crystal') {
    for (let i = 0; i < 14; i += 1) {
      const x = cx + (random() - 0.5) * r * 1.6;
      const y = cy + (random() - 0.5) * r * 1.6;
      const h = 4 + random() * 10;
      ctx.fillStyle = `rgba(230, 200, 255, ${0.5 + random() * 0.4})`;
      ctx.beginPath();
      ctx.moveTo(x, y - h);
      ctx.lineTo(x - 3, y + 2);
      ctx.lineTo(x + 3, y + 2);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 12; i += 1) {
      const x = cx + (random() - 0.5) * r * 1.5;
      const y = cy + (random() - 0.5) * r * 1.5;
      const cr = 2 + random() * r * 0.14;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.arc(x, y, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.beginPath();
      ctx.arc(x - cr * 0.25, y - cr * 0.25, cr * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (planet.type === 'ice' || planet.type === 'terran') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - r * 0.92, r * 0.55, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.92, r * 0.45, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (planet.type === 'terran') {
    ctx.fillStyle = 'rgba(90, 200, 120, 0.5)';
    for (let i = 0; i < 5; i += 1) {
      const x = cx + (random() - 0.5) * r * 1.2;
      const y = cy + (random() - 0.5) * r * 1.2;
      ctx.beginPath();
      ctx.ellipse(x, y, 8 + random() * 16, 5 + random() * 10, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Night side: a soft shadow so the planet reads as a sphere.
  const shadow = ctx.createRadialGradient(cx + r * 0.55, cy + r * 0.6, r * 0.2, cx + r * 0.4, cy + r * 0.4, r * 1.3);
  shadow.addColorStop(0, 'rgba(0, 0, 10, 0.42)');
  shadow.addColorStop(1, 'rgba(0, 0, 10, 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();

  // Atmosphere rim.
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(160, 210, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (planet.hasRing) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(220, 200, 160, 0.55)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.75, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 225, 190, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.95, r * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  return { sprite, size };
}

/** Darken a #rrggbb colour by `amount` (negative darkens). */
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amount));
  return `rgb(${r}, ${g}, ${b})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const starLayers = STAR_LAYERS.map((layer, i) => paintStarLayer(layer.count, layer.size, 1000 + i * 77));
  const nebula = paintNebula();
  const planetSprites = new Map();

  function planetSprite(planet) {
    let entry = planetSprites.get(planet.id);
    if (!entry) {
      entry = paintPlanetSprite(planet);
      planetSprites.set(planet.id, entry);
    }
    return entry;
  }

  function drawBackground(state) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cam = state.camera;
    for (let i = 0; i < STAR_LAYERS.length; i += 1) {
      const layer = STAR_LAYERS[i];
      const ox = ((-cam.x * layer.factor) % VIEW.width + VIEW.width) % VIEW.width;
      const oy = ((-cam.y * layer.factor) % VIEW.height + VIEW.height) % VIEW.height;
      ctx.drawImage(starLayers[i], -ox, -oy);
      ctx.drawImage(starLayers[i], -ox + VIEW.width, -oy);
      ctx.drawImage(starLayers[i], -ox, -oy + VIEW.height);
      ctx.drawImage(starLayers[i], -ox + VIEW.width, -oy + VIEW.height);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6;
    const nx = ((-cam.x * 0.12) % VIEW.width + VIEW.width) % VIEW.width;
    const ny = ((-cam.y * 0.12) % VIEW.height + VIEW.height) % VIEW.height;
    ctx.drawImage(nebula, -nx, -ny);
    ctx.drawImage(nebula, -nx + VIEW.width, -ny);
    ctx.drawImage(nebula, -nx, -ny + VIEW.height);
    ctx.drawImage(nebula, -nx + VIEW.width, -ny + VIEW.height);
    ctx.restore();
  }

  function drawStar(system, time) {
    const pulse = 1 + Math.sin(time * 1.4 + system.id) * 0.03;
    const r = system.starRadius * pulse;
    const glow = ctx.createRadialGradient(system.cx, system.cy, 0, system.cx, system.cy, r * 2.6);
    glow.addColorStop(0, system.starColor);
    glow.addColorStop(0.25, `${system.starColor}55`);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(system.cx, system.cy, r * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = system.starColor;
    ctx.beginPath();
    ctx.arc(system.cx, system.cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.arc(system.cx - r * 0.2, system.cy - r * 0.25, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${'system-ui, sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${system.name}星系`, system.cx, system.cy + r + 22);
  }

  function drawPlanet(planet, time) {
    void time;
    const { sprite, size } = planetSprite(planet);
    ctx.drawImage(sprite, planet.x - size / 2, planet.y - size / 2);
    if (planet.scanned) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 15px ${'system-ui, sans-serif'}`;
      ctx.textAlign = 'center';
      const labelY = planet.y - planet.radius - (planet.hasRing ? 26 : 12);
      ctx.fillText(planet.name, planet.x, labelY);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `13px ${'system-ui, sans-serif'}`;
      ctx.fillText(planet.typeLabel, planet.x, labelY + 16);
      if (planet.depleted) {
        ctx.fillStyle = PALETTE.orange;
        ctx.fillText('已采尽', planet.x, labelY + 32);
      }
    }
  }

  function drawStation(state, time) {
    const s = state.station;
    ctx.save();
    ctx.translate(s.x, s.y);
    // Docking ring, slowly turning.
    ctx.rotate(time * 0.15);
    ctx.strokeStyle = 'rgba(94, 200, 255, 0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(94, 200, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.lineTo(Math.cos(a) * 46, Math.sin(a) * 46);
      ctx.strokeStyle = 'rgba(94, 200, 255, 0.7)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.rotate(-time * 0.15);
    ctx.fillStyle = '#dfe9f5';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b3a55';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    const blink = Math.sin(time * 3) > 0;
    ctx.fillStyle = blink ? '#ffd166' : '#8a6d2f';
    ctx.beginPath();
    ctx.arc(46, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 15px ${'system-ui, sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.fillText('灯塔站 · LIGHTHOUSE', s.x, s.y - 72);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${'system-ui, sans-serif'}`;
    ctx.fillText('补给 · 交易 · 升级', s.x, s.y - 56);
    if (state.nearStation) {
      ctx.strokeStyle = 'rgba(126, 231, 135, 0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 76, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawSite(state, site, time) {
    if (site.kind === 'wormhole') {
      ctx.save();
      ctx.translate(site.x, site.y);
      ctx.rotate(time * 0.8);
      for (let i = 0; i < 3; i += 1) {
        ctx.strokeStyle = `rgba(${180 + i * 20}, ${120 + i * 30}, 255, ${0.75 - i * 0.2})`;
        ctx.lineWidth = 5 - i;
        ctx.beginPath();
        ctx.arc(0, 0, 46 - i * 12, i * 1.2, i * 1.2 + Math.PI * 1.4);
        ctx.stroke();
      }
      ctx.rotate(-time * 0.8);
      ctx.fillStyle = '#e9d5ff';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = PALETTE.violet;
      ctx.font = `600 14px ${'system-ui, sans-serif'}`;
      ctx.textAlign = 'center';
      ctx.fillText('虫洞', site.x, site.y - 62);
    } else if (site.kind === 'derelict') {
      if (!site.revealed) return;
      ctx.save();
      ctx.translate(site.x, site.y);
      ctx.rotate(-0.5);
      ctx.fillStyle = '#7d8894';
      ctx.beginPath();
      ctx.moveTo(-34, -10);
      ctx.lineTo(10, -12);
      ctx.lineTo(34, -4);
      ctx.lineTo(22, 6);
      ctx.lineTo(6, 12);
      ctx.lineTo(-30, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4a545e';
      ctx.fillRect(-8, -16, 16, 8);
      ctx.restore();
      const blink = Math.sin(time * 2.4) > 0.4;
      ctx.fillStyle = blink ? '#ff6b6b' : '#5a2b2b';
      ctx.beginPath();
      ctx.arc(site.x + 26, site.y - 8, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 14px ${'system-ui, sans-serif'}`;
      ctx.textAlign = 'center';
      ctx.fillText(site.salvaged ? '失联货船（已打捞）' : '失联货船', site.x, site.y - 34);
    } else if (site.kind === 'beacon') {
      if (!site.revealed) return;
      const pulse = 1 + Math.sin(time * 2.2) * 0.18;
      ctx.save();
      ctx.translate(site.x, site.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = site.collected ? 'rgba(120, 120, 120, 0.5)' : '#ffd166';
      ctx.fillRect(-11 * pulse, -11 * pulse, 22 * pulse, 22 * pulse);
      ctx.strokeStyle = site.collected ? 'rgba(120,120,120,0.6)' : 'rgba(255, 209, 102, 0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-16 * pulse, -16 * pulse, 32 * pulse, 32 * pulse);
      ctx.restore();
      ctx.strokeStyle = `rgba(255, 209, 102, ${0.5 + 0.3 * Math.sin(time * 2.2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(site.x, site.y, 30 + 8 * Math.sin(time * 2.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `600 14px ${'system-ui, sans-serif'}`;
      ctx.textAlign = 'center';
      ctx.fillText(site.collected ? '古代信标（已取回）' : '古代信标', site.x, site.y - 44);
    }
  }

  function drawPirate(pirate, time) {
    ctx.save();
    ctx.translate(pirate.x, pirate.y);
    ctx.rotate(pirate.angle);
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, -13);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7b241c';
    ctx.fillRect(-14, -4, 8, 8);
    const flame = 8 + Math.sin(time * 31 + pirate.x) * 4;
    ctx.fillStyle = 'rgba(255, 120, 40, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-14, -5);
    ctx.lineTo(-14 - flame, 0);
    ctx.lineTo(-14, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Hull bar.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(pirate.x - 18, pirate.y - 30, 36, 5);
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(pirate.x - 18, pirate.y - 30, 36 * Math.max(0, pirate.hull / 30), 5);
  }

  function drawShip(state, time) {
    const ship = state.ship;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    if (ship.hasShield && ship.shield > 0) {
      ctx.strokeStyle = `rgba(94, 200, 255, ${0.25 + 0.2 * Math.sin(time * 3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      // Deterministic flicker: a function of mission time, so a seeded frame repeats.
      const flicker = 16 + Math.sin(time * 47) * 6 + Math.sin(time * 61) * 2.5;
      const flame = ctx.createLinearGradient(-14, 0, -14 - flicker, 0);
      flame.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      flame.addColorStop(0.5, 'rgba(255, 140, 50, 0.8)');
      flame.addColorStop(1, 'rgba(255, 80, 30, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-13, -5);
      ctx.lineTo(-14 - flicker, 0);
      ctx.lineTo(-13, 5);
      ctx.closePath();
      ctx.fill();
    }
    // The hull: a needle-nosed survey ship with swept wings.
    ctx.fillStyle = '#dfe9f5';
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-6, -7);
    ctx.lineTo(-16, -16);
    ctx.lineTo(-12, -4);
    ctx.lineTo(-16, 0);
    ctx.lineTo(-12, 4);
    ctx.lineTo(-16, 16);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5ec8ff';
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(2, -4);
    ctx.lineTo(2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b3a55';
    ctx.beginPath();
    ctx.arc(4, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEffects(state, time) {
    // Scan pulse: an expanding ring that answers with light.
    if (state.scan) {
      const radius = (state.scan.t / 1.4) * state.scan.maxRange;
      const alpha = Math.max(0.2, 0.95 * (1 - state.scan.t / 1.4));
      ctx.strokeStyle = `rgba(94, 200, 255, ${alpha})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(state.scan.x, state.scan.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(94, 200, 255, ${alpha * 0.35})`;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(state.scan.x, state.scan.y, radius * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      // A bright core where the pulse was fired.
      ctx.fillStyle = `rgba(180, 230, 255, ${alpha * 0.8})`;
      ctx.beginPath();
      ctx.arc(state.scan.x, state.scan.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Mining beam: ship to planet, with a hot contact point.
    if (state.harvesting && state.nearPlanet) {
      const planet = state.nearPlanet;
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = -time * 60;
      ctx.beginPath();
      ctx.moveTo(state.ship.x, state.ship.y);
      ctx.lineTo(planet.x, planet.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 220, 140, 0.95)';
      ctx.beginPath();
      ctx.arc(planet.x, planet.y, 6 + Math.sin(time * 20) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Projectiles.
    for (const p of state.projectiles) {
      ctx.strokeStyle = p.from === 'pirate' ? 'rgba(255, 107, 107, 0.95)' : 'rgba(94, 200, 255, 0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = p.from === 'pirate' ? '#ffb199' : '#cfeeff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Particles.
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Waypoint: a dashed course line and a marker.
    if (state.ship.waypoint) {
      const w = state.ship.waypoint;
      ctx.strokeStyle = 'rgba(126, 231, 135, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(state.ship.x, state.ship.y);
      ctx.lineTo(w.x, w.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#7ee787';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w.x, w.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w.x - 14, w.y);
      ctx.lineTo(w.x + 14, w.y);
      ctx.moveTo(w.x, w.y - 14);
      ctx.lineTo(w.x, w.y + 14);
      ctx.stroke();
    }
  }

  /** Paint the whole world: background, bodies, ship and effects, in camera space. */
  function draw(state) {
    const time = state.time;
    drawBackground(state);
    ctx.save();
    ctx.translate(VIEW.width / 2 - state.camera.x, VIEW.height / 2 - state.camera.y);
    for (const system of state.systems) {
      // Orbit rings, so the map reads as a system, not a scatter of dots.
      ctx.strokeStyle = 'rgba(160, 190, 220, 0.10)';
      ctx.lineWidth = 1;
      for (const planet of system.planets) {
        ctx.beginPath();
        ctx.arc(system.cx, system.cy, planet.orbitRadius, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawStar(system, time);
      for (const planet of system.planets) drawPlanet(planet, time);
    }
    drawStation(state, time);
    for (const site of state.sites) drawSite(state, site, time);
    for (const pirate of state.pirates) drawPirate(pirate, time);
    drawEffects(state, time);
    if (!state.attract) drawShip(state, time);
    ctx.restore();
  }

  return { draw, ctx };
}
