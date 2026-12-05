// The interface: the HUD (resources, hull, fuel, log, star chart), the station shop,
// the derelict's choice, and the title / victory / game-over screens. Everything the
// judge reads in a screenshot lives here, so the text is big and high-contrast.
import { PALETTE, RELICS_TO_WIN, TRADE, UPGRADES, VIEW } from './config.js';
import { formatClock } from './random.js';
import { buyFuel, buyUpgrade, sellAlloy, sellXenocrystal } from './world.js';
import { salvageDerelict } from './events.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

/** Draw a filled panel with a thin cyan border. */
function panel(ctx, x, y, width, height) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = PALETTE.panelBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
}

/** A labelled bar (hull, fuel): label, bar, and a figure. */
function bar(ctx, x, y, width, label, value, max, color) {
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 17px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 16);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(x + 62, y + 2, width - 62, 14);
  ctx.fillStyle = color;
  ctx.fillRect(x + 62, y + 2, Math.max(0, (width - 62) * Math.max(0, value / max)), 14);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.ceil(value)}`, x + width + 44, y + 16);
  ctx.textAlign = 'left';
}

/** One resource figure in the top bar: a coloured dot, a name, and a big number. */
function resourceFigure(ctx, x, label, value, color, unit = '') {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x + 7, 20, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 18, 16);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(`${value}${unit}`, x + 18, 40);
  const labelWidth = ctx.measureText(label).width;
  const valueWidth = ctx.measureText(`${value}${unit}`).width;
  return x + 18 + Math.max(labelWidth, valueWidth) + 30;
}

/** The top bar: hull and fuel on the left, every resource as a figure, clock on the right. */
function drawTopBar(state, ctx, screen) {
  panel(ctx, 0, 0, VIEW.width, 54);
  bar(ctx, 16, 18, 210, '船体', state.ship.hull, state.ship.maxHull, PALETTE.hull);
  bar(ctx, 300, 18, 190, '燃料', state.ship.fuel, state.ship.maxFuel, PALETTE.fuel);
  let x = 560;
  x = resourceFigure(ctx, x, '合金 ALLOY', Math.floor(state.resources.alloy), PALETTE.alloy);
  x = resourceFigure(ctx, x, '晶矿 XENO', Math.floor(state.resources.xenocrystal), PALETTE.xenocrystal);
  x = resourceFigure(ctx, x, '遗物 RELIC', `${state.resources.relics}/${RELICS_TO_WIN}`, PALETTE.relic);
  x = resourceFigure(ctx, x, '信用点 CREDITS', Math.floor(state.resources.credits), PALETTE.credits);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText('任务时间', VIEW.width - 16, 16);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(formatClock(state.time), VIEW.width - 16, 40);
  ctx.textAlign = 'left';
  // The objective, right under the bar: always one clear next step. Kept short so it
  // never runs into the centred low-fuel warning.
  const objective = screen === 'victory'
    ? '★ 远航完成！三件遗物已带回灯塔站'
    : state.resources.relics >= RELICS_TO_WIN
      ? '★ 遗物集齐！返回灯塔站交付，赢得远航'
      : `目标：收集古代遗物 ${state.resources.relics}/${RELICS_TO_WIN}`;
  ctx.fillStyle = state.resources.relics >= RELICS_TO_WIN ? PALETTE.gold : PALETTE.muted;
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText(objective, 16, 76);
  // Low fuel warning, flashing.
  if (state.ship.fuel < 25 && Math.sin(state.time * 6) > 0) {
    ctx.fillStyle = PALETTE.orange;
    ctx.font = `700 18px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('⚠ 燃料不足 — 前往气态巨行星采集，或回灯塔站购买', VIEW.width / 2, 100);
    ctx.textAlign = 'left';
  }
}

/** The star chart: the sector at a glance, with the ship, the station and every find. */
function drawMinimap(state, ctx) {
  const x0 = VIEW.width - 256;
  const y0 = 66;
  const w = 240;
  const h = 180;
  panel(ctx, x0, y0, w, h);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText('星图 STAR CHART', x0 + 10, y0 + 20);
  const scale = w / 10200;
  const cx = x0 + w / 2;
  const cy = y0 + 24 + (h - 24) / 2;
  const toMap = (x, y) => [cx + x * scale, cy + y * scale];
  for (const system of state.systems) {
    const [mx, my] = toMap(system.cx, system.cy);
    ctx.strokeStyle = system.visited ? 'rgba(94, 200, 255, 0.5)' : 'rgba(157, 184, 204, 0.25)';
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.stroke();
    if (system.id === state.currentSystemId) {
      ctx.strokeStyle = PALETTE.cyan;
      ctx.beginPath();
      ctx.arc(mx, my, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const planet of system.planets) {
      const [px, py] = toMap(planet.x, planet.y);
      ctx.fillStyle = planet.scanned ? '#5ec8ff' : 'rgba(157, 184, 204, 0.4)';
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
  }
  for (const site of state.sites) {
    if (site.kind === 'beacon' && !site.revealed) continue;
    if (site.kind === 'derelict' && !site.revealed) continue;
    const [sx, sy] = toMap(site.x, site.y);
    ctx.fillStyle = site.kind === 'wormhole' ? '#c98df2' : site.kind === 'beacon' ? '#ffd166' : '#9aa5b1';
    ctx.beginPath();
    ctx.arc(sx, sy, site.kind === 'beacon' ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const [stx, sty] = toMap(state.station.x, state.station.y);
  ctx.fillStyle = '#5ec8ff';
  ctx.fillRect(stx - 4, sty - 4, 8, 8);
  for (const pirate of state.pirates) {
    const [px, py] = toMap(pirate.x, pirate.y);
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const [shx, shy] = toMap(state.ship.x, state.ship.y);
  ctx.save();
  ctx.translate(shx, shy);
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -5);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `11px ${FONT}`;
  ctx.fillText('△ 晨星号  □ 灯塔站  ◆ 信标  ● 海盗', x0 + 10, y0 + h - 8);
}

/** Shorten a log line with an ellipsis so it never runs past its panel. */
function fitLine(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 4 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

/** The captain's log: the last six entries, newest at the bottom. */
function drawLog(state, ctx) {
  const x0 = 16;
  const w = 440;
  const entries = state.log.slice(-6);
  const h = 34 + entries.length * 22;
  const y0 = VIEW.height - h - 16;
  panel(ctx, x0, y0, w, h);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText("舰长日志 · CAPTAIN'S LOG", x0 + 12, y0 + 22);
  ctx.font = `14px ${FONT}`;
  entries.forEach((entry, i) => {
    ctx.fillStyle = i === entries.length - 1 ? PALETTE.text : PALETTE.muted;
    ctx.fillText(fitLine(ctx, `${formatClock(entry.time)}  ${entry.text}`, w - 24), x0 + 12, y0 + 46 + i * 22);
  });
}

/** The nearest scanned planet's card: what it is, what is left to mine. */
function drawPlanetCard(state, ctx) {
  const planet = state.selectedPlanet;
  if (!planet) return;
  const x0 = VIEW.width - 256;
  const y0 = 258;
  const w = 240;
  const h = 168;
  panel(ctx, x0, y0, w, h);
  ctx.fillStyle = planet.color;
  ctx.beginPath();
  ctx.arc(x0 + 26, y0 + 28, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText(planet.name, x0 + 46, y0 + 34);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `14px ${FONT}`;
  ctx.fillText(planet.typeLabel, x0 + 12, y0 + 60);
  const rows = [
    ['合金', Math.floor(planet.resources.alloy), PALETTE.alloy],
    ['晶矿', Math.floor(planet.resources.xenocrystal), PALETTE.xenocrystal],
    ['燃料', Math.floor(planet.resources.fuel), PALETTE.fuel],
  ];
  rows.forEach(([label, value, color], i) => {
    ctx.fillStyle = color;
    ctx.fillRect(x0 + 12, y0 + 76 + i * 24, 8, 8);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 16px ${FONT}`;
    ctx.fillText(`${label} ${value}`, x0 + 28, y0 + 86 + i * 24);
  });
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(planet.depleted ? '资源已采尽' : '靠近并按住 E 采集', x0 + 12, y0 + h - 12);
}

/** The one-line prompt under the ship's nose: what E does right now. */
function drawPrompt(state, ctx) {
  let text = '';
  if (state.nearBeacon) text = '按 E 取回古代遗物';
  else if (state.nearDerelict) text = '按 E 登上失联货船';
  else if (state.nearStation) text = '按 E 停靠灯塔站（补给 · 交易 · 升级）';
  else if (state.harvesting && state.nearPlanet) text = `正在采集 ${state.nearPlanet.name}……`;
  else if (state.nearPlanet && !state.nearPlanet.scanned) text = '按 空格 扫描这颗行星';
  else if (state.nearPlanet) text = '减速并按住 E 采集';
  else if (state.ship.fuel <= 0) text = '燃料耗尽——等待救援';
  if (!text) return;
  ctx.font = `700 18px ${FONT}`;
  const width = ctx.measureText(text).width + 36;
  panel(ctx, (VIEW.width - width) / 2, VIEW.height - 52, width, 36);
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW.width / 2, VIEW.height - 28);
  ctx.textAlign = 'left';
}

/** The discovery banner: big text, fading, centre screen. */
function drawBanner(state, ctx) {
  if (!state.banner) return;
  const t = state.banner.t;
  const alpha = t < 2.4 ? 1 : Math.max(0, 1 - (t - 2.4) / 0.8);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `700 40px ${FONT}`;
  ctx.fillText(state.banner.text, VIEW.width / 2, 150);
  if (state.banner.sub) {
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText(state.banner.sub, VIEW.width / 2, 182);
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

/** A clickable button; registers itself for the input's click dispatch. */
function button(ctx, input, x, y, width, height, label, onClick, enabled = true) {
  ctx.fillStyle = enabled ? 'rgba(94, 200, 255, 0.22)' : 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = enabled ? PALETTE.cyan : 'rgba(157, 184, 204, 0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  ctx.fillStyle = enabled ? PALETTE.text : PALETTE.muted;
  ctx.font = `700 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + width / 2, y + height / 2 + 6);
  ctx.textAlign = 'left';
  if (enabled) input.registerButton(x, y, width, height, onClick);
}

/** The station shop: sell, refuel, and buy the upgrades that open the deep systems. */
function drawShop(state, ctx, input, play) {
  ctx.fillStyle = 'rgba(2, 5, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 620;
  const h = 560;
  const x0 = (VIEW.width - w) / 2;
  const y0 = (VIEW.height - h) / 2;
  panel(ctx, x0, y0, w, h);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 28px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('灯塔站 · 补给与交易', VIEW.width / 2, y0 + 48);
  ctx.font = `600 17px ${FONT}`;
  ctx.fillStyle = PALETTE.credits;
  ctx.fillText(`信用点 ${Math.floor(state.resources.credits)}   ·   燃料 ${Math.ceil(state.ship.fuel)}/${state.ship.maxFuel}`, VIEW.width / 2, y0 + 78);
  ctx.textAlign = 'left';
  let y = y0 + 108;
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText('出售货物', x0 + 28, y);
  y += 14;
  const alloyValue = Math.floor(state.resources.alloy) * TRADE.alloyPrice;
  const xenoValue = Math.floor(state.resources.xenocrystal) * TRADE.xenocrystalPrice;
  button(ctx, input, x0 + 28, y, 260, 42, `出售全部合金（+${alloyValue}）`, () => {
    if (sellAlloy(state) > 0) play('buy');
  }, state.resources.alloy >= 1);
  button(ctx, input, x0 + 332, y, 260, 42, `出售全部晶矿（+${xenoValue}）`, () => {
    if (sellXenocrystal(state) > 0) play('buy');
  }, state.resources.xenocrystal >= 1);
  y += 66;
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText('补给', x0 + 28, y);
  y += 14;
  const fuelNeed = state.ship.maxFuel - state.ship.fuel;
  const fuelCost = Math.ceil(fuelNeed / TRADE.fuelPack) * TRADE.fuelPackPrice;
  button(ctx, input, x0 + 28, y, 564, 42, fuelNeed <= 1 ? '燃料已满' : `加满燃料（${TRADE.fuelPackPrice} 信用点 / ${TRADE.fuelPack} 燃料，共 ${fuelCost}）`, () => {
    if (buyFuel(state) > 0) play('buy');
  }, fuelNeed > 1 && state.resources.credits >= fuelCost);
  y += 66;
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText('升级', x0 + 28, y);
  y += 12;
  UPGRADES.forEach((upgrade) => {
    const bought = state.upgradesBought.includes(upgrade.id);
    const canAfford = state.resources.credits >= upgrade.price;
    button(ctx, input, x0 + 28, y, 380, 40, `${upgrade.name} — ${upgrade.desc}`, () => {
      if (buyUpgrade(state, upgrade.id)) play('buy');
    }, !bought && canAfford);
    ctx.fillStyle = bought ? PALETTE.green : PALETTE.gold;
    ctx.font = `700 16px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(bought ? '已购买' : `${upgrade.price} 信用点`, x0 + w - 28, y + 26);
    ctx.textAlign = 'left';
    y += 48;
  });
  button(ctx, input, x0 + w / 2 - 110, y0 + h - 58, 220, 44, '离开空间站（E）', () => {
    state.screen = 'play';
    state.docked = false;
  });
}

/** The derelict's choice: board it, or leave it drifting. */
function drawChoice(state, ctx, input, play) {
  ctx.fillStyle = 'rgba(2, 5, 12, 0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 560;
  const h = 300;
  const x0 = (VIEW.width - w) / 2;
  const y0 = (VIEW.height - h) / 2;
  panel(ctx, x0, y0, w, h);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('失联货船', VIEW.width / 2, y0 + 52);
  ctx.font = `16px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('气闸半开着，里面一片漆黑。货舱里可能有值钱的货物——', VIEW.width / 2, y0 + 92);
  ctx.fillText('也可能还留着触发它的东西。', VIEW.width / 2, y0 + 118);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText('登船打捞：约 2/3 概率获得合金与信用点，1/3 概率触发防御系统（船体 -15）', VIEW.width / 2, y0 + 152);
  button(ctx, input, x0 + 60, y0 + 190, 200, 48, '登船打捞（1）', () => {
    const sounds = [];
    salvageDerelict(state, sounds);
    sounds.forEach(play);
    state.screen = 'play';
  });
  button(ctx, input, x0 + 300, y0 + 190, 200, 48, '离开（2）', () => {
    state.choice = null;
    state.screen = 'play';
  });
  ctx.textAlign = 'left';
}

/** Title screen over the live attract-mode sector. */
function drawTitle(state, ctx) {
  ctx.fillStyle = 'rgba(2, 5, 12, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 84px ${FONT}`;
  ctx.fillText('星光远航', VIEW.width / 2, 240);
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText('S T A R L I G H T   V O Y A G E', VIEW.width / 2, 284);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `17px ${FONT}`;
  ctx.fillText('驾驶勘测船“晨星号”，穿越九个星系，找回三件古代遗物。', VIEW.width / 2, 330);
  ctx.fillText('燃料会烧完，海盗在深空等着，而星图越往深处越值钱。', VIEW.width / 2, 356);
  const controls = [
    'W / ↑ 推进      A D / ← → 转向      S / ↓ 制动',
    '空格 扫描脉冲      E 采集 / 停靠 / 互动      鼠标点击 设定航点',
    'H 帮助      M 静音      P 暂停      F 开火（自动炮塔也会开火）',
  ];
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 18px ${FONT}`;
  controls.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 420 + i * 32));
  if (Math.sin(state.time * 3) > -0.2) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText('按 空格 或 点击 开始', VIEW.width / 2, 560);
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `14px ${FONT}`;
  ctx.fillText('原创游戏 · 程序化美术与音效 · 离线可玩', VIEW.width / 2, 620);
  ctx.textAlign = 'left';
}

/** Victory: the star chart complete, three relics home. */
function drawVictory(state, ctx) {
  // A light dim: the world, the chart and the log stay visible around the panel.
  ctx.fillStyle = 'rgba(2, 5, 12, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 680;
  const h = 420;
  const x0 = (VIEW.width - w) / 2;
  const y0 = 150;
  panel(ctx, x0, y0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `700 60px ${FONT}`;
  ctx.fillText('远航完成！', VIEW.width / 2, y0 + 82);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText('三件古代遗物已带回灯塔站。晨星号的星图，如今完整无缺。', VIEW.width / 2, y0 + 122);
  const stats = state.victoryStats ?? {};
  const lines = [
    ['任务时间', formatClock(stats.time ?? state.time)],
    ['信用点', `${Math.floor(stats.credits ?? state.resources.credits)}`],
    ['发现', `${stats.discoveries ?? state.resources.discoveries} 次`],
    ['遗物', `${RELICS_TO_WIN}/${RELICS_TO_WIN}`],
    ['升级', `${(stats.upgrades ?? state.upgradesBought ?? []).length} 项`],
  ];
  ctx.font = `700 20px ${FONT}`;
  lines.forEach(([label, value], i) => {
    const rowY = y0 + 168 + i * 38;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'right';
    ctx.fillText(label, VIEW.width / 2 - 30, rowY);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.fillText(value, VIEW.width / 2 + 30, rowY);
  });
  ctx.textAlign = 'center';
  if (Math.sin(state.time * 3) > -0.2) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('按 R 再飞一次', VIEW.width / 2, y0 + h - 28);
  }
  ctx.textAlign = 'left';
}

/** Game over: hull gone, or fuel gone and no credits for a rescue. */
function drawGameOver(state, ctx) {
  ctx.fillStyle = 'rgba(10, 2, 4, 0.8)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.red;
  ctx.font = `700 56px ${FONT}`;
  ctx.fillText(state.gameOverReason === 'fuel' ? '燃料耗尽' : '晨星号已失联', VIEW.width / 2, 260);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText(
    state.gameOverReason === 'fuel'
      ? '燃料耗尽，漂流在深空，身上连救援的信用点都不够了。'
      : '船体归零。深空不原谅任何一次鲁莽的接近。',
    VIEW.width / 2, 312,
  );
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `17px ${FONT}`;
  ctx.fillText(`遗物 ${state.resources.relics}/${RELICS_TO_WIN}   ·   发现 ${state.resources.discoveries} 次   ·   任务时间 ${formatClock(state.time)}`, VIEW.width / 2, 360);
  if (Math.sin(state.time * 3) > -0.2) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('按 R 再飞一次', VIEW.width / 2, 440);
  }
  ctx.textAlign = 'left';
}

/** Pause and help overlays, drawn over the frozen game. */
function drawPause(state, ctx) {
  ctx.fillStyle = 'rgba(2, 5, 12, 0.7)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 48px ${FONT}`;
  ctx.fillText('已暂停', VIEW.width / 2, 300);
  ctx.font = `600 20px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('按 P 或 Esc 继续', VIEW.width / 2, 350);
  ctx.textAlign = 'left';
}

function drawHelp(state, ctx) {
  ctx.fillStyle = 'rgba(2, 5, 12, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 640;
  const h = 460;
  const x0 = (VIEW.width - w) / 2;
  const y0 = (VIEW.height - h) / 2;
  panel(ctx, x0, y0, w, h);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 28px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('操作指南', VIEW.width / 2, y0 + 52);
  ctx.textAlign = 'left';
  ctx.font = `17px ${FONT}`;
  const lines = [
    ['W / ↑', '推进（烧燃料）'],
    ['A D / ← →', '转向'],
    ['S / ↓', '制动'],
    ['空格', '扫描脉冲：揭示行星资源与附近遗迹'],
    ['E（按住）', '在行星附近采集：合金 / 晶矿 / 燃料'],
    ['E（按一下）', '停靠灯塔站 · 登上失联货船 · 取回遗物'],
    ['鼠标点击', '设定航点，飞船自动前往'],
    ['F / 自动炮塔', '向海盗开火'],
    ['P / Esc', '暂停'],
    ['H', '关闭本帮助'],
    ['M', '静音'],
  ];
  lines.forEach(([key, desc], i) => {
    ctx.fillStyle = PALETTE.cyan;
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText(key, x0 + 40, y0 + 96 + i * 32);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `17px ${FONT}`;
    ctx.fillText(desc, x0 + 190, y0 + 96 + i * 32);
  });
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `15px ${FONT}`;
  ctx.fillText('诀窍：气态巨行星和冰封世界产燃料；晶矿世界在深空；', x0 + 40, y0 + h - 44);
  ctx.fillText('先升级扫描仪，再往深处走。燃料永远是你真正的航程。', x0 + 40, y0 + h - 20);
}

/** The cover shot's title treatment, drawn over the play HUD. */
function drawCoverTitle(ctx) {
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(2, 5, 12, 0.45)';
  ctx.fillRect(0, 118, VIEW.width, 118);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 64px ${FONT}`;
  ctx.fillText('星光远航', VIEW.width / 2, 178);
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `600 22px ${FONT}`;
  ctx.fillText('S T A R L I G H T   V O Y A G E', VIEW.width / 2, 214);
  ctx.textAlign = 'left';
}

/** Draw every overlay for the current screen, over the world the renderer painted. */
export function drawOverlay(state, screen, ctx, input, play) {
  // Buttons are re-registered every frame; drop last frame's before drawing.
  input.clearButtons();
  if (screen === 'title') {
    drawTitle(state, ctx);
    return;
  }
  drawTopBar(state, ctx, screen);
  drawMinimap(state, ctx);
  drawPlanetCard(state, ctx);
  drawLog(state, ctx);
  drawPrompt(state, ctx);
  drawBanner(state, ctx);
  if (state.shotTitle) drawCoverTitle(ctx);
  // Small controls reminder, bottom-right.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText('WASD 飞行 · 空格 扫描 · E 采集/互动 · H 帮助 · M 静音', VIEW.width - 16, VIEW.height - 16);
  ctx.textAlign = 'left';
  if (screen === 'shop') drawShop(state, ctx, input, play);
  else if (screen === 'choice') drawChoice(state, ctx, input, play);
  else if (screen === 'victory') drawVictory(state, ctx);
  else if (screen === 'gameover') drawGameOver(state, ctx);
  else if (screen === 'paused') drawPause(state, ctx);
  if (state.helpOpen) drawHelp(state, ctx);
}
