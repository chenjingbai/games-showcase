// VEINCUT main: wires the engine to the table, keyboard and mouse.
// Also hosts the title-screen demo bot and the screenshot staging states
// (?shot=title|table|win|loss), which play real engine moves on a fixed seed.

import {
  bestOffer, borrow, botStep, buyStone, carveStone, closeNight, cutStone, dueTonight, makeRng, newGame,
  playCard, redrawHand, sellStone, startRun, takeReward, levelUp, chooseVisitor,
} from './engine.js';
import { renderEnd, renderHelp, renderMarket, renderReward, renderTitle, renderVisitor } from './render.js';
import { isMuted, setMuted, sfx } from './audio.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const ALBUM_KEY = 'jade-cut-album-v1';
function loadAlbum() {
  try { return JSON.parse(localStorage.getItem(ALBUM_KEY) || '[]'); } catch { return []; }
}
function saveAlbum() {
  if (!state.albumDirty) return;
  try { localStorage.setItem(ALBUM_KEY, JSON.stringify(state.album.owned)); } catch { /* private mode */ }
  state.albumDirty = false;
}
let state = newGame(params.get('seed') ? Number(params.get('seed')) : (Math.random() * 1e9) | 0, loadAlbum());
let showHelp = false;
let lang = 'en';
try { lang = localStorage.getItem('jade-cut-lang') || 'en'; } catch { lang = 'en'; }
let demoTimer = null;
let confirmRestart = false;

// --- autosave: every step, so leaving never loses the run -------------------
// Whole state to localStorage (rng as its counter); title offers Continue
// with night / cash / tonight's due. Win or loss clears the save.
const SAVE_KEY = 'jade-cut-save-v1';
const staging = !!params.get('shot');
function saveGame() {
  if (staging || demoTimer || state.demo) return; // demo runs never touch the player's save
  try {
    if (state.screen === 'win' || state.screen === 'loss') { localStorage.removeItem(SAVE_KEY); return; }
    if (!['market', 'visitor', 'reward'].includes(state.screen)) return;
    const { rng, ...rest } = state;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, savedAt: Date.now(), rngState: rng.state ? rng.state() : null, state: rest }));
  } catch { /* storage full or private mode: play on without a save */ }
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    const s = data && data.state;
    if (!s || !['market', 'visitor', 'reward'].includes(s.screen)) return null;
    if (!Number.isFinite(s.night) || !Number.isFinite(s.cash)) return null;
    return data;
  } catch { return null; }
}
function saveInfo() {
  if (staging) return null;
  const data = loadSave();
  if (!data) return null;
  const s = data.state;
  return { night: s.night, cash: s.cash, due: dueTonight({ ...s, tools: s.tools || [], extraDue: s.extraDue || 0 }) };
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch {} }
addEventListener('beforeunload', saveGame);

function draw() {
  document.body.dataset.lang = lang;
  let html;
  saveAlbum();
  saveGame();
  if (showHelp) html = renderHelp(state, isMuted(), lang);
  else if (state.screen === 'title') html = renderTitle(state, isMuted(), lang, saveInfo(), confirmRestart);
  else if (state.screen === 'visitor') html = renderVisitor(state, isMuted(), lang);
  else if (state.screen === 'reward') html = renderReward(state, isMuted(), lang);
  else if (state.screen === 'win' || state.screen === 'loss') html = renderEnd(state, isMuted(), lang);
  else html = renderMarket(state, isMuted(), lang);
  app.innerHTML = html;
  previewBase = null; capturePreviewBase();
}

function stopDemo() {
  if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }
}

function startDemo() {
  stopDemo();
  state = newGame(20261218, state.album.owned);
  state.demo = true;
  startRun(state);
  state.banner = { kind: 'night', text: '👀 Demo: a stall-keeper plays. Press any key or click to take over.' };
  draw();
  demoTimer = setInterval(() => {
    if (!['market','reward','visitor'].includes(state.screen)) { stopDemo(); draw(); return; }
    botStep(state);
    draw();
  }, 1100);
}

let awakening = false;
function act(action, id) {
  const before = state.screen;
  switch (action) {
    case 'continue': {
      const data = loadSave();
      if (data) {
        stopDemo(); confirmRestart = false;
        state = data.state;
        state.rng = makeRng(state.seed || 1);
        if (data.rngState != null) state.rng.restore(data.rngState);
        sfx.bell();
      }
      break;
    }
    case 'restart': {
      if (loadSave() && !confirmRestart) { confirmRestart = true; sfx.click(); break; }
      confirmRestart = false; clearSave();
      act('start'); return;
    }
    case 'start': {
      if (state.screen === 'title' && loadSave() && !confirmRestart) { confirmRestart = true; sfx.click(); break; }
      confirmRestart = false; clearSave();
      // Title start: the plain stone bursts into its rarest form first,
      // a taste of what almost never comes out of a cut, then market opens.
      const stage = document.querySelector('.hero-stage');
      if (state.screen === 'title' && stage && !awakening) {
        awakening = true;
        stage.classList.add('awakened', 'burst');
        sfx.bell();
        setTimeout(() => {
          awakening = false;
          stopDemo(); state = newGame((Math.random() * 1e9) | 0, state.album.owned); startRun(state); draw();
        }, 780);
        return;
      }
      stopDemo(); state = newGame((Math.random() * 1e9) | 0, state.album.owned); startRun(state); sfx.bell(); break;
    }
    case 'title': stopDemo(); state = newGame((Math.random() * 1e9) | 0, state.album.owned); break;
    case 'demo': startDemo(); return;
    case 'help': showHelp = true; break;
    case 'lang': lang = lang === 'zh' ? 'en' : 'zh'; try { localStorage.setItem('jade-cut-lang', lang); } catch {} break;
    case 'redraw': if (redrawHand(state)) sfx.card(); break;
    case 'back': showHelp = false; break;
    case 'mute': setMuted(!isMuted()); break;
    case 'buy': if (buyStone(state, Number(id))) sfx.buy(); else sfx.click(); break;
    case 'card': if (playCard(state, Number(id))) sfx.card(); else sfx.click(); break;
    case 'cut': {
      const crackedBefore = state.stone && state.stone.cracked;
      if (cutStone(state, id)) {
        sfx.saw(state.stone ? state.stone.cutLevel : 1);
        if (state.stone && state.stone.cracked && !crackedBefore) setTimeout(() => sfx.crack(), 380);
      } else sfx.click();
      break;
    }
    case 'carve': if (carveStone(state, id)) sfx.saw(3); else sfx.click(); break;
    case 'sell': if (sellStone(state, id)) sfx.coin(); else sfx.click(); break;
    case 'sell-best': if (sellStone(state)) sfx.coin(); else sfx.click(); break;
    case 'levelup': if (levelUp(state)) sfx.bell(); else sfx.click(); break;
    case 'borrow': if (borrow(state)) sfx.bell(); else sfx.click(); break;
    case 'close': closeNight(state); sfx.bell(); break;
    case 'reward': if (takeReward(state, Number(id))) sfx.coin(); break;
    case 'visitor': if (chooseVisitor(state, Number(id))) sfx.coin(); else sfx.click(); break;
    case 'visitor-refuse': chooseVisitor(state, -1); sfx.click(); break;
    default: break;
  }
  if (state.screen === 'win' && before !== 'win') sfx.win();
  if (state.screen === 'loss' && before !== 'loss') sfx.loss();
  if (state.banner && state.banner.kind === 'leave') sfx.leave();
  draw();
}

app.addEventListener('click', (event) => {
  const hero = event.target.closest('.hero-stage');
  if (hero && state.screen === 'title') { hero.classList.toggle('awakened'); return; }
  const btn = event.target.closest('[data-action]');
  if (demoTimer && (!btn || btn.dataset.action !== 'demo')) { stopDemo(); delete state.demo; }
  if (!btn || btn.disabled) return;
  act(btn.dataset.action, btn.dataset.id);
});


// Hover / focus preview: cards and cut depths stretch the odds band and
// move the EV number before anything is committed. Leaving restores them.
let previewBase = null;
function capturePreviewBase() {
  const band = document.querySelector('.outcome-band');
  const ev = document.querySelector('.ev-line');
  if (!band || !ev) { previewBase = null; return; }
  previewBase = {
    cells: [...band.querySelectorAll('.oc b')].map((b) => b.textContent),
    segs: [...band.querySelectorAll('.oc-seg')].map((i) => i.style.width),
    ev: ev.innerHTML, evClass: ev.className,
  };
}
function showPreview(el) {
  if (!el || !el.dataset.previewOdds) return;
  if (!previewBase) capturePreviewBase();
  const band = document.querySelector('.outcome-band');
  const ev = document.querySelector('.ev-line');
  if (!band || !ev || !previewBase) return;
  const odds = JSON.parse(el.dataset.previewOdds);
  const order = ['great', 'success', 'hold', 'fail', 'destroy'];
  band.querySelectorAll('.oc b').forEach((b, i) => { b.textContent = odds[order[i]] + '%'; });
  band.querySelectorAll('.oc-seg').forEach((seg, i) => { seg.style.width = odds[order[i]] + '%'; });
  band.classList.add('previewing');
  const pct = Number(el.dataset.previewPct);
  ev.className = 'ev-line previewing ' + (pct >= 10 ? 'ev-good' : pct >= -5 ? 'ev-flat' : 'ev-bad');
  ev.querySelector('.ev-num').textContent = Number(el.dataset.previewEv).toLocaleString('en-US');
  ev.querySelector('.ev-pct').textContent = '(' + (pct >= 0 ? '+' : '') + pct + '%)';
}
function clearPreview() {
  const band = document.querySelector('.outcome-band');
  const ev = document.querySelector('.ev-line');
  if (!band || !ev || !previewBase) return;
  band.querySelectorAll('.oc b').forEach((b, i) => { b.textContent = previewBase.cells[i]; });
  band.querySelectorAll('.oc-seg').forEach((seg, i) => { seg.style.width = previewBase.segs[i]; });
  band.classList.remove('previewing');
  ev.innerHTML = previewBase.ev;
  ev.className = previewBase.evClass;
}
app.addEventListener('mouseover', (event) => {
  const el = event.target.closest('[data-preview-odds]');
  if (el) showPreview(el);
});
app.addEventListener('mouseout', (event) => {
  if (event.target.closest('[data-preview-odds]')) clearPreview();
});
app.addEventListener('focusin', (event) => showPreview(event.target.closest('[data-preview-odds]')));
app.addEventListener('focusout', () => clearPreview());

document.addEventListener('keydown', (event) => {
  if (demoTimer) { stopDemo(); delete state.demo; draw(); return; }
  const key = event.key.toLowerCase();
  if (key === 'h') { showHelp = !showHelp; draw(); return; }
  if (key === 'm') { setMuted(!isMuted()); draw(); return; }
  if (showHelp) { if (key === 'escape' || key === 'enter') { showHelp = false; draw(); } return; }
  if (state.screen === 'title' && (key === 'enter' || key === ' ')) { act(loadSave() ? 'continue' : 'start'); return; }
  if (state.screen === 'visitor') {
    if (key === '0' || key === 'escape') { act('visitor-refuse'); return; }
    const i = Number(key) - 1;
    if (i >= 0 && i < state.visitorOffers.length) act('visitor', i);
    return;
  }
  if (state.screen === 'reward') {
    const i = Number(key) - 1;
    if (i >= 0 && i < state.rewardChoices.length) act('reward', i);
    return;
  }
  if (state.screen !== 'market') {
    if (key === 'enter') act('start');
    return;
  }
  const cardIndex = Number(key) - 1;
  if (cardIndex >= 0 && cardIndex < state.hand.length) { act('card', cardIndex); return; }
  if (key === 'b' && !state.stone) {
    const i = state.stones.findIndex((st) => state.cash >= st.asking);
    if (i >= 0) act('buy', i);
  } else if (key === 'c') act('cut', 'slice');
  else if (key === 's') act('sell-best');
  else if (key === 'l') act('borrow');
  else if (key === 'enter') act('close');
});

// --- screenshot staging: real engine moves on a fixed seed -------------------
// table: buy the best-looking stone, torch it, rub a window, slice it open.
// win/loss: the same bot plays a whole run on seeds where it wins / falls.
const shot = params.get('shot');
if (shot === 'title') {
  state = newGame(7);
  draw();
  // Cover frame: half dull grey crust, half brightest glory, as shipped.
} else if (shot === 'visitor') {
  state = newGame(Number(params.get('seed') || 17));
  startRun(state);
  closeNight(state); // paid night 1 -> Madame Gu knocks with gifts
  draw();
} else if (shot === 'table' || shot === 'carve' || shot === 'win' || shot === 'loss') {
  stageFromSeed(shot);
} else {
  draw();
}

function stageFromSeed(kind) {
  if (kind === 'carve') {
    // Workshop frame: a flawed cut stone carved around its flaw.
    state = newGame(Number(params.get('seed') || 45));
    startRun(state);
    const best = state.stones
      .map((st, i) => ({ st, i }))
      .sort((a, b) => b.st.shellScore - a.st.shellScore)[0];
    buyStone(state, best.i);
    const torch = state.hand.indexOf('torch');
    if (torch >= 0) playCard(state, torch);
    cutStone(state, 'slice');
    cutStone(state, 'slice');
    carveStone(state, 'wire');
    state.banner = {
      kind: 'cut',
      text: bestOffer(state)
        ? `🔨 Every part used — bangle, beads, pendant, offcuts. Best bid ${bestOffer(state).offer.toLocaleString('en-US')} taels.`
        : '🔨 The workshop has spoken.',
    };
    draw();
    return;
  }
  if (kind === 'table') {
    state = newGame(Number(params.get('seed') || 163));
    startRun(state);
    const best = state.stones
      .map((st, i) => ({ st, i }))
      .sort((a, b) => b.st.shellScore - a.st.shellScore)[0];
    buyStone(state, best.i);
    const torch = state.hand.indexOf('torch');
    if (torch >= 0) playCard(state, torch);
    const rub = state.hand.indexOf('window-rub');
    if (rub >= 0) playCard(state, rub);
    cutStone(state, 'shave');
    state.banner = {
      kind: 'cut',
      text: bestOffer(state)
        ? `🎲 Five printed odds, priced: best bid ${bestOffer(state).offer.toLocaleString('en-US')} taels. Cut again, carve it, or take the money?`
        : '🪚 The slice is open. The room goes quiet.',
    };
    draw();
    return;
  }
  // win / loss: let the demo bot play a full run on a chosen seed.
  state = newGame(Number(params.get('seed') || (kind === 'win' ? 99 : 23)));
  startRun(state);
  let guard = 0;
  while (['market','reward','visitor'].includes(state.screen) && guard++ < 3000) botStep(state);
  draw();
}
