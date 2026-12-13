// WHEN THE MOUNTAIN CALLS — pure game engine (no DOM), so Node tests can play it headless.
// Core idea: the WEATHER WINDOW + OXYGEN push-your-luck climb.
//   * Every region has a seeded forecast cycle: CLEAR -> WIND -> STORM -> WHITEOUT.
//     Moving while the window is open (CLEAR/WIND) is cheap; pushing through a STORM
//     or WHITEOUT burns extra oxygen and can hurt you.
//   * Oxygen drains faster the higher you climb. Bottles are scarce, camps refill,
//     and the O2 mask halves the drain — so every push upward is a bet:
//     grab the gear / finish the quest now, or drop back and refill?
//   * Gear gates the dangers: crampons cross the ice wall, rope crosses the crevasse,
//     the lantern makes whiteouts survivable.
//   * After the quest, the pass CHANGES for the walk home: an avalanche seals the old
//     trail, the rope bridge is gone, and the storm front has shifted.

export const W = 26, H = 15;

const REGION_NAMES = [
  'Trailhead Pines', 'Switchback Scree', 'Frozen Tarn', 'Icefall Gate',
  'Crevasse Field', 'Wind Col', 'Whiteout Shoulder', 'Shrine Steps', 'The Summit Crown',
];
const ALTITUDE = [2100, 2600, 3100, 3600, 4100, 4600, 5100, 5500, 5895];

// Forecast cycle, 12 turns long, phase-shifted per region by the seed.
export const WEATHER_CYCLE = [
  'CLEAR', 'CLEAR', 'CLEAR', 'CLEAR', 'WIND', 'WIND', 'WIND',
  'STORM', 'STORM', 'STORM', 'WHITEOUT', 'WHITEOUT',
];
export const WEATHER_ICON = { CLEAR: '☀', WIND: '≋', STORM: '⚡', WHITEOUT: '❄' };

const QUESTS = [
  { id: 'relic', verb: 'RECOVER THE RELIC', noun: 'the Sun Relic', glyph: '*',
    done: 'You lift the Sun Relic from its cairn. Now get it DOWN alive.' },
  { id: 'curse', verb: 'BREAK THE CURSE', noun: 'the curse-stone', glyph: '§',
    done: 'The curse-stone cracks with a sound like lake ice. Now get DOWN alive.' },
  { id: 'beast', verb: 'DRIVE OUT THE BEAST', noun: 'the pass-beast', glyph: 'B',
    done: 'The pass-beast flees into the storm. The pass is free — get DOWN alive.' },
];

// Gear: where it is found, and which danger it opens.
export const GEAR = [
  { id: 'crampons', name: 'Crampons', glyph: 'c', region: 1, opens: 'the ICE WALL (region 4)' },
  { id: 'rope',     name: 'Rope',     glyph: 'r', region: 2, opens: 'the CREVASSE (region 5)' },
  { id: 'lantern',  name: 'Lantern',  glyph: 'L', region: 3, opens: 'WHITEOUTS (region 7+)' },
  { id: 'mask',     name: 'O2 Mask',  glyph: 'M', region: 5, opens: 'halves O2 drain up high' },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function weatherAt(game, region, turn) {
  const shift = game.weatherShift[region] + (game.phase === 'return' ? 5 : 0);
  return WEATHER_CYCLE[(turn + shift) % WEATHER_CYCLE.length];
}

// Turns until the weather window closes (or reopens), from `turn` in `region`.
export function windowInfo(game, region, turn) {
  const now = weatherAt(game, region, turn);
  const open = now === 'CLEAR' || now === 'WIND';
  let n = 0;
  while (n < 12) {
    const w = weatherAt(game, region, turn + n + 1);
    if ((w === 'CLEAR' || w === 'WIND') !== open) break;
    n++;
  }
  return { now, open, turnsLeft: n + 1 };
}

function blankGrid(fill) {
  return Array.from({ length: H }, () => Array(W).fill(fill));
}

// One region of the pass. West exit '<' leads down, east exit '>' leads up
// (region 9 has no east exit; region 1's west exit is home).
function buildRegion(game, idx, rng) {
  const g = blankGrid('.');
  for (let x = 0; x < W; x++) { g[0][x] = '#'; g[H - 1][x] = '#'; }
  for (let y = 0; y < H; y++) { g[y][0] = '#'; g[y][W - 1] = '#'; }
  // Scattered rock / pine / snow, denser and rockier the higher you go.
  const density = 0.05 + idx * 0.012;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const r = rng();
    if (r < density) g[y][x] = idx < 2 ? '♣' : '^';
    else if (r < density + 0.05) g[y][x] = '~'; // deep snow: slow, extra O2
  }
  const midY = 3 + Math.floor(rng() * (H - 6));
  // Carve a guaranteed winding trail west->east so every seed is traversable.
  let y = midY;
  for (let x = 1; x < W - 1; x++) {
    g[y][x] = '.';
    if (rng() < 0.35) y = Math.max(1, Math.min(H - 2, y + (rng() < 0.5 ? -1 : 1)));
    g[y][x] = '.';
  }
  const westY = midY, eastY = y;
  g[westY][0] = '<';
  if (idx < 8) g[eastY][W - 1] = '>';
  // Gear gates: a barrier column with exactly one gate tile.
  let gate = null;
  if (idx === 3 || idx === 4) { // ice wall / crevasse
    const gx = 13, glyph = idx === 3 ? 'I' : 'C';
    for (let yy = 1; yy < H - 1; yy++) g[yy][gx] = glyph;
    const gy = 2 + Math.floor(rng() * (H - 4));
    gate = { x: gx, y: gy, glyph, need: idx === 3 ? 'crampons' : 'rope' };
    g[gy][gx] = glyph; // the one crossable tile (with the gear)
    // keep the trail honest: clear a path to the gate from both sides
    for (let x = 1; x < gx; x++) if (g[gy][x] !== glyph) g[gy][x] = '.';
    for (let x = gx + 1; x < W - 1; x++) g[gy][x] = '.';
    g[westY][1] = '.'; g[eastY][W - 2] = '.';
  }
  // Camps refill oxygen (regions 1, 4, 7 in 1-based terms).
  let camp = null;
  if (idx === 0 || idx === 3 || idx === 6) {
    camp = { x: 3, y: Math.max(1, westY - 2) };
    g[camp.y][camp.x] = '⌂';
  }
  // One scarce O2 bottle cache in most regions.
  let bottle = null;
  if (idx >= 1) { // every region above the trailhead hides one cache
    for (let tries = 0; tries < 40 && !bottle; tries++) {
      const bx = 2 + Math.floor(rng() * (W - 4)), by = 1 + Math.floor(rng() * (H - 2));
      if (g[by][bx] === '.') { bottle = { x: bx, y: by }; g[by][bx] = 'o'; }
    }
  }
  // Gear pickup for this region, if any.
  const gearHere = GEAR.find((it) => it.region === idx) || null;
  let gearPos = null;
  if (gearHere) {
    for (let tries = 0; tries < 60 && !gearPos; tries++) {
      const gx2 = 2 + Math.floor(rng() * 9), gy2 = 1 + Math.floor(rng() * (H - 2));
      if (g[gy2][gx2] === '.') { gearPos = { x: gx2, y: gy2 }; g[gy2][gx2] = gearHere.glyph; }
    }
  }
  // A pass-beast prowls the higher regions.
  let beast = null;
  if (idx >= 4 && idx <= 7) {
    beast = { x: 16 + Math.floor(rng() * 6), y: 2 + Math.floor(rng() * (H - 4)), hp: 6 };
    if (g[beast.y][beast.x] === 'C' || g[beast.y][beast.x] === 'I') beast.x -= 3;
    g[beast.y][beast.x] = 'b';
  }
  // The quest objective waits at the summit (region 9).
  let objective = null;
  if (idx === 8) {
    objective = { x: W - 4, y: Math.floor(H / 2) };
    for (let yy = objective.y - 1; yy <= objective.y + 1; yy++)
      for (let xx = objective.x - 1; xx <= objective.x + 1; xx++) g[yy][xx] = '.';
    g[objective.y][objective.x] = game.quest.glyph;
  }
  return { idx, name: REGION_NAMES[idx], altitude: ALTITUDE[idx], grid: g,
           westY, eastY, gate, camp, bottle, gearHere, gearPos, beast, objective,
           changed: false };
}

export function newGame(seed) {
  const rng = mulberry32(seed);
  const quest = QUESTS[Math.floor(rng() * QUESTS.length)];
  const game = {
    seed, quest, phase: 'climb', turn: 0,
    region: 0, x: 2, y: 7,
    hp: 20, hpMax: 20, o2: 120, o2Max: 120,
    gear: {}, log: [], encounter: null, outcome: null,
    weatherShift: Array.from({ length: 9 }, () => Math.floor(rng() * 12)),
    stats: { pushes: 0, shelters: 0, bottles: 0, fights: 0, stormTurns: 0 },
    rngState: null,
  };
  game.regions = Array.from({ length: 9 }, (_, i) => buildRegion(game, i, rng));
  game.y = game.regions[0].westY;
  game._rng = rng;
  say(game, `Seed ${seed}. Quest: ${quest.verb} — ${quest.noun} waits in region 9, ${REGION_NAMES[8]}.`);
  say(game, clueFor(game));
  return game;
}

// The clue is always TRUE: it names the real gear order and the real gates.
export function clueFor(game) {
  return `Clue (true): crampons in R2 open the ice wall R4; rope in R3 crosses the ` +
         `crevasse R5; lantern in R4 tames whiteouts; O2 mask in R6 halves the drain. ` +
         `Watch the forecast — climb inside the weather window.`;
}

function say(game, text) {
  game.log.push(text);
  if (game.log.length > 6) game.log.shift();
}

export function o2Cost(game, regionIdx, weather) {
  let cost = Math.floor(regionIdx / 4); // 0 low (R1-4), 1 mid (R5-8), 2 summit (R9)
  if (weather === 'STORM') cost += 1;
  if (weather === 'WHITEOUT') cost += game.gear.lantern ? 0 : 1;
  if (weather === 'WIND' && regionIdx >= 6) cost += 1;
  if (game.gear.mask) cost = Math.ceil(cost / 2);
  return cost;
}

function drainO2(game, amount, why) {
  game.o2 -= amount;
  if (game.o2 <= 0) {
    game.o2 = 0;
    die(game, `Your oxygen ran out ${why}. The mountain keeps what it catches.`);
  }
}

function hurt(game, amount, why) {
  game.hp -= amount;
  if (game.hp <= 0) { game.hp = 0; die(game, why); }
}

function die(game, text) {
  if (game.outcome) return;
  game.outcome = { win: false, title: 'THE MOUNTAIN KEEPS YOU', text };
  game.phase = 'over';
}

function win(game) {
  game.outcome = {
    win: true, title: 'YOU ANSWERED THE CALL',
    text: `${game.quest.done.split('.')[0]} — and you brought it home through the changed pass.`,
  };
  game.phase = 'over';
}

// The pass changes for the journey home.
function changePass(game) {
  game.phase = 'return';
  for (const r of game.regions) {
    r.changed = true;
    // Avalanche seals the old trail row in three regions; a fresh gap opens elsewhere.
    if ([1, 4, 6].includes(r.idx)) {
      const ax = r.idx === 4 ? 7 : 8 + r.idx; // never adjacent to the crevasse gate column
      for (let yy = 1; yy < H - 1; yy++) if (r.grid[yy][ax] === '.') r.grid[yy][ax] = 'A';
      const gapY = 1 + ((r.idx * 5 + game.seed) % (H - 2));
      r.grid[gapY][ax] = '.';
      if (r.grid[gapY][ax - 1] === 'A') r.grid[gapY][ax - 1] = '.';
      if (r.grid[gapY][ax + 1] === 'A') r.grid[gapY][ax + 1] = '.';
      r.avalanche = { x: ax, gapY };
    }
    // The crevasse bridge is gone: only the rope crossing remains (gate tile stays).
    if (r.idx === 4 && r.gate) r.bridgeGone = true;
    // Beasts move down to hunt the return trail.
    if (r.beast && r.beast.hp > 0) {
      r.grid[r.beast.y][r.beast.x] = '.';
      r.beast.x = Math.max(2, r.beast.x - 6);
      r.grid[r.beast.y][r.beast.x] = 'b';
    }
  }
  say(game, 'THE PASS HAS CHANGED: avalanches seal the old trail (A), the bridge is gone, the storm front shifted. Get home to region 1, exit west.');
}

function completeQuest(game) {
  say(game, game.quest.done);
  changePass(game);
}

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
               nw: [-1, -1], ne: [1, -1], sw: [-1, 1], se: [1, 1] };

// One player action. Returns true if a turn was spent.
export function act(game, action) {
  if (game.phase === 'over') return false;
  if (game.encounter) return resolveEncounter(game, action);
  const region = game.regions[game.region];
  const weather = weatherAt(game, game.region, game.turn);

  if (action === 'shelter') {
    game.turn++; game.stats.shelters++;
    const onCamp = region.camp && game.x === region.camp.x && game.y === region.camp.y;
    if (onCamp) { game.o2 = game.o2Max; game.hp = Math.min(game.hpMax, game.hp + 4); say(game, 'Camp: bottles refilled, wounds dressed (+4 HP). O2 full.'); }
    else {
      drainO2(game, Math.max(0, Math.floor(game.region / 3) - (game.gear.mask ? 1 : 0)), 'while sheltering');
      say(game, `You shelter and watch the sky. ${weather} — window ${windowInfo(game, game.region, game.turn).open ? 'OPEN' : 'SHUT'}.`);
    }
    beastStep(game);
    return true;
  }
  if (action === 'wait') {
    game.turn++;
    drainO2(game, o2Cost(game, game.region, weather), 'standing in thin air');
    beastStep(game);
    return true;
  }

  const dir = DIRS[action];
  if (!dir) return false;
  const nx = game.x + dir[0], ny = game.y + dir[1];
  if (nx < 0 || ny < 0 || nx >= W || ny >= H) return false;
  const tile = region.grid[ny][nx];

  // Exits between regions.
  if (tile === '<' || tile === '>') {
    if (tile === '<' && game.region === 0) {
      if (game.phase === 'return') { game.turn++; win(game); return true; }
      say(game, 'Home is that way — but the quest is up. The mountain is calling.');
      return false;
    }
    const next = game.region + (tile === '>' ? 1 : -1);
    game.region = next;
    const dest = game.regions[next];
    game.x = tile === '>' ? 1 : W - 2;
    game.y = tile === '>' ? dest.westY : dest.eastY;
    game.turn++;
    drainO2(game, o2Cost(game, next, weatherAt(game, next, game.turn)), 'on the climb');
    say(game, `Region ${next + 1}/9 — ${dest.name}, ${dest.altitude} m. Weather: ${weatherAt(game, next, game.turn)}.`);
    if (dest.changed && game.phase === 'return') say(game, 'This region has changed since you climbed it. Old trail sealed — find the gap.');
    return true;
  }

  if (tile === '#' || tile === '^' || tile === '♣') { say(game, 'Rock and pine block the way.'); return false; }
  if (tile === 'A') { say(game, 'Avalanche debris (A) seals the old trail. Find the new gap.'); return false; }
  if (tile === 'I' || tile === 'C') {
    const need = tile === 'I' ? 'crampons' : 'rope';
    const isGate = region.gate && region.gate.x === nx && region.gate.y === ny;
    if (!isGate) { say(game, tile === 'I' ? 'A sheer ice wall. Only one pitch is climbable — find it.' : 'The crevasse yawns. Only one crossing holds — find it.'); return false; }
    if (!game.gear[need]) {
      say(game, `GEAR GATE: you need the ${need.toUpperCase()} to cross ${tile === 'I' ? 'the ice wall' : 'the crevasse'}. It waits in region ${GEAR.find(g => g.id === need).region + 1}.`);
      return false;
    }
    say(game, `Your ${need} bite in — you cross ${tile === 'I' ? 'the ice wall' : 'the crevasse'}.`);
  }
  if (tile === 'b') { startEncounter(game, region); return true; }

  // Ordinary step.
  game.x = nx; game.y = ny; game.turn++;
  let cost = o2Cost(game, game.region, weather);
  if (tile === '~') cost += 1;
  if (weather === 'STORM' || weather === 'WHITEOUT') game.stats.stormTurns++;
  drainO2(game, cost, `at ${region.altitude} m in ${weather.toLowerCase()}`);
  if (game.phase === 'over') return true;
  if ((weather === 'STORM') && game._rng() < 0.06) {
    hurt(game, 2, 'A storm gust threw you onto the rocks, and the cold finished it.');
    if (game.phase !== 'over') say(game, 'Storm gust! You are thrown down (-2 HP). Pushing in a storm is a bet.');
  }

  // Pickups.
  const gear = GEAR.find((g) => g.glyph === tile && g.region === game.region);
  if (gear && !game.gear[gear.id]) {
    game.gear[gear.id] = true;
    region.grid[ny][nx] = '.';
    say(game, `GEAR: ${gear.name} — opens ${gear.opens}.`);
  }
  if (tile === 'o') {
    region.grid[ny][nx] = '.';
    game.o2 = Math.min(game.o2Max, game.o2 + 55);
    game.stats.bottles++;
    say(game, 'O2 cache: +55 oxygen. Bottles are scarce — spend them like luck.');
  }
  if (tile === '⌂') say(game, 'Camp (⌂). Press H to shelter and refill O2 and shelter.');
  if (region.objective && nx === region.objective.x && ny === region.objective.y && game.phase === 'climb') {
    completeQuest(game);
  }
  beastStep(game);
  return true;
}

function beastStep(game) {
  if (game.phase === 'over' || game.encounter) return;
  const region = game.regions[game.region];
  const b = region.beast;
  if (!b || b.hp <= 0) return;
  const dist = Math.abs(b.x - game.x) + Math.abs(b.y - game.y);
  if (dist === 1) { startEncounter(game, region); return; }
  if (dist <= 6) {
    const dx = Math.sign(game.x - b.x), dy = Math.sign(game.y - b.y);
    const nx = b.x + dx, ny = b.y + dy;
    const t = region.grid[ny] && region.grid[ny][nx];
    if (t === '.' || t === '~') {
      region.grid[b.y][b.x] = '.';
      b.x = nx; b.y = ny;
      region.grid[b.y][b.x] = 'b';
      if (Math.abs(b.x - game.x) + Math.abs(b.y - game.y) === 1) startEncounter(game, region);
    }
  }
}

function startEncounter(game, region) {
  const weather = weatherAt(game, game.region, game.turn);
  const info = windowInfo(game, game.region, game.turn);
  game.encounter = { region: game.region, weather, windowOpen: info.open, turnsLeft: info.turnsLeft };
  say(game, `ENCOUNTER: a pass-beast blocks the trail in ${weather}. Choose: 1 PUSH, 2 FIGHT, 3 RETREAT.`);
}

// Encounter choices are the push-your-luck decision made explicit.
function resolveEncounter(game, action) {
  const region = game.regions[game.region];
  const b = region.beast;
  const weather = weatherAt(game, game.region, game.turn);
  if (action === 'push') {
    game.turn++; game.stats.pushes++;
    const cost = 6 + o2Cost(game, game.region, weather);
    drainO2(game, cost, 'sprinting past the beast');
    if (game.phase === 'over') { game.encounter = null; return true; }
    if (game._rng() < (weather === 'STORM' || weather === 'WHITEOUT' ? 0.4 : 0.2)) {
      hurt(game, 2, 'The beast caught you as you pushed past, and the thin air did the rest.');
      if (game.phase !== 'over') say(game, `PUSH: you spend ${cost} O2 and take claws (-2 HP), but you are past.`);
    } else say(game, `PUSH: ${cost} O2 spent, clean past the beast. The window ${windowInfo(game, game.region, game.turn).open ? 'is still open' : 'has shut'}.`);
    if (b) { region.grid[b.y][b.x] = '.'; b.hp = 0; }
    game.encounter = null;
    return true;
  }
  if (action === 'fight') {
    game.turn++; game.stats.fights++;
    drainO2(game, 3 + o2Cost(game, game.region, weather), 'fighting in thin air');
    const dmg = 2 + Math.floor(game._rng() * 4);
    if (b) b.hp -= dmg;
    if (b && b.hp <= 0) {
      region.grid[b.y][b.x] = '.';
      say(game, `FIGHT: your ice axe lands (${dmg}). The beast flees. Trail clear.`);
      game.encounter = null;
    } else {
      hurt(game, 2, 'The beast mauled you, and nobody heard it over the wind.');
      if (game.phase !== 'over') say(game, `FIGHT: you hit for ${dmg}, it claws back (-2 HP). It still blocks the trail — 1 PUSH, 2 FIGHT, 3 RETREAT.`);
      if (game.phase === 'over') game.encounter = null;
    }
    return true;
  }
  if (action === 'retreat') {
    game.turn++; game.stats.shelters++;
    game.x = 1; game.y = region.westY;
    drainO2(game, o2Cost(game, game.region, weather), 'retreating down-trail');
    say(game, 'RETREAT: you drop back to the region entrance and shelter. The beast keeps the trail — for now.');
    game.encounter = null;
    return true;
  }
  return false;
}

// Deterministic screenshot presets: real engine states, reached by playing/teleporting
// through the same rules (used by ?shot=... in the page, and by Node tests).
export function shotState(kind, seed = 42) {
  const game = newGame(seed);
  if (kind === 'start') return game;
  // Give the climber the early gear and stand them mid-pass for the other shots.
  game.gear.crampons = true; game.gear.rope = true; game.gear.lantern = true;
  if (kind === 'encounter') {
    game.region = 5; // Wind Col, beast country
    const r = game.regions[5];
    if (!r.beast) r.beast = { x: 15, y: 7, hp: 6 };
    r.grid[r.beast.y][r.beast.x] = 'b';
    game.x = r.beast.x - 1; game.y = r.beast.y;
    game.turn = 37; game.o2 = 58; game.hp = 16;
    startEncounter(game, r);
    return game;
  }
  if (kind === 'return' || kind === 'end') {
    game.gear.mask = true;
    game.region = 8;
    game.x = game.regions[8].objective.x; game.y = game.regions[8].objective.y;
    game.turn = 96; game.o2 = 44; game.hp = 14;
    completeQuest(game);
    if (kind === 'return') {
      game.region = 6; // Whiteout Shoulder, avalanche-sealed
      game.x = 3; game.y = game.regions[6].westY;
      game.turn = 112; game.o2 = 39;
      say(game, 'RETURN: avalanche (A) seals the old trail here. The gap is elsewhere — and the storm front has shifted.');
      return game;
    }
    // end: walked home through the changed pass
    game.region = 0; game.x = 1; game.y = game.regions[0].westY;
    game.turn = 141; game.o2 = 23; game.hp = 11;
    game.stats = { pushes: 3, shelters: 5, bottles: 4, fights: 2, stormTurns: 9 };
    win(game);
    return game;
  }
  return game;
}
