// Page wiring for WHEN THE MOUNTAIN CALLS. All rules live in engine.js (pure, testable);
// this file only renders the ASCII pass + panels and forwards keys / clicks.
import { GEAR, WEATHER_ICON, act, clueFor, newGame, o2Cost, shotState, weatherAt, windowInfo } from './engine.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 42;
const shot = params.get('shot');
let game = shot ? shotState(shot, seed) : newGame(seed);

const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const TILE_CLASS = {
  '#': 't-wall', '.': 't-floor', '~': 't-snow', '^': 't-rock', '♣': 't-pine',
  '<': 't-exit', '>': 't-exit', I: 't-gate', C: 't-gate', o: 't-o2', '⌂': 't-camp',
  b: 't-beast', B: 't-obj', '*': 't-obj', '§': 't-obj', A: 't-aval',
  c: 't-gear', r: 't-gear', L: 't-gear', M: 't-gear',
};

function renderMap() {
  const region = game.regions[game.region];
  const rows = region.grid.map((row, y) => row.map((tile, x) => {
    if (x === game.x && y === game.y) return '<span class="t-player">@</span>';
    return `<span class="${TILE_CLASS[tile] || 't-floor'}">${esc(tile)}</span>`;
  }).join(''));
  $('map').innerHTML = rows.join('\n');
  $('legend').innerHTML =
    '<b>@</b> you &nbsp;<b>&lt; &gt;</b> exits (down/up) &nbsp;<b>I</b> ice wall &nbsp;<b>C</b> crevasse &nbsp;' +
    '<b>o</b> O2 cache &nbsp;<b>⌂</b> camp &nbsp;<b>b</b> pass-beast &nbsp;<b>A</b> avalanche &nbsp;' +
    '<b>c r L M</b> gear &nbsp;<b>~</b> deep snow &nbsp;<b>^ ♣</b> rock/pine';
}

function renderPanels() {
  const region = game.regions[game.region];
  const phase = game.phase === 'climb' ? 'CLIMB' : game.phase === 'return' ? 'RETURN — PASS CHANGED' : 'RUN OVER';
  $('seedline').innerHTML = `SEED <b>${game.seed}</b> · TURN <b>${game.turn}</b> · <b>${phase}</b>`;
  $('regionline').innerHTML =
    `REGION ${game.region + 1}/9 — ${esc(region.name)} <span class="alt">${region.altitude} m</span>`;
  $('quest').innerHTML = game.phase === 'return'
    ? `Quest done. <b>GET HOME</b>: back through the changed pass to region 1, exit west (&lt;).`
    : `Quest: <b>${esc(game.quest.verb)}</b> — ${esc(game.quest.noun)} waits in region 9. Then come back down.`;
  $('clue').textContent = clueFor(game);
  $('gear').innerHTML = GEAR.map((g) => {
    const have = game.gear[g.id];
    return `<div><span class="${have ? 'have' : 'lack'}">${have ? '✔' : '·'} ${g.name} (${g.glyph})</span><br>→ ${esc(g.opens)}</div>`;
  }).join('');
  $('o2fill').style.width = `${(game.o2 / game.o2Max) * 100}%`;
  $('o2num').textContent = `${game.o2}/${game.o2Max}`;
  $('hpfill').style.width = `${(game.hp / game.hpMax) * 100}%`;
  $('hpnum').textContent = `${game.hp}/${game.hpMax}`;

  const cells = [];
  for (let i = 0; i < 8; i++) {
    const w = weatherAt(game, game.region, game.turn + i);
    cells.push(`<div class="fc fc-${w}${i === 0 ? ' now' : ''}"><span class="ic">${WEATHER_ICON[w]}</span>${w}<br>${i === 0 ? 'NOW' : '+' + i}</div>`);
  }
  $('forecast').innerHTML = cells.join('');
  const info = windowInfo(game, game.region, game.turn);
  const cost = o2Cost(game, game.region, info.now);
  $('windowline').innerHTML = info.open
    ? `<span class="open">☀ WEATHER WINDOW OPEN</span> — ${info.now}, closes in ${info.turnsLeft} turn${info.turnsLeft > 1 ? 's' : ''}. Move cost: ${cost} O2/step. Push now!`
    : `<span class="shut">⚡ WINDOW SHUT</span> — ${info.now}, reopens in ${info.turnsLeft} turn${info.turnsLeft > 1 ? 's' : ''}. Move cost: ${cost} O2/step. Shelter (H) or pay.`;

  $('log').innerHTML = game.log.slice(-2).map((l) => `<div>${esc(l)}</div>`).join('');
  $('help').innerHTML =
    '<b>←↑↓→</b>/<b>WASD</b> move (turn-by-turn) · <b>QEZC</b> diagonals · <b>H</b> shelter/refill at camp · ' +
    '<b>.</b> wait · <b>1/2/3</b> encounter choice · <b>N</b> new seed · click a neighbouring tile to step. ' +
    'Death (HP or O2 = 0) ends the run.';
}

function renderOverlay() {
  const overlay = $('overlay'), card = $('card');
  if (game.encounter) {
    const e = game.encounter;
    const cost = 6 + o2Cost(game, game.region, e.weather);
    card.innerHTML =
      `<h2>⚠ ENCOUNTER — PASS-BEAST</h2>` +
      `<p>It blocks the trail in <b>${e.weather}</b>. Weather window: <b>${e.windowOpen ? 'OPEN' : 'SHUT'}</b> ` +
      `(${e.turnsLeft} turns left). You have <b>${game.o2} O2</b> and <b>${game.hp} HP</b>. Choose:</p>` +
      `<div class="choices">` +
      `<b>[1] PUSH</b> past it — spend ${cost} O2, risk claws${e.windowOpen ? '' : ' <span class="warn">(storm: worse odds)</span>'}<br>` +
      `<b>[2] FIGHT</b> — ice axe, 3+ O2, it claws back<br>` +
      `<b>[3] RETREAT</b> — drop to the region entrance, shelter, lose the window</div>`;
    overlay.className = 'show';
    return;
  }
  if (game.outcome) {
    const s = game.stats;
    card.innerHTML =
      `<h2>${game.outcome.win ? '★' : '†'} ${esc(game.outcome.title)}</h2>` +
      `<p>${esc(game.outcome.text)}</p>` +
      `<p>Outcome: <b>${game.outcome.win ? 'QUEST COMPLETE — HOME ALIVE' : 'DEAD ON THE PASS'}</b> · ` +
      `seed ${game.seed} · ${game.turn} turns · O2 left ${game.o2} · HP left ${game.hp}<br>` +
      `Pushes ${s.pushes} · shelters ${s.shelters} · fights ${s.fights} · O2 caches ${s.bottles} · storm turns ${s.stormTurns}</p>` +
      `<div class="choices"><b>[N]</b> new seed, new mountain</div>`;
    overlay.className = 'show';
    return;
  }
  overlay.className = '';
}

function render() { renderMap(); renderPanels(); renderOverlay(); }

const KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', q: 'nw', e: 'ne', z: 'sw', c: 'se',
  '.': 'wait', '1': 'push', '2': 'fight', '3': 'retreat',
};
document.addEventListener('keydown', (ev) => {
  const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (k === 'n') {
    const next = Math.floor(Math.random() * 100000);
    location.search = `?seed=${next}`;
    return;
  }
  const action = k === 'h' ? 'shelter' : KEYS[k];
  if (action) { ev.preventDefault(); act(game, action); render(); }
});

// Mouse: click a neighbouring tile to step toward it.
$('map').addEventListener('click', (ev) => {
  const rect = $('map').getBoundingClientRect();
  const col = Math.floor(((ev.clientX - rect.left) / rect.width) * 26);
  const row = Math.floor(((ev.clientY - rect.top) / rect.height) * 15);
  const dx = Math.sign(col - game.x), dy = Math.sign(row - game.y);
  const name = { '0,-1': 'up', '0,1': 'down', '-1,0': 'left', '1,0': 'right',
                 '-1,-1': 'nw', '1,-1': 'ne', '-1,1': 'sw', '1,1': 'se' }[`${dx},${dy}`];
  if (name) { act(game, name); render(); }
});

render();
