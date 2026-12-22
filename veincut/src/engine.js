// VEINCUT engine: pure game logic, no DOM. The renderer draws this state,
// the demo bot plays it, and the balance simulations run it headless.

import {
  ALBUM, BELLS_PER_NIGHT, BUYERS, BUYER_SALVAGE, CARD_BY_ID, CHAMPION_GOAL,
  DEBT_SCHEDULE, QUARRIES, REWARD_CARDS, SHELL_CLUES, START_CASH, START_DECK,
  TIERS, TOOLS, TOTAL_NIGHTS, albumBonus, difficultyForNight, marketScaleForNight,
  JADE_TYPES, JADE_TYPE_BY_ID, EXPECTED_TYPE_COEF, FLAWS, FLAW_BY_ID, FLAW_FLOOR, FLAW_COMPENSATION,
  MAX_LEVEL, xpForLevel, levelCapForNight, levelUpFee, qualityGrade, schoolOf,
} from './data.js';

// --- small deterministic rng so a seed always deals the same market ---------
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // Autosave hooks: the whole run serialises to localStorage, rng included.
  rng.state = () => a;
  rng.restore = (v) => { a = v | 0; };
  return rng;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const fmt = (n) => Math.round(n).toLocaleString('en-US');

export function newGame(seed = (Math.random() * 1e9) | 0, albumOwned = []) {
  const owned = [...new Set(albumOwned)].filter((id) => ALBUM.some((p) => p.id === id));
  const s = {
    seed, rng: makeRng(seed),
    screen: 'title', // title | market | visitor | reward | win | loss
    night: 1, bells: BELLS_PER_NIGHT, cash: START_CASH + albumBonus(owned.length),
    album: { owned, newly: [] }, albumDirty: false,
    extraDue: 0, borrowsTonight: 0, totalPaid: 0,
    deck: [], hand: [], discard: [], tools: [],
    stones: [], stonePool: [], picksLeft: 2, stone: null, buyers: [], level: 1, xp: 0,
    discountNext: false, saleBonus: 0, lockedFloor: 0, lastSchool: null, schoolChain: 0,
    log: [], banner: null, rewardChoices: [],
    stats: { bought: 0, sold: 0, cuts: 0, carves: 0, cracksHit: 0, bestSale: 0, bestStone: '', nightsSurvived: 0, maxCut: 0, bestPremium: 0, typeCounts: {}, flawCounts: {}, flawDiscountSum: 0, stonesSeen: 0,
      cutOutcomes: { great: 0, success: 0, hold: 0, fail: 0, destroy: 0 },
      carveOutcomes: { great: 0, success: 0, hold: 0, fail: 0, destroy: 0 },
      talkOutcomes: { great: 0, success: 0, hold: 0, fail: 0, destroy: 0 },
      visitor: { seen: 0, bought: 0, refused: 0, gifts: 0, trapBought: 0, trapSpent: 0, doubleWon: 0, doubleLost: 0 } },
    endReason: '', shortBy: 0, redrawUsed: false,
    // Madame Gu, the night broker who knocks after close (see visitorOffers).
    visitorOffers: [], visitorGrudge: 0, visitorShield: 0, visitorLuck: 0,
    doubleBet: false, pickPenaltyNext: false, giftStoneNext: null,
  };
  s.deck = shuffle(s, [...START_DECK]);
  return s;
}

function shuffle(s, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (s.rng() * (i + 1)) | 0;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function log(s, text, kind = '') {
  s.log.unshift({ text, kind });
  s.log = s.log.slice(0, 9);
}

export function dueTonight(s) {
  let due = DEBT_SCHEDULE[s.night - 1] + s.extraDue;
  if (s.tools.includes('strongbox')) due = Math.round(due * 0.94);
  return due;
}

// --- uncut stones: a hidden truth wearing an outside of clues ------------------
function rollTier(s, quarry) {
  // Base odds, nudged by the quarry. brightest green is rare enough to scream about.
  const base = [0.16, 0.34, 0.3, 0.15, 0.05];
  const w = base.map((p, i) => Math.max(0.01, p + quarry.greenBias * (i - 1.6) * 0.35));
  const total = w.reduce((a, b) => a + b, 0);
  let r = s.rng() * total;
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
  return 1;
}

// Flaw chance, fully printed: base + colour bias + quarry crack bias
// + outside-clue correction (a scar/rust clue raises it, pine flowers lower
// it) + quality correction (fine 透亮程度 runs cleaner). Rolled once per flaw
// when the stone is dealt; cuts and looking reveal what was rolled.
export function flawChanceParts(type, quarry, tier, clues) {
  const scar = clues.some((c) => /scar|rust|hollow/.test(c)) ? 6 : 0;
  const pine = clues.some((c) => /pine|green belt/.test(c)) ? -4 : 0;
  return [
    { en: 'colour bias', zh: '种类修正', v: type.flawBias },
    { en: 'source cracks', zh: '产地裂纹', v: Math.round(quarry.crackBias * 30) },
    { en: 'outside clue', zh: '外面线索', v: scar + pine },
    { en: 'clarity', zh: '透亮程度', v: (2 - tier) * 2 },
  ];
}
export function flawChance(flaw, type, quarry, tier, clues) {
  const parts = flawChanceParts(type, quarry, tier, clues);
  return { parts, total: clamp(flaw.base + parts.reduce((a, x) => a + x.v, 0), 1, 85) };
}
export function flawFactor(flaws) {
  return Math.max(FLAW_FLOOR, flaws.reduce((a, id) => a * (1 - FLAW_BY_ID[id].discount), 1));
}
export function unlockedTypes(s) {
  return JADE_TYPES.filter((ty) => ty.unlock <= (s.level || 1));
}
export function lockedTypes(s) {
  return JADE_TYPES.filter((ty) => ty.unlock > (s.level || 1));
}
function rollType(s) {
  const pool = unlockedTypes(s);
  const total = pool.reduce((a, ty) => a + ty.weight, 0);
  let r = s.rng() * total;
  for (const ty of pool) { r -= ty.weight; if (r <= 0) return ty; }
  return pool[0];
}
export function gainXp(s, n, why) {
  s.xp = (s.xp || 0) + n;
  if (why) log(s, `+${n} XP (${why}) — level ${s.level}, ${s.xp}/${s.level >= MAX_LEVEL ? 'MAX' : xpForLevel(s.level)} XP.`);
}
export function levelUpTerms(s) {
  const cap = levelCapForNight(s.night);
  return { level: s.level, xp: s.xp, xpNeed: s.level >= MAX_LEVEL ? 0 : xpForLevel(s.level),
           fee: s.level >= MAX_LEVEL ? 0 : levelUpFee(s.level, s.night), cap,
           nextTypes: JADE_TYPES.filter((ty) => ty.unlock === s.level + 1) };
}
export function levelUp(s) {
  const t = levelUpTerms(s);
  if (s.level >= MAX_LEVEL) { s.banner = { kind:'warn', text:'Master level reached — every colour is open.' }; return false; }
  if (s.level >= t.cap) { s.banner = { kind:'warn', text:`Night ${s.night} caps mastery at level ${t.cap}. Survive more nights.` }; return false; }
  if (s.xp < t.xpNeed) { s.banner = { kind:'warn', text:`Need ${t.xpNeed} XP to level up (have ${s.xp}). Cut, carve and sell to learn.` }; return false; }
  if (s.cash < t.fee) { s.banner = { kind:'warn', text:`Level-up fee is ${fmt(t.fee)} taels — not enough in sleeve.` }; return false; }
  s.cash -= t.fee; s.xp -= t.xpNeed; s.level++;
  const names = t.nextTypes.map((ty) => ty.en).join(' + ');
  log(s, `LEVEL UP to ${s.level} for ${fmt(t.fee)} taels. New colours enter the pool: ${names}.`, 'good');
  s.banner = { kind:'cut', text:`⬆ Level ${s.level}! Unlocked ${names} — rarer, grander, dearer stones now appear.` };
  return true;
}

export function makeStone(s, slot) {
  const quarry = QUARRIES[(s.rng() * QUARRIES.length) | 0];
  const tier = rollTier(s, quarry);
  const nightScale = marketScaleForNight(s.night); // market inflates, debt inflates faster
  const shellLuck = 0.75 + s.rng() * 0.7; // how good the outside looks, partly a lie
  const basePrice = (150 + s.rng() * 240) * nightScale;
  const asking = Math.round(basePrice * shellLuck / 5) * 5;
  const colorPct = clamp(Math.round((tier / 4) * 85 + s.rng() * 25 - 6), 2, 98);
  const crack = clamp(0.12 + s.rng() * 0.75 + quarry.crackBias - (tier === 4 ? 0.08 : 0), 0.03, 0.95);
  const heaviness = clamp(0.35 + tier * 0.14 + (s.rng() - 0.5) * 0.25, 0.1, 1);
  const type = rollType(s);
  const askingPriced = Math.round(asking * (0.82 + 0.28 * type.coef) / 5) * 5; // grander colours cost more
  // Clues lean with the truth but the outside lies about a third of the time.
  const clues = [];
  for (let i = 0; i < 3; i++) {
    const truthful = s.rng() < 0.68;
    const good = tier >= 2;
    const pool = s.rng() < 0.22 ? SHELL_CLUES.neutral
      : SHELL_CLUES[(good === truthful) ? 'good' : 'bad'];
    const clue = pool[(s.rng() * pool.length) | 0];
    if (!clues.includes(clue)) clues.push(clue);
  }
  // Variety clue: the outside hints the colour family, lying a third of the time.
  const hintPool = unlockedTypes(s);
  const hintType = s.rng() < 0.68 ? type : hintPool[(s.rng() * hintPool.length) | 0];
  clues.unshift(hintType.clueEn);
  const flaws = FLAWS.filter((f) => s.rng() * 100 < flawChance(f, type, quarry, tier, clues).total).map((f) => f.id);
  // Price truth: colour coefficient (normalised by its expectation so the
  // market stays balanced) times the flaw discount factor.
  const poolCoef = unlockedTypes(s).reduce((a,ty)=>a+ty.weight*ty.coef,0)/unlockedTypes(s).reduce((a,ty)=>a+ty.weight,0);
  const trueValue = Math.round(askingPriced * TIERS[tier].mult * (0.8 + s.rng() * 0.45)
    * (type.coef / poolCoef) * flawFactor(flaws) * FLAW_COMPENSATION);
  if (s.stats) {
    s.stats.stonesSeen++;
    s.stats.typeCounts[type.id] = (s.stats.typeCounts[type.id] || 0) + 1;
    for (const f of flaws) s.stats.flawCounts[f] = (s.stats.flawCounts[f] || 0) + 1;
    s.stats.flawDiscountSum += 1 - flawFactor(flaws);
  }
  return {
    id: `n${s.night}-${slot}-${(s.rng() * 1e6) | 0}`,
    quarry: quarry.name, quarryNote: quarry.note, clues,
    asking: askingPriced, weight: (1.2 + s.rng() * 6.5).toFixed(1),
    shellScore: Math.round(clamp(shellLuck * 55 + colorPct * 0.2, 8, 98)),
    truth: { tier, colorPct, crack, heaviness, trueValue, type: type.id, flaws },
    typeHint: hintType.id,
    revealed: { color: null, tier: null, crackHint: null, heaviness: null, band: null, type: null, flaws: [] },
    info: s.tools.includes('chalk-box') ? 0.14 : 0.04, // how far the estimate has moved to truth
    cutFace: 0, cuts: 0, cutLevel: 0, cracked: false, crackShield: false,
    bidBoost: 0, valueBoost: 1, rumor: false, riskMod: 0, steadyNext: false,
    riskCap: null, traceDiscount: 1, freeNextCard: false, salvageSpot: false,
    shields: 0, stageProgress: 0, carved: null, nextRiskMod: 0, veinMapped: false, talkMult: 1, talkTried: false,
    estimate: askingPriced, peakEstimate: askingPriced, bellsOnStone: 0,
  };
}

// The estimate is the market's belief: it starts at the asking price and
// slides toward the (possibly cracked) truth as information is revealed.
// Five glory stages, but each stage takes several successful small cuts:
// +1 needs 2, +2 and +3 need 3, +4 needs 4, +5 needs 5 (17 cuts total).
// Every small cut nudges value up and rolls the printed crack formula;
// filling a stage jumps the multiplier and the stone turns visibly grander.
export const CUT_LADDER = [1, 1.12, 1.3, 1.55, 1.9, 2.35];
export const MAX_CUT = 5;
export const STAGE_CUTS = [0, 2, 3, 3, 4, 5]; // cuts needed to REACH each stage
export function stageProgress(st) {
  const next = Math.min(MAX_CUT, (st.cutLevel || 0) + 1);
  return { level: st.cutLevel || 0, progress: st.stageProgress || 0,
           needed: st.cutLevel >= MAX_CUT ? 0 : STAGE_CUTS[next], next };
}
// Value multiplier including partial stage progress (geometric steps).
export function valueMult(st) {
  const lvl = st.cutLevel || 0;
  if (lvl >= MAX_CUT) return CUT_LADDER[MAX_CUT];
  const frac = (st.stageProgress || 0) / STAGE_CUTS[lvl + 1];
  return CUT_LADDER[lvl] * Math.pow(CUT_LADDER[lvl + 1] / CUT_LADDER[lvl], frac);
}

export function refreshEstimate(s) {
  const st = s.stone;
  if (!st) return;
  const salvage = 0.3 + Math.min(0.3, (st.cutLevel || 0) * 0.032); // broken bits keep value
  const truthNow = st.truth.trueValue * (st.cracked ? salvage : valueMult(st)) * st.valueBoost;
  const logEst = Math.log(st.asking) + (Math.log(Math.max(20, truthNow)) - Math.log(st.asking)) * clamp(st.info, 0, 1);
  st.estimate = Math.round(Math.exp(logEst));
  st.peakEstimate = Math.max(st.peakEstimate, st.estimate);
  refreshBuyers(s);
}

// --- buyers: the opponent's hand, face up -----------------------------------
function seatBuyers(s) {
  const pool = shuffle(s, [...BUYERS]);
  s.buyers = pool.slice(0, 3).map((b) => ({
    ...b,
    patience: Math.max(2, b.patience - difficultyForNight(s.night).patiencePenalty + (s.tools.includes('tea-set') ? 2 : 0)),
    offer: 0, status: 'waiting',
    mood: 1 - difficultyForNight(s.night).volatility + s.rng() * difficultyForNight(s.night).volatility * 2,
  }));
}


// Buyer taste, printed on the bid card as one love + one hate capsule.
// A hit lights the capsule and moves the real offer by the printed %.
// Only revealed facts count: nobody pays a premium for what they cannot see.
export function buyerPreference(s, b) {
  const st = s.stone;
  if (!st || !b.pref) return { loveHit: false, hateHit: false, delta: 0 };
  const knownType = st.revealed.type || (st.cutFace > 0.6 ? st.truth.type : null);
  const ty = knownType ? JADE_TYPE_BY_ID[knownType] : null;
  const hit = (kind) => {
    switch (kind) {
      case 'violet': return knownType === 'violet' || knownType === 'spring';
      case 'flawed': return st.cracked || (st.revealed.flaws || []).length > 0;
      case 'cracked': return st.cracked || (st.revealed.flaws || []).some((f) => f === 'hairline' || f === 'bigcrack');
      case 'uncut': return st.cutLevel === 0 && st.cutFace <= 0.16;
      case 'deepcut': return st.cutLevel >= 3;
      case 'bright': return (st.revealed.color != null && st.revealed.color >= 68) || knownType === 'imperial' || knownType === 'spring';
      case 'dull': return st.revealed.color != null && st.revealed.color < 35;
      case 'rare': return !!ty && ty.coef >= 1.35;
      case 'heavy': return st.revealed.heaviness != null && st.revealed.heaviness > 0.65;
      case 'light': return st.revealed.heaviness != null && st.revealed.heaviness < 0.32;
      default: return false;
    }
  };
  const loveHit = hit(b.pref.love.kind);
  const hateHit = hit(b.pref.hate.kind);
  return { loveHit, hateHit,
    delta: (loveHit ? b.pref.love.pct : 0) + (hateHit ? b.pref.hate.pct : 0) };
}

export function refreshBuyers(s) {
  const st = s.stone;
  for (const b of s.buyers) {
    if (!st || b.status === 'gone') { b.offer = 0; continue; }
    const greenKnown = st.revealed.color != null ? st.revealed.color / 100 : 0.25;
    const crackKnown = st.revealed.crackHint === 'danger' ? 1 : st.revealed.crackHint === 'some' ? 0.5 : 0.15;
    let factor = 0.94 * b.greed * b.mood
      + st.cutFace * 0.2                       // a cut-open face is certainty, buyers pay for it
      + st.info * 0.05
      + b.greenLove * greenKnown * (st.cutFace > 0 || st.revealed.color != null ? 1 : 0.3)
      + b.gamble * (1 - st.cutFace)            // gamblers pay for the mystery
      - b.crackFear * crackKnown * 0.35
      - (st.cracked ? 0.18 : 0)
      + Math.min(0.3, ((st.cutLevel || 0) + (st.stageProgress || 0) * 0.3) * 0.045) // climbing heats the room
      + (st.salvageSpot && (st.cracked || crackKnown >= 0.5) ? (BUYER_SALVAGE[b.id] || 0) : 0)
      + st.bidBoost
      + buyerPreference(s, b).delta / 100; // printed love/hate capsules
    factor *= st.traceDiscount || 1;
    factor *= Math.pow(0.985, st.bellsOnStone); // hesitation is taxed
    b.offer = Math.max(10, Math.round(st.estimate * factor / 5) * 5);
  }
}

export function bestOffer(s) {
  if (!s.stone) return null;
  let best = null;
  for (const b of s.buyers) {
    if (b.status !== 'gone' && b.offer > 0 && (!best || b.offer > best.offer)) best = b;
  }
  if (s.lockedFloor > 0 && (!best || s.lockedFloor > best.offer)) {
    return { id: 'pledge', name: 'Hedge Pledge', offer: s.lockedFloor, status: 'pledge' };
  }
  if (best) return best;
  // A failed or destroyed cut must never lock the stone on the table.
  // If every named buyer has walked away, the scrap dealer still pays a
  // plain residual price: 35% of the current estimate, cracked or not.
  return {
    id: 'scrap', name: 'Scrap Dealer', status: 'scrap',
    offer: Math.max(10, Math.round(s.stone.estimate * 0.35 / 5) * 5),
  };
}

function wearPatience(s, amount, why) {
  for (const b of s.buyers) {
    if (b.status === 'gone') continue;
    b.patience -= amount;
    if (b.patience <= 0) {
      b.status = 'gone'; b.offer = 0;
      log(s, `${b.name} stands up and leaves. ${b.lines.leave}`, 'bad');
      s.banner = { kind: 'leave', text: `${b.name} withdrew their bid!` };
    }
  }
  if (why) log(s, why);
}

// --- night flow ---------------------------------------------------------------
export function startRun(s) {
  const fresh = newGame(s.seed, s.album ? s.album.owned : []);
  Object.assign(s, fresh);
  s.screen = 'market';
  startNight(s, true);
  const bonus = albumBonus(s.album.owned.length);
  log(s, `Uncle Nine lent you ${START_CASH} taels and a stall${bonus ? `; rumored treasures add ${bonus}` : ''}. Thirty nights: 200 tonight, 5,000 by night 10, 100,000 by night 30. Do not be late.`, 'debt');
  return s;
}

// Light an album piece when a cut or sale proves the quality. One piece per
// stone event, the rarest unowned piece the stone qualifies for.
export function unlockAlbum(s, st, via) {
  const candidates = ALBUM.filter((p) => !s.album.owned.includes(p.id)
    && st.truth.tier >= p.tier && (st.cutLevel || 0) >= p.cut
    && (!p.salvage || st.cracked));
  if (!candidates.length) return null;
  candidates.sort((a, b) => (b.tier - a.tier) || (b.cut - a.cut));
  const piece = candidates[0];
  s.album.owned.push(piece.id);
  s.album.newly.push(piece.id);
  s.albumDirty = true;
  log(s, `✨ A rumored treasure stirs: ${piece.icon} ${piece.name}, revealed by ${via}. The market whispers of grander silhouettes…`, 'good');
  return piece;
}

export function startNight(s, first = false) {
  s.duePaid = false; s.guardUsed = false; s.redCordUsed = false;
  s.redrawUsed = false;
  s.bells = BELLS_PER_NIGHT;
  s.extraDue = 0; s.borrowsTonight = 0;
  s.stone = null; s.lockedFloor = 0; s.saleBonus = 0; s.lastSchool = null; s.schoolChain = 0;
  // A lost double-or-nothing wager shrinks tonight: 3 stones, pick 1.
  const poolSize = s.pickPenaltyNext ? 3 : 5;
  s.picksLeft = s.pickPenaltyNext ? 1 : 2;
  s.pickPenaltyNext = false;
  s.stonePool = Array.from({ length: poolSize }, (_, i) => makeStone(s, i));
  if (s.giftStoneNext) { applyGiftStone(s, s.stonePool[0], s.giftStoneNext); s.giftStoneNext = null; }
  s.stones = s.stonePool;
  seatBuyers(s);
  // Fresh hand each night; the discard pile shuffles back when the deck runs dry.
  s.discard.push(...s.hand); s.hand = [];
  drawCards(s, 5 + (s.tools.includes('brass-lamp') ? 1 : 0));
  if (!first) log(s, `Night ${s.night}. Uncle Nine collects ${fmt(dueTonight(s))} taels at close.`, 'debt');
  const milestone = {
    10: '🦈 Night 10. Uncle Nine: “Five thousand tonight. The first night was two hundred, remember? Interest remembers everything.”',
    20: '🦈 Night 20. Uncle Nine brings two men and a thicker ledger: “You earn more every night. So do I. Faster.”',
    30: '🦈 Night 30. Uncle Nine, almost gentle: “One hundred thousand. Pay it, and the book burns. Miss, and you are the book.”',
  }[s.night];
  if (milestone) { log(s, milestone, 'debt'); s.banner = { kind: 'debt', text: milestone }; }
}

export function redrawHand(s) {
  if (s.screen !== 'market' || s.redrawUsed || !s.hand.length) return false;
  s.redrawUsed = true;
  s.discard.push(...s.hand);
  const n = s.hand.length;
  s.hand = [];
  drawCards(s, n);
  log(s, 'You shuffle the hand away and draw fresh — once a night, free.');
  return true;
}

export function drawCards(s, n) {
  for (let i = 0; i < n; i++) {
    if (!s.deck.length) { s.deck = shuffle(s, s.discard); s.discard = []; }
    if (s.deck.length) s.hand.push(s.deck.pop());
  }
}

function spendBells(s, n) {
  s.bells -= n;
  if (s.stone) s.stone.bellsOnStone += n;
  refreshBuyers(s);
}

export function buyStone(s, index) {
  const st = s.stones[index];
  if (!st || s.stone || s.screen !== 'market') return false;
  const price = st.giftFree ? 0 : Math.round(st.asking * (s.discountNext ? 0.85 : 1));
  if (s.cash < price || s.bells < 1) { s.banner = { kind: 'warn', text: 'Not enough taels — borrow, or pick a cheaper stone.' }; return false; }
  if (s.picksLeft <= 0) { s.banner = { kind:'warn', text:'Two picks used tonight. Close the stall.' }; return false; }
  s.cash -= price; s.discountNext = false;
  st.paid = st.giftPaid != null ? st.giftPaid : price; s.picksLeft--;
  if (s.visitorShield > 0) { st.shields = (st.shields || 0) + s.visitorShield; s.visitorShield = 0; }
  if (s.visitorLuck > 0) { st.riskMod = (st.riskMod || 0) - 0.10 * s.visitorLuck; s.visitorLuck = 0; }
  s.stonePool = s.stonePool.filter((x) => x !== st);
  s.stone = st; s.stones = []; s.lastSchool = null; s.schoolChain = 0;
  s.stats.bought++;
  spendBells(s, 1);
  refreshEstimate(s);
  log(s, `You buy the ${st.quarry} stone for ${fmt(price)} taels. The buyers lean in.`);
  s.banner = { kind: 'buy', text: `${st.quarry} stone on the table — look at it, cut it, or sell the mystery.` };
  return true;
}

// --- looking cards ------------------------------------------------------------
function revealColor(s, exact = false) {
  const st = s.stone;
  const jitter = exact ? 0 : Math.round((s.rng() - 0.5) * 18);
  st.revealed.color = clamp(st.truth.colorPct + jitter, 1, 99);
}
function revealType(s, exact = false) {
  const st = s.stone;
  st.revealed.type = exact ? st.truth.type : (s.rng() < 0.75 ? st.truth.type : st.typeHint);
}
export function revealFlaws(s, upToStage = 99) {
  const st = s.stone;
  const fresh = [];
  for (const id of st.truth.flaws) {
    if (FLAW_BY_ID[id].revealStage <= upToStage && !st.revealed.flaws.includes(id)) {
      st.revealed.flaws.push(id); fresh.push(id);
    }
  }
  return fresh;
}
function revealCrack(s, exact = false) {
  const st = s.stone;
  const c = st.truth.crack + (exact ? 0 : (s.rng() - 0.5) * 0.25);
  st.revealed.crackHint = c > 0.62 ? 'danger' : c > 0.34 ? 'some' : 'clear';
}

export function playCard(s, handIndex) {
  const id = s.hand[handIndex];
  const card = CARD_BY_ID[id];
  if (!card || s.screen !== 'market') return false;
  const needsStone = !['second-opinion', 'bargain-song', 'borrowed-courage', 'patient-wait', 'tea'].includes(id);
  if (needsStone && !s.stone) { s.banner = { kind: 'warn', text: 'Buy a stone first — that card needs something on the table.' }; return false; }
  const leveraged = !!(s.stone && s.stone.freeNextCard && id !== 'offcut-leverage');
  const cost = leveraged ? 0 : card.cost;
  if (s.bells < cost) { s.banner = { kind: 'warn', text: 'Not enough bells left tonight.' }; return false; }
  s.hand.splice(handIndex, 1);
  s.discard.push(id);
  if (leveraged) s.stone.freeNextCard = false;
  spendBells(s, cost);
  const st = s.stone;
  switch (id) {
    case 'torch': revealColor(s); revealType(s); st.info += 0.22; log(s, `Torchlight: about ${st.revealed.color}% green inside.`); break;
    case 'side-light': revealColor(s); revealCrack(s); st.info += 0.26; log(s, `Side light: ${st.revealed.color}% green, crack hint “${st.revealed.crackHint}”.`); break;
    case 'magnifier': revealCrack(s, true); revealFlaws(s, 2); revealType(s); st.revealed.heaviness = st.truth.heaviness; st.info += 0.2; log(s, `Magnifier: crack “${st.revealed.crackHint}”, heaviness ${heavinessWord(st.truth.heaviness)}.`); break;
    case 'master-eye': st.revealed.tier = st.truth.tier; revealColor(s, true); revealType(s, true); revealFlaws(s, 3); st.info += 0.55; log(s, `The old master whispers: “${TIERS[st.truth.tier].name}.”`, 'good'); break;
    case 'final-glance': st.info += 0.45; st.revealed.band = bandWord(s); log(s, `Final glance: this stone feels ${st.revealed.band}.`); break;
    case 'skin-map': st.info += 0.3; revealColor(s); revealCrack(s); log(s, 'Every outside clue is read aloud. The room believes it.'); break;
    case 'splash': st.revealed.heaviness = st.truth.heaviness; revealColor(s); revealType(s); st.info += 0.18; log(s, `Water on outside: heaviness ${heavinessWord(st.truth.heaviness)}, green near ${st.revealed.color}%.`); break;
    case 'ice-shock': revealCrack(s, true); st.riskMod += 0.06; st.info += 0.16; log(s, `Ice shock: hidden crack is “${st.revealed.crackHint}”. Cut risk +6%.`, 'bad'); break;
    case 'polish':
      if (st.cutFace > 0) { st.valueBoost *= 1.18; log(s, 'The polished face glows. Buyers pay +18%.', 'good'); }
      else { st.cutFace = Math.max(st.cutFace, 0.14); revealColor(s); st.info += 0.2; log(s, 'You rub a small window. Green shows through.'); }
      break;
    case 'tea': for (const b of s.buyers) if (b.status !== 'gone') b.patience += 2; if (st) st.bidBoost += 0.04; log(s, 'Tea is poured. The buyers settle in.'); break;
    case 'quiet-corner': {
      const gone = s.buyers.find((b) => b.status === 'gone');
      if (gone) { gone.status = 'waiting'; gone.patience = 2; log(s, `${gone.name} is talked back to the table.`, 'good'); }
      else { const low = s.buyers.filter((b) => b.status !== 'gone').sort((a, b) => a.patience - b.patience)[0]; if (low) low.patience += 3; log(s, 'A quiet word keeps the room patient.'); }
      break;
    }
    case 'patient-wait': s.bells += 2; if (st) st.bidBoost += 0.06; wearPatience(s, 1); log(s, 'You let them sweat. +2 bells, bids heat up.'); break;
    case 'knock': revealCrack(s); st.info += 0.14; log(s, `Knock knock. The ring says crack “${st.revealed.crackHint}”.`); break;
    case 'auction-cry': st.bidBoost += 0.12; wearPatience(s, 1); log(s, '“Do I hear more?” Bids jump +12%.'); break;
    case 'rumor': st.rumor = true; st.bidBoost += 0.18; log(s, 'A rumor of brightest green runs around the market. Bids +18% — while it stays uncut.'); break;
    case 'second-opinion': drawCards(s, 2); log(s, 'A second opinion, and two fresh cards.'); break;
    case 'hedge': { const best = bestOffer(s); s.lockedFloor = best ? best.offer : 0; log(s, `Hedge pledge: ${fmt(s.lockedFloor)} taels is locked as your floor.`, 'good'); break; }
    case 'bargain-song': s.discountNext = true; log(s, 'Your bargain song works: next stone −15%.'); break;
    case 'window-rub': st.cutFace = Math.max(st.cutFace, 0.16); revealColor(s); revealType(s, true); revealFlaws(s, 1); st.info += 0.24; log(s, `A hand-rubbed window shows ${st.revealed.color}% green. No crack risk taken.`); break;
    case 'steady-saw': st.steadyNext = true; log(s, 'Steady saw ready: next cut, half the crack risk.'); break;
    case 'chalk-line': st.riskMod -= 0.1; st.info += 0.12; log(s, 'Chalk line marked. Next cut risk −10%.'); break;
    case 'red-string': st.shields += 1; st.crackShield = true; log(s, `Red string tied: ${st.shields} crack shield(s) on this stone.`); break;
    case 'borrowed-courage': { const amt = Math.round(200 * marketScaleForNight(s.night));
      const repay = Math.round(amt * difficultyForNight(s.night).borrowRate);
      s.cash += amt; s.extraDue += repay;
      log(s, `Borrowed courage: +${fmt(amt)} taels now, +${fmt(repay)} owed tonight. The snowball rolls.`, 'debt'); break; }
    case 'sharp-bargain': s.saleBonus += 0.12; log(s, 'Sharp bargain: this stone sells +12%.'); break;
    case 'lamp-trace': st.riskCap = 17; st.traceDiscount = 0.85; revealCrack(s, true); st.info += 0.15;
      log(s, 'Lamp trace: the vein is mapped. Crack risk capped at 17%, sale discounted 15%.', 'good'); break;
    case 'offcut-leverage': st.freeNextCard = true;
      log(s, st.cuts ? 'Offcut leverage: the fresh face does the work — next card free, extra reveal.' : 'Offcut leverage ready: next card free, extra reveal.'); break;
    case 'connoisseur-eye': st.salvageSpot = true; revealCrack(s); st.info += 0.1;
      log(s, "Connoisseur's eye: the stone workers see beauty in the flaw. Salvage bids rise.", 'good'); break;
    case 'laser-guide': st.nextRiskMod -= 0.15; log(s, 'Laser guide line drawn: next cut crack risk −15% in the formula.', 'good'); break;
    case 'stone-guard': st.shields += 1; log(s, `Stone-guard foil wrapped: ${st.shields} crack shield(s) on this stone.`, 'good'); break;
    case 'vein-map': st.veinMapped = true; revealCrack(s, true); revealFlaws(s, 99); revealType(s, true); st.info += 0.18;
      log(s, `Vein map complete: crack “${st.revealed.crackHint}”, every cut here −8% risk.`, 'good'); break;
    case 'silver-tongue': {
      // Masterful patter as a five-outcome gamble, odds printed on the
      // card and the table: great talks higher, hold shrugs free, fail
      // pays pay-out money, destroy pays double and cools the room.
      const terms = talkTerms(s);
      if (st.talkTried) { log(s, 'The room has heard this patter already. Once per stone.', 'bad'); break; }
      st.talkTried = true;
      const outcome = rollOutcome(s, terms.outcomes);
      s.stats.talkOutcomes[outcome]++;
      const pct = terms.outcomes[outcome];
      if (outcome === 'great' || outcome === 'success') {
        st.talkMult = outcome === 'great' ? terms.greatMult : terms.mult;
        log(s, `Silver tongue ${outcome} (${pct}%): this stone will sell at ×${st.talkMult} price.`, 'good');
        s.banner = { kind: 'sold', quality: outcome === 'great' ? 4 : undefined,
          text: `${outcome === 'great' ? '🌈 GREAT patter' : '👅 Patter lands'} (${pct}%)! Sale price ×${st.talkMult} on this stone.` };
      } else if (outcome === 'hold') {
        log(s, `Silver tongue holds (${pct}%): the room shrugs. No fee, no premium.`, '');
        s.banner = { kind: 'night', text: `＝ Patter holds (${pct}%) — no fee, no premium.` };
      } else {
        const fee = Math.max(Math.round(30 * marketScaleForNight(s.night)), Math.round(st.estimate * terms.feeRate)) * (outcome === 'destroy' ? 2 : 1);
        s.cash -= fee;
        wearPatience(s, outcome === 'destroy' ? 2 : 1);
        log(s, `Silver tongue ${outcome} (${pct}%): pay-out money ${fmt(fee)} taels paid, buyers cool.`, 'bad');
        s.banner = { kind: 'warn', text: `${outcome === 'destroy' ? '💥 Patter destroys' : '👅 Patter flops'} (${pct}%) — pay-out money −${fmt(fee)} taels.` };
      }
      break;
    }
    default: break;
  }
  if (leveraged && st) {
    revealColor(s); revealCrack(s); st.info += 0.18;
    log(s, 'Leveraged reveal: colour and crack shown for free.', 'good');
  }
  // School chain: a second card of the same school back to back triggers
  // its printed bonus once per school per stone. 青鉴皮 sees more, 金稳刀
  // steadies the blade, 紫巧工 lifts value, 朱口技 heats the room.
  {
    const school = schoolOf(id);
    s.schoolChain = school === s.lastSchool ? (s.schoolChain || 1) + 1 : 1;
    s.lastSchool = school;
    if (st && s.schoolChain >= 2) {
      st.chainUsed = st.chainUsed || [];
      if (!st.chainUsed.includes(school)) {
        st.chainUsed.push(school);
        if (school === 'appraise') { st.info += 0.06; log(s, 'Appraise chain: the second look sees more (+info).', 'good'); }
        else if (school === 'steady') { st.riskMod -= 0.03; log(s, 'Steady chain: hands settle, next danger −3%.', 'good'); }
        else if (school === 'craft') { st.valueBoost *= 1.03; log(s, 'Craft chain: the piece is finished finer, value +3%.', 'good'); }
        else { st.bidBoost += 0.04; log(s, 'Patter chain: the room leans in, bids +4%.', 'good'); }
      }
    }
  }
  if (st) refreshEstimate(s);
  drawCards(s, 1);
  maybeAutoClose(s);
  return true;
}

export function heavinessWord(d) { return d > 0.75 ? 'heavy and dense' : d > 0.5 ? 'solid' : d > 0.32 ? 'ordinary' : 'light, worrying'; }
function bandWord(s) {
  const r = s.stone.truth.trueValue / s.stone.asking;
  return r > 2.2 ? 'like a fortune' : r > 1.25 ? 'worth more than you paid' : r > 0.8 ? 'about what you paid' : 'like a mistake';
}

// --- the cut: the heart of the game ---------------------------------------------
export const CUT_DEPTHS = [
  { id: 'shave', name: 'Shave', face: 0.3, risk: 0.55, text: 'a thin face' },
  { id: 'slice', name: 'Slice', face: 0.62, risk: 0.85, text: 'a bold face' },
  { id: 'split', name: 'Split', face: 1.0, risk: 1.2, text: 'the whole truth' },
];

// THE probability formula, fully transparent: the number rolled against is
// exactly the number shown, built from printed parts the player can change.
//   crack% = progress base (next level) + depth + crack hint
//            − what you have seen + card/tool modifiers, steady saw halves,
//            lamp trace caps, clamped 2..92.
export function cutRiskBreakdown(s, depth) {
  const st = s.stone;
  if (!st) return { parts: [], total: 0 };
  const next = Math.min(MAX_CUT, (st.cutLevel || 0) + 1);
  const parts = [];
  const add = (en, zh, v) => { if (v !== 0) parts.push({ en, zh, v: Math.round(v) }); };
  add(`stage +${next} base`, `阶段 +${next} 基础`, 2 + next * 3 + (st.stageProgress || 0));
  add(`${depth.name} depth`, `${{shave:'薄切',slice:'切开',split:'劈开'}[depth.id]}深度`, depth.id === 'shave' ? -3 : depth.id === 'split' ? 7 : 2);
  const hint = st.revealed.crackHint;
  add(hint ? `crack hint “${hint}”` : 'crack unknown',
      hint ? `裂纹提示「${hint}」` : '裂纹未知',
      hint === 'danger' ? 16 : hint === 'some' ? 7 : hint === 'clear' ? -5 : 3);
  add('what you have seen', '看石揭示', -Math.round(clamp(st.info, 0, 1) * 6));
  const knownType = st.revealed.type ? JADE_TYPE_BY_ID[st.revealed.type] : null;
  if (knownType) add(`colour ${knownType.en}`, `种类 ${knownType.zh}`, Math.round((knownType.coef - 1) * 8));
  if (st.revealed.flaws.length) add('revealed flaws', '已露毛病', st.revealed.flaws.length * 3);
  add('card modifiers', '卡牌修正', Math.round(st.riskMod * 100));
  add('laser guide', '激光导线', Math.round((st.nextRiskMod || 0) * 100));
  if (st.veinMapped) add('crack map', '裂纹地图', -8);
  if (s.tools.includes('jade-saw')) add('jade saw', '切玉锯', -8);
  if (s.tools.includes('diamond-wire')) add('diamond wire', '细线锯', -6);
  let total = parts.reduce((a, x) => a + x.v, 0);
  if (st.steadyNext) { const half = -Math.round(total / 2); add('steady saw halves', '稳锯减半', half); total += half; }
  total = clamp(Math.round(total), 2, 92);
  if (st.riskCap != null && total > st.riskCap) {
    parts.push({ en: 'lamp trace cap', zh: '灯下留痕封顶', v: st.riskCap - total });
    total = st.riskCap;
  }
  return { parts, total };
}

export function displayedCutRisk(s, depth) {
  return cutRiskBreakdown(s, depth).total;
}

// --- five-outcome gamble: the printed odds ARE the roll --------------------
// Every cut is one throw against five printed outcomes summing to 100%:
//   GREAT 大成功 / SUCCESS 成功 / HOLD 保持 / FAIL 失败 / DESTROY 破坏
// The danger pool (fail + destroy) is the transparent formula above: stage
// base + depth + crack hint - looking + colour + revealed flaws + card
// and tool modifiers. Depth decides how the pools split: a shave is safe
// but often merely holds; a split gambles for great-or-destroyed.
export const OUTCOMES = [
  { id: 'great',   en: 'GREAT',   zh: '大成功' },
  { id: 'success', en: 'SUCCESS', zh: '成功' },
  { id: 'hold',    en: 'HOLD',    zh: '保持' },
  { id: 'fail',    en: 'FAIL',    zh: '失败' },
  { id: 'destroy', en: 'DESTROY', zh: '破坏' },
];
const DEPTH_SPLIT = {
  // destroyShare: of the danger pool; holdShare: of the safe pool;
  // greatBase: great-success seed before what you have seen.
  shave: { destroyShare: 0.5, holdShare: 0.3, greatBase: 3 },
  slice: { destroyShare: 0.62, holdShare: 0.28, greatBase: 4 },
  split: { destroyShare: 0.75, holdShare: 0.16, greatBase: 9 },
};
export function cutOutcomes(s, depth) {
  const st = s.stone;
  const bd = cutRiskBreakdown(s, depth);
  const danger = bd.total;
  const split = DEPTH_SPLIT[depth.id];
  // An already-cracked stone cannot be destroyed twice: its whole danger
  // pool is failure (progress/value loss), printed as such.
  const destroy = st && st.cracked ? 0 : Math.round(danger * split.destroyShare);
  const fail = danger - destroy;
  const safe = 100 - danger;
  const great = clamp(Math.round((split.greatBase + clamp(st ? st.info : 0, 0, 1) * 5) * safe / 100), 1, Math.max(1, safe - 2));
  const hold = clamp(Math.round(safe * split.holdShare), 0, Math.max(0, safe - great - 1));
  const success = safe - great - hold;
  return { great, success, hold, fail, destroy, danger, parts: bd.parts,
           destroyShare: split.destroyShare, holdShare: split.holdShare, greatBase: split.greatBase };
}

// --- expected value: the printed odds, priced -------------------------------
// NOW is the current estimate. CUT EV weights each of the five printed
// outcomes by what it does to the value multiplier (great +2 progress and
// x1.04, success +1, hold flat, fail -1, destroy down to salvage + broken
// bits; a shield turns destroy into hold). No hidden terms: the band the
// player sees is the band that is priced.
function progressAfter(st, delta) {
  const c = { cutLevel: st.cutLevel || 0, stageProgress: st.stageProgress || 0 };
  let d = delta;
  while (d > 0 && c.cutLevel < MAX_CUT) {
    const need = STAGE_CUTS[c.cutLevel + 1] - c.stageProgress;
    if (d < need) { c.stageProgress += d; d = 0; }
    else { d -= need; c.cutLevel++; c.stageProgress = 0; }
  }
  while (d < 0) {
    if (c.stageProgress > 0) { const take = Math.min(c.stageProgress, -d); c.stageProgress -= take; d += take; }
    else if (c.cutLevel > 0) { c.cutLevel--; c.stageProgress = STAGE_CUTS[c.cutLevel + 1] - 1; d += 1; }
    else break;
  }
  return c;
}
export function cutExpectedValue(s, depth = CUT_DEPTHS[1]) {
  const st = s.stone;
  if (!st || st.cutLevel >= MAX_CUT) return null;
  const odds = cutOutcomes(s, depth);
  const base = valueMult(st);
  const ratio = (delta) => valueMult(progressAfter(st, delta)) / base;
  const shielded = st.shields > 0 || (s.tools.includes('red-cord') && !s.redCordUsed)
    || (s.tools.includes('guardian-seal') && !s.guardUsed);
  const destroyRatio = st.cracked ? ratio(-1)
    : shielded ? 1
    : (0.3 + Math.min(0.3, (st.cutLevel || 0) * 0.032)) / base + 0.08;
  const failRatio = (st.cutLevel === 0 && (st.stageProgress || 0) === 0) ? 0.92 : ratio(-1);
  const outcomeMult = (odds.great * ratio(2) * 1.04 + odds.success * ratio(1)
    + odds.hold * 1 + odds.fail * failRatio + odds.destroy * destroyRatio) / 100;
  // Buyers pay for certainty: a wider cut-open face and a climbing stone
  // heat the room (same terms refreshBuyers prices). Printed, not hidden.
  const certainty = 1 + 0.2 * Math.max(0, depth.face - (st.cutFace || 0))
    + (odds.great + odds.success) / 100 * 0.02;
  const mult = outcomeMult * certainty;
  const now = st.estimate;
  const ev = Math.round(now * mult);
  return { now, ev, pct: Math.round((mult - 1) * 100), odds, shielded, certainty };
}

// One-line advisor under the cut buttons: EV, best bid, tonight's due and
// the destroy chance, judged in the open. Advice only; the gamble is yours.
export function advisorLine(s) {
  const st = s.stone;
  if (!st) return { kind: 'pick', en: 'LINE: PICK GREY · TRUST NO CLUE', zh: '刀意：盲选灰石 · 线索会骗人' };
  const best = bestOffer(s);
  const due = dueTonight(s);
  const short = Math.max(0, due - s.cash - (best ? best.offer : 0));
  if (st.carved) return { kind: 'sell', en: `LINE: CASH OUT · PIECES ARE PRICED`, zh: '刀意：落袋为安 · 加工件已定价' };
  const ev = cutExpectedValue(s);
  if (!ev) return { kind: 'sell', en: 'LINE: +5 DONE · SELL THE GLORY', zh: '刀意：+5 已成 · 卖掉华丽' };
  const flaws = (st.revealed.flaws || []).length;
  if (flaws && st.cutLevel >= 1) {
    const plan = carvePlan(s, 'wire');
    const save = Math.max(0, plan.net - (best ? best.offer : 0));
    if (save > 0) return { kind: 'carve', en: `LINE: CARVE AROUND FLAW · SAVE +${fmt(save)}`, zh: `刀意：绕开毛病加工 · 多得 +${fmt(save)}` };
  }
  if (short > 0 && ev.pct < 0) return { kind: 'desperate', en: `LINE: DESPERATE CUT · SHORT ${fmt(short)}`, zh: `刀意：被迫搏命 · 还差 ${fmt(short)}` };
  if (short === 0 && due > s.cash * 0.45 && (ev.pct < 10 || ev.odds.destroy >= 12)) {
    const who = best && best.status !== 'scrap' ? best.name.toUpperCase() : 'SCRAP';
    const whoZh = best && best.status !== 'scrap' ? '最高出价' : '碎玉回收';
    return { kind: 'sell', en: `LINE: CASH OUT TO ${who} (DEBT SAFE)`, zh: `刀意：卖给${whoZh}（还债已稳）` };
  }
  if (ev.pct >= 10 && ev.odds.destroy <= 10) return { kind: 'push', en: `LINE: PUSH CUT · HIGH EV (+${ev.pct}%)`, zh: `刀意：大胆落刀 · 期望高 (+${ev.pct}%)` };
  if (ev.pct >= 0) return { kind: 'cut', en: `LINE: CUT ONCE · THEN REPRICE (+${ev.pct}%)`, zh: `刀意：切一刀 · 再看价 (+${ev.pct}%)` };
  return { kind: 'sell', en: `LINE: SELL NOW · EV ${ev.pct}%`, zh: `刀意：现在就卖 · 期望 ${ev.pct}%` };
}

export function rollOutcome(s, odds) {
  const r = s.rng() * 100;
  let acc = 0;
  for (const o of OUTCOMES) { acc += odds[o.id]; if (r < acc) return o.id; }
  return 'destroy';
}
// Move stage progress by delta small cuts, crossing stage borders both
// ways. Returns stages gained (negative when a failure drops a stage).
function advanceProgress(st, delta) {
  let gained = 0;
  let d = delta;
  while (d > 0 && st.cutLevel < MAX_CUT) {
    const need = STAGE_CUTS[st.cutLevel + 1] - (st.stageProgress || 0);
    if (d < need) { st.stageProgress = (st.stageProgress || 0) + d; d = 0; }
    else { d -= need; st.cutLevel++; st.stageProgress = 0; gained++; }
  }
  while (d < 0) {
    if ((st.stageProgress || 0) > 0) {
      const take = Math.min(st.stageProgress, -d);
      st.stageProgress -= take; d += take;
    } else if (st.cutLevel > 0) {
      st.cutLevel--; gained--;
      st.stageProgress = STAGE_CUTS[st.cutLevel + 1] - 1; d += 1;
    } else break;
  }
  return gained;
}

// Silver Tongue terms, printed before the roll: chance / multiplier / fee.
export function talkTerms(s) {
  const manual = s.tools.includes('tongue-manual');
  const chance = manual ? 75 : 60;
  const mult = manual ? 1.5 : 1.35;
  const feeRate = manual ? 0.03 : 0.06;
  // Same five-outcome gamble: great talks the price higher still, hold is
  // a shrug (no fee), fail pays pay-out money, destroy pays double and the
  // room cools hard. Printed odds sum to 100%.
  const great = Math.round(chance * 0.25);
  const success = chance - great;
  const rest = 100 - chance;
  const destroy = Math.round(rest * 0.2);
  const hold = Math.round(rest * 0.45);
  const fail = rest - destroy - hold;
  return { chance, mult, greatMult: Math.round((mult + 0.2) * 100) / 100, feeRate,
           outcomes: { great, success, hold, fail, destroy } };
}

export function cutStone(s, depthId) {
  const st = s.stone;
  const depth = CUT_DEPTHS.find((d) => d.id === depthId);
  if (!st || !depth || s.bells < 1 || st.cutLevel >= MAX_CUT) return false;
  spendBells(s, 1);
  st.cuts++; s.stats.cuts++; gainXp(s, 2, 'cut');
  const wasRumor = st.rumor;
  if (st.rumor) { st.rumor = false; st.bidBoost -= 0.18; }
  // One throw against the five printed outcomes. Nothing hidden: the
  // percentages on the button and the colour band are the roll itself.
  const odds = cutOutcomes(s, depth);
  const outcome = rollOutcome(s, odds);
  s.stats.cutOutcomes[outcome]++;
  st.lastOutcome = outcome;
  st.steadyNext = false; st.nextRiskMod = 0;
  st.cutFace = Math.max(st.cutFace, depth.face, Math.min(1, 0.14 + st.cutLevel * 0.17));
  st.info = clamp(st.info + 0.3 + depth.face * 0.35, 0, 1);
  revealColor(s, depth.face > 0.6);
  revealType(s, depth.face > 0.6 || st.cutLevel >= 1);
  const freshFlaws = revealFlaws(s, Math.max(1, st.cutLevel));
  if (freshFlaws.length) log(s, `The cut-open face shows ${freshFlaws.map((id) => `${FLAW_BY_ID[id].en} −${Math.round(FLAW_BY_ID[id].discount * 100)}%`).join(', ')}. Price takes the hit.`, 'bad');
  if (depth.face >= 0.62) st.revealed.tier = st.truth.tier;
  const pct = odds[outcome];
  let gained = 0;
  if (outcome === 'great') {
    // Great success: two small cuts at once, value surges, rainbow burst.
    gained = advanceProgress(st, 2);
    st.valueBoost *= 1.04;
    log(s, `GREAT SUCCESS (${pct}%): the blade finds the bright centre — double progress, value ×${valueMult(st).toFixed(2)}, now +${st.cutLevel}.`, 'good');
    s.banner = { kind: 'cut', quality: 4, text: `🌈 GREAT SUCCESS (${pct}%)! Double progress — +${st.cutLevel} · value ×${valueMult(st).toFixed(2)} · estimate ${fmt(st.estimate)}.` };
  } else if (outcome === 'success') {
    gained = advanceProgress(st, 1);
    if (gained > 0) {
      log(s, `SUCCESS (${pct}%): STAGE UP +${st.cutLevel}! ${TIERS[st.truth.tier].name} green, value ×${CUT_LADDER[st.cutLevel]}.`, 'good');
      s.banner = { kind: 'cut', text: `✨ SUCCESS (${pct}%) — STAGE UP +${st.cutLevel}! Value ×${CUT_LADDER[st.cutLevel]} — estimate ${fmt(st.estimate)} taels.` };
    } else {
      const next = Math.min(MAX_CUT, st.cutLevel + 1);
      log(s, `SUCCESS (${pct}%): +${st.cutLevel} progress ${st.stageProgress}/${STAGE_CUTS[next]} toward +${next}, value ×${valueMult(st).toFixed(2)}.`, 'good');
      s.banner = { kind: 'cut', text: `🪚 SUCCESS (${pct}%) · +${st.cutLevel} progress ${st.stageProgress}/${STAGE_CUTS[next]} → +${next} · value ×${valueMult(st).toFixed(2)} · estimate ${fmt(st.estimate)}.` };
    }
  } else if (outcome === 'hold') {
    log(s, `HOLD (${pct}%): the saw kisses the skin and takes nothing. Progress and value hold at +${st.cutLevel}.`, '');
    s.banner = { kind: 'night', text: `＝ HOLD (${pct}%) — no progress, no damage. +${st.cutLevel} stands.` };
  } else if (outcome === 'fail') {
    gained = advanceProgress(st, -1);
    if (gained === 0 && st.cutLevel === 0 && (st.stageProgress || 0) === 0) st.valueBoost *= 0.92;
    wearPatience(s, 1);
    log(s, `FAIL (${pct}%): the cut wanders, a sliver of good jade is lost. Back to +${st.cutLevel} progress ${st.stageProgress || 0}.`, 'bad');
    s.banner = { kind: 'warn', text: `⚠ FAIL (${pct}%) — progress slips to +${st.cutLevel} (${st.stageProgress || 0}). Value ×${valueMult(st).toFixed(2)}. Still sellable.` };
  } else { // destroy
    const shielded = st.shields > 0 || (s.tools.includes('red-cord') && !s.redCordUsed)
      || (s.tools.includes('guardian-seal') && !s.guardUsed);
    if (shielded && !st.cracked) {
      if (st.shields > 0) st.shields--; else if (!s.guardUsed && s.tools.includes('guardian-seal')) s.guardUsed = true; else s.redCordUsed = true;
      st.crackShield = st.shields > 0;
      log(s, `DESTROY (${pct}%) — but the shield blocks it! Held at +${st.cutLevel} (${st.stageProgress || 0}).`, 'good');
      s.banner = { kind: 'saved', text: `🛡 DESTROY (${pct}%) blocked by shield — held at +${st.cutLevel}.` };
    } else if (!st.cracked) {
      st.cracked = true; s.stats.cracksHit++;
      const bits = Math.round(st.estimate * 0.08);
      s.cash += bits;
      log(s, `DESTROY (${pct}%). The crack splits the face. Broken bits sold for ${fmt(bits)} taels.`, 'bad');
      s.banner = { kind: 'crack', text: `💥 DESTROY (${pct}%) chasing +${Math.min(MAX_CUT, st.cutLevel + 1)}! Broken bits sold for ${fmt(bits)} taels. The cracked stone can still be sold.` };
      wearPatience(s, 2);
    }
  }
  s.stats.maxCut = Math.max(s.stats.maxCut, st.cutLevel);
  refreshEstimate(s);
  // Quality colour language: a good stone showing itself wears its grade
  // colour; a great success always bursts rainbow.
  if (!st.cracked && st.cutLevel >= 1) {
    const grade = qualityGrade(st.cutLevel, st.revealed.type || st.truth.type);
    if (gained > 0 || grade > (st.qualityAnnounced || 0)) {
      if (s.banner && outcome !== 'great') s.banner = { ...s.banner, quality: grade };
      st.qualityAnnounced = Math.max(st.qualityAnnounced || 0, grade);
    }
  }
  if (gained > 0) { gainXp(s, 8 * gained, `stage +${st.cutLevel}`); unlockAlbum(s, st, `a +${st.cutLevel} cut`); }
  if (gained > 0 && st.cutLevel >= 4 && !st.cracked) { // small money walks at high stages
    for (const b of s.buyers) {
      if (b.status !== 'gone' && b.greed < 0.97 && b.patience <= 6) {
        b.status = 'gone'; b.offer = 0;
        log(s, `${b.name} cannot follow a +${st.cutLevel} stone and withdraws.`, 'bad');
      }
    }
  }
  if (wasRumor && st.truth.tier <= 1) {
    log(s, 'The rumor dies on a dull face. Buyers drift away.', 'bad');
    wearPatience(s, 3);
  }
  if (st.estimate < st.peakEstimate * 0.62) wearPatience(s, 1);
  s.banner = s.banner && s.banner.kind !== 'leave' ? { ...s.banner, text: s.banner.text.replace(/estimate [\d,]+/, `estimate ${fmt(st.estimate)}`) } : s.banner;
  maybeAutoClose(s);
  return true;
}

// Valuation factors the player can read: colour coefficient and every
// revealed flaw discount, itemised. Unrevealed flaws stay a printed risk:
// expected discount from the same formula that rolled them.
export function valuationBreakdown(s) {
  const st = s.stone;
  if (!st) return null;
  const knownType = st.revealed.type ? JADE_TYPE_BY_ID[st.revealed.type] : null;
  const hintType = JADE_TYPE_BY_ID[st.typeHint];
  const quarry = QUARRIES.find((q) => q.name === st.quarry) || QUARRIES[0];
  const tierGuess = st.revealed.tier != null ? st.revealed.tier : 2;
  const flawRows = FLAWS.map((f) => {
    const ch = flawChance(f, knownType || hintType, quarry, tierGuess, st.clues);
    return { flaw: f, chance: ch.total, parts: ch.parts,
             revealed: st.revealed.flaws.includes(f.id),
             hidden: st.truth.flaws.includes(f.id) && !st.revealed.flaws.includes(f.id) };
  });
  return { knownType, hintType, flawRows,
           revealedFactor: flawFactor(st.revealed.flaws),
           expectedHiddenDiscount: flawRows.filter((r) => !r.revealed)
             .reduce((a, r) => a + (r.chance / 100) * r.flaw.discount, 0) };
}

// --- carving workshop: use every part of the stone ---------------------------
// After cutting, plan the yield: big piece, bangle centre, beads, pendant,
// offcut trinkets and shard recovery. Utilization is a printed formula;
// tools trade utilization against fee and breakage risk. Shields block a
// workshop break just like a crack. Carved total replaces the estimate, so
// buyer bids and Silver Tongue multiply the worked pieces, not raw stone.
export const CARVE_TOOLS = [
  { id: 'hand', name: 'Hand Carving', zh: '手工慢雕', util: 0, fee: 0.03, breakBase: 6 },
  { id: 'wire', name: 'Diamond Wire', zh: '金刚线精切', util: 8, fee: 0.08, breakBase: 10 },
  { id: 'master', name: 'Master Carver', zh: '名师精雕', util: 13, fee: 0.15, breakBase: 4 },
];
export function carvePlan(s, toolId) {
  const st = s.stone;
  const tool = CARVE_TOOLS.find((x) => x.id === toolId) || CARVE_TOOLS[0];
  if (!st) return null;
  const parts = [];
  const add = (en, zh, v) => { if (v) parts.push({ en, zh, v: Math.round(v) }); };
  add('base yield', '基础利用', 62);
  add(`stage +${st.cutLevel}`, `阶段 +${st.cutLevel}`, st.cutLevel * 6 + (st.stageProgress || 0) * 2);
  add('what you have seen', '看石揭示', Math.round(clamp(st.info, 0, 1) * 10));
  if (st.veinMapped) add('crack map', '裂纹地图', 6);
  if (st.cracked) add('cracked stone', '已裂损耗', -18);
  if (st.revealed.crackHint === 'danger') add('danger crack', '危险裂纹', -8);
  add(tool.name, tool.zh, tool.util);
  const avoidRate = clamp(({ hand: 0.35, wire: 0.55, master: 0.8 })[tool.id] + (st.veinMapped ? 0.15 : 0), 0, 0.9);
  const flawIds = st.truth.flaws || [];
  if (flawIds.length) add('carve around cracks', '绕开裂纹加工', Math.round(avoidRate * 6));
  const utilization = clamp(parts.reduce((a, x) => a + x.v, 0), 30, 97);
  // Material split of the used portion; cracked stone shifts to small pieces.
  const split = st.cracked
    ? [['Big piece','大件牌子',0.26,1.32],['Bangle centre','手镯中间料',0.12,1.18],['Beads','珠子',0.26,1.02],['Pendant','吊坠',0.16,1.14],['Small leftovers','边角小件',0.14,0.78],['Broken bits','碎玉回收',0.06,0.55]]
    : [['Big piece','大件牌子',0.4,1.45],['Bangle centre','手镯中间料',0.22,1.3],['Beads','珠子',0.15,1.05],['Pendant','吊坠',0.13,1.22],['Small leftovers','边角小件',0.07,0.8],['Broken bits','碎玉回收',0.03,0.55]];
  const pieces = split.map(([en, zh, share, premium]) => ({
    en, zh, share, value: Math.round(st.estimate * (utilization / 100) * share * premium),
  }));
  // Layout dodges flaws: part of each discount is won back in the pieces.
  const dodgedFactor = Math.max(FLAW_FLOOR, flawIds.reduce((a, id) => a * (1 - FLAW_BY_ID[id].discount * (1 - avoidRate)), 1));
  const severity = 1 - flawFactor(flawIds);
  const dodgeWaste = flawIds.length ? avoidRate * severity * 0.35 : 0;
  const flawWinBack = flawIds.length ? (dodgedFactor / flawFactor(flawIds)) * (1 - dodgeWaste) : 1;
  const gross = Math.round(pieces.reduce((a, x) => a + x.value, 0) * flawWinBack);
  const fee = Math.round(gross * tool.fee);
  const breakParts = [{ en: 'tool base', zh: '工具基础', v: tool.breakBase }];
  if (st.cracked) breakParts.push({ en: 'cracked', zh: '已裂', v: 8 });
  if (st.revealed.crackHint === 'danger') breakParts.push({ en: 'danger crack', zh: '危险裂纹', v: 6 });
  if (s.tools.includes('diamond-wire')) breakParts.push({ en: 'diamond wire tool', zh: '细线锯', v: -4 });
  if (st.veinMapped) breakParts.push({ en: 'crack map', zh: '裂纹地图', v: -4 });
  const breakRisk = clamp(breakParts.reduce((a, x) => a + x.v, 0), 1, 60);
  // Five-outcome workshop gamble, printed like the cut: great pieces sing
  // (+10% net), success +3%, hold is the plan as drawn, fail chips a piece
  // (−10%), destroy breaks one (−22%). Odds sum to 100%.
  const destroy = Math.round(breakRisk * 0.35);
  const fail = breakRisk - destroy;
  const safe = 100 - breakRisk;
  const great = Math.round(safe * 0.12);
  const hold = Math.round(safe * 0.18);
  const outcomes = { great, success: safe - great - hold, hold, fail, destroy };
  return { tool, parts, utilization, pieces, gross, fee, net: gross - fee, breakParts, breakRisk, outcomes, avoidRate, flawWinBack, dodgeWaste };
}

export function carveStone(s, toolId) {
  const st = s.stone;
  if (!st || st.carved || s.bells < 1 || (st.cutLevel < 1 && st.cutFace <= 0)) return false;
  const plan = carvePlan(s, toolId);
  spendBells(s, 1);
  let net = plan.net, broke = false;
  const outcome = rollOutcome(s, plan.outcomes);
  s.stats.carveOutcomes[outcome]++;
  const pct = plan.outcomes[outcome];
  if (outcome === 'great') {
    net = Math.round(net * 1.1);
    log(s, `GREAT carving (${pct}%): every piece sings, net +10% = ${fmt(net)} taels.`, 'good');
    s.banner = { kind: 'cut', quality: 4, text: `🌈 GREAT carving (${pct}%)! Pieces net ${fmt(net)} taels.` };
  } else if (outcome === 'success') {
    net = Math.round(net * 1.03);
  } else if (outcome === 'fail' || outcome === 'destroy') {
    const shielded = st.shields > 0 || (s.tools.includes('guardian-seal') && !s.guardUsed);
    if (shielded) {
      if (st.shields > 0) st.shields--; else s.guardUsed = true;
      log(s, `Workshop ${outcome} (${pct}%) — shield blocks it, pieces intact.`, 'good');
      s.banner = { kind: 'saved', text: `🛡 Workshop ${outcome} (${pct}%) blocked by shield — every piece intact.` };
    } else {
      broke = true;
      const loss = Math.round(net * (outcome === 'destroy' ? 0.22 : 0.1));
      net -= loss;
      log(s, `Workshop ${outcome} (${pct}%): a piece ${outcome === 'destroy' ? 'breaks' : 'chips'}, −${fmt(loss)} taels of value.`, 'bad');
      s.banner = { kind: 'crack', text: `🔨 Carving ${outcome} (${pct}%)! −${fmt(loss)} taels, net pieces ${fmt(net)}.` };
    }
  }
  s.stats.carves++; gainXp(s, 10, 'carving'); st.carved = { tool: plan.tool.id, utilization: plan.utilization, pieces: plan.pieces,
                gross: plan.gross, fee: plan.fee, net, broke, flawWinBack: plan.flawWinBack, dodgeWaste: plan.dodgeWaste };
  st.estimate = net;
  st.peakEstimate = Math.max(st.peakEstimate, net);
  if (!broke) {
    log(s, `Carved with ${plan.tool.name}: stone used ${plan.utilization}%, pieces ${fmt(plan.gross)} − fee ${fmt(plan.fee)} = ${fmt(net)} taels.`, 'good');
    if (!s.banner || (s.banner.kind !== 'saved' && outcome !== 'great'))
      s.banner = { kind: 'cut', text: `🔨 Carved! Stone used ${plan.utilization}% · pieces net ${fmt(net)} taels.` };
  }
  refreshBuyers(s);
  maybeAutoClose(s);
  return true;
}

// --- selling, borrowing, closing --------------------------------------------------
export function sellStone(s, buyerId = null) {
  const st = s.stone;
  if (!st) return false;
  let buyer = buyerId ? s.buyers.find((b) => b.id === buyerId && b.status !== 'gone') : bestOffer(s);
  if (!buyer || !buyer.offer) { s.banner = { kind: 'warn', text: 'No buyer is bidding. Appraise it, cut it, or close the stall.' }; return false; }
  let price = buyer.offer;
  price = Math.round(price * (1 + s.saleBonus) * (st.talkMult || 1) * (s.tools.includes('ledger') ? 1.07 : 1));
  if (s.doubleBet) {
    s.doubleBet = false;
    if (st.cuts === 0 && s.rng() < 0.55) {
      price *= 2; s.stats.visitor.doubleWon++;
      log(s, 'Madame Gu claps once: the uncut wager pays DOUBLE.', 'good');
      s.banner = { kind: 'sold', text: `🌙 Uncut wager WON (55%): price doubled to ${fmt(price)} taels!` };
    } else if (st.cuts === 0) {
      s.pickPenaltyNext = true; s.stats.visitor.doubleLost++;
      log(s, 'Madame Gu smiles: wager lost. Tomorrow only 3 stones, pick 1.', 'bad');
      s.banner = { kind: 'warn', text: '🌙 Uncut wager LOST (45%): tomorrow 3 stones, pick 1.' };
    } else {
      log(s, 'The uncut wager dies the moment the saw touches stone.', 'bad');
    }
  }
  s.cash += price;
  unlockAlbum(s, st, 'a sale');
  s.stats.sold++;
  if (price > s.stats.bestSale) { s.stats.bestSale = price; s.stats.bestStone = `${st.quarry}|${st.truth.type}`; }
  s.stats.bestPremium = Math.max(s.stats.bestPremium, price / Math.max(1, st.paid || st.asking));
  log(s, `SOLD to ${buyer.name} for ${fmt(price)} taels. ${buyer.lines ? buyer.lines.win : ''}`, 'good');
  s.banner = { kind: 'sold', text: `💰 Sold for ${fmt(price)} taels to ${buyer.name}!` };
  s.stone = null; s.lockedFloor = 0; s.saleBonus = 0; s.lastSchool = null; s.schoolChain = 0;
  gainXp(s, 12, 'sale');
  if (s.bells >= 2 && s.picksLeft > 0 && s.stonePool.length) {
    s.stones = s.stonePool;
    seatBuyers(s);
    log(s, `One pick left: choose your second stone from the ${s.stones.length} remaining.`);
  } else {
    closeNight(s);
  }
  return true;
}

export function borrowCap(s) {
  return Math.round(DEBT_SCHEDULE[s.night - 1] * 0.6);
}
export function borrow(s) {
  const room = borrowCap(s) - s.extraDue;
  if (s.borrowsTonight >= 2 || room < 50) {
    s.banner = { kind: 'warn', text: `Uncle Nine's cap: borrowing tonight is limited to ${fmt(borrowCap(s))} taels of extra due.` };
    return false;
  }
  const rate = difficultyForNight(s.night).borrowRate;
  const amount = Math.min(Math.round(DEBT_SCHEDULE[s.night - 1] * 0.35), Math.floor(room / rate));
  const repay = Math.round(amount * rate);
  s.borrowsTonight++;
  s.cash += amount; s.extraDue += repay;
  log(s, `Uncle Nine slides ${fmt(amount)} taels across. Tonight you owe ${fmt(repay)} more.`, 'debt');
  s.banner = { kind: 'debt', text: `+${fmt(amount)} borrowed at ×${rate.toFixed(2)} — tonight grows by ${fmt(repay)}. Borrowed money is the most expensive money.` };
  return true;
}

function maybeAutoClose(s) {
  // Running out of bells ends cutting and card play, but it must not steal
  // the last sell decision: leave an unsold stone on the table so the
  // player can still take a bid (or the scrap price) before closing.
  if (s.screen === 'market' && s.bells <= 0 && !s.stone) closeNight(s);
}

export function closeNight(s) {
  if (s.screen !== 'market') return;
  if (s.stone) {
    const fire = Math.round(s.stone.estimate * 0.35);
    s.cash += fire;
    log(s, `Market closes. The unsold stone is fire-sold for ${fmt(fire)} taels.`, 'bad');
    s.stone = null;
  }
  const due = dueTonight(s);
  if (s.cash < due) {
    s.screen = 'loss';
    s.shortBy = due - s.cash;
    s.endReason = `Night ${s.night} of ${TOTAL_NIGHTS}: Uncle Nine came for ${fmt(due)} taels. You had ${fmt(s.cash)}. The stall, the stones and the red string are his now. However much you earned, however lucky the cuts — the loan ate it all. In the ledger margin, in elegant handwriting: Madame Gu's commission, paid nightly.`;
    log(s, 'You cannot pay. Uncle Nine takes the stall.', 'bad');
    return;
  }
  s.cash -= due; s.totalPaid += due; s.stats.nightsSurvived = s.night; s.duePaid = true;
  log(s, `Uncle Nine collects ${fmt(due)} taels and nods, once.`, 'debt');
  if (s.night >= TOTAL_NIGHTS) {
    s.screen = 'win';
    s.endReason = s.cash >= CHAMPION_GOAL
      ? `Thirty nights, every payment made — 200 to 100,000 — and ${fmt(s.cash)} taels still in your sleeve. The book burns, and the Champion Stone is yours. But count what the interest took: ${fmt(s.totalPaid)} taels, more than most stones ever held. On the last page: Madame Gu, commission agent — every knock was on Uncle Nine's payroll.`
      : `Thirty nights, every payment made — 200 to 100,000. You are free, with ${fmt(s.cash)} taels and shaking hands. The debt is dead; what it ate on the way (${fmt(s.totalPaid)} taels) is never coming back. On the last page: Madame Gu, commission agent — every knock was on Uncle Nine's payroll.`;
    return;
  }
  // Before sleep, a knock: Madame Gu, the night broker, sells tomorrow's
  // luck. Early she gives; late she empties. See visitorOffers below.
  s.visitorOffers = visitorOffers(s);
  s.stats.visitor.seen++;
  s.screen = 'visitor';
  s.banner = { kind: 'night', text: `🌙 Night ${s.night} paid ${fmt(due)}. A knock at the door — Madame Gu has come to help. Probably.` };
}

function advanceAfterVisitor(s) {
  // Pace over 30 nights: a build choice every third night, otherwise the
  // market simply rolls on — no reward screen slowing the long climb.
  if (s.night % 3 !== 0) {
    s.night++;
    s.redCordUsed = false; s.guardUsed = false;
    s.screen = 'market';
    startNight(s);
    if (!s.banner || s.banner.kind !== 'debt')
      s.banner = { kind: 'night', text: `Night ${s.night} of ${TOTAL_NIGHTS} — Uncle Nine collects ${fmt(dueTonight(s))} taels at close.` };
    return;
  }
  const choices = [];
  const cardPool = shuffle(s, [...REWARD_CARDS]);
  choices.push({ kind: 'card', id: cardPool[0] }, { kind: 'card', id: cardPool[1] });
  const toolPool = TOOLS.filter((t) => !s.tools.includes(t.id));
  if (s.night % 6 === 0 && toolPool.length) {
    choices.push({ kind: 'tool', id: toolPool[(s.rng() * toolPool.length) | 0].id });
  } else {
    choices.push({ kind: 'card', id: cardPool[2] });
  }
  s.rewardChoices = choices;
  s.screen = 'reward';
  s.banner = { kind: 'night', text: `Night ${s.night} survived. Choose how you grow.` };
}

export function takeReward(s, index) {
  const choice = s.rewardChoices[index];
  if (!choice || s.screen !== 'reward') return false;
  if (choice.kind === 'card') { s.deck.push(choice.id); log(s, `Added ${CARD_BY_ID[choice.id].name} to your deck.`); }
  else { s.tools.push(choice.id); log(s, `Tool taken: ${choice.id}.`); }
  s.night++;
  s.redCordUsed = false; s.guardUsed = false;
  s.screen = 'market';
  startNight(s);
  if (!s.banner || s.banner.kind !== 'debt')
    s.banner = { kind: 'night', text: `Night ${s.night} of ${TOTAL_NIGHTS} — Uncle Nine collects ${fmt(dueTonight(s))} taels at close.` };
  return true;
}


// --- Madame Gu, the night broker -------------------------------------------
// Original character: Gu Qingyan, an elegant adult broker who knocks after
// close, before sleep. Her arc is the debt trap wearing perfume:
//   night 1      gifts — free help, trust is built
//   nights 2-9   fair-ish wares at friendly prices
//   nights 10-19 temptation — bigger wagers, rising prices
//   nights 20-29 the drain — half your cash for a "priciest big" stone or a
//                mystery box; printed odds, negative expectation, anchored
//                prices and countdown patter. Refusing costs nothing but her
//                smile: prices rise 8% per refusal (she remembers).
// Every price, chance and cost is printed before the player commits.
export const VISITOR = { en: 'Madame Gu Qingyan', zh: '顾清晏', titleEn: 'night-market broker', titleZh: '夜市掮客' };
export function visitorPhase(night) {
  return night <= 1 ? 'gift' : night <= 9 ? 'trust' : night <= 19 ? 'tempt' : 'drain';
}
export function visitorLine(s) {
  const n = s.night;
  if (n <= 1) return { en: '“You look tired, stall-keeper. First nights are cruel — take a little help. No charge. I insist.”',
                       zh: '“看你累的。前几夜最难熬——拿点小忙，不收钱。我坚持。”' };
  if (n <= 9) return { en: '“See? My little gifts kept you standing. Tonight, a friend’s price — almost cost.”',
                       zh: '“看吧，我的小礼物让你站住了。今晚友情价，几乎成本。”' };
  if (n <= 19) return { en: '“You earn more every night now. Imagine earning twice as fast. I can arrange that… for a consideration.”',
                        zh: '“你每晚挣得越来越多。想想挣双倍的速度——我能安排，只收一点心意。”' };
  if (n <= 24) return { en: '“Half your cash for the priciest big stone. Half! Collectors would pay triple. Tonight only — my cousin leaves at dawn.”',
                        zh: '“袖中一半，换最贵的大石头。一半！藏家愿出三倍。就今晚——我表哥天亮就走。”' };
  return { en: '“The book is almost burned, darling. One grand stone and you finish rich, not merely free. Trust me — haven’t I always helped?”',
           zh: '“账本快烧完了，亲爱的。一块最贵的大石头，你不只是自由，是富贵收尾。信我——我何时没帮过你？”' };
}
export function visitorOffers(s) {
  const n = s.night, phase = visitorPhase(n);
  const scale = marketScaleForNight(Math.min(TOTAL_NIGHTS, n + 1));
  const grudge = 1 + Math.min(0.4, s.visitorGrudge * 0.08);
  const price = (base) => Math.max(5, Math.round(base * scale * grudge / 5) * 5);
  const due = DEBT_SCHEDULE[Math.min(TOTAL_NIGHTS - 1, n)];
  const O = {
    shield: (cost) => ({ id: 'shield', icon: '🛡', cost, trap: false,
      en: 'Stone Guard for Tomorrow', zh: '明日护石贴',
      descEn: 'Blocks one DESTROY on tomorrow’s first stone. Stage and progress kept.',
      descZh: '挡住明日第一块石头的一次切碎，进度保留。',
      termsEn: 'certain · one use', termsZh: '必定生效 · 一次' }),
    luck: (cost) => ({ id: 'luck', icon: '🍀', cost, trap: false,
      en: 'Lucky Red Thread', zh: '幸运红线',
      descEn: 'Every cut on tomorrow’s first stone: danger pool −10% (printed in the formula).',
      descZh: '明日第一块石头每刀：危险池 −10%（公式明示）。',
      termsEn: 'certain · one stone', termsZh: '必定生效 · 一块石' }),
    cash: (cost) => ({ id: 'cash', icon: '🧧', cost, trap: false,
      en: 'A Red Envelope', zh: '一只红包',
      descEn: `“For the road.” +${fmt(Math.round(due * 0.3))} taels, no strings she mentions.`,
      descZh: `“路上用。” +${fmt(Math.round(due * 0.3))} 两，她说没条件。`,
      termsEn: 'certain · gift', termsZh: '必定 · 赠礼', amount: Math.round(due * 0.3) }),
    double: (cost) => ({ id: 'double', icon: '🌙', cost, trap: false,
      en: 'Uncut Double Wager', zh: '未开双倍赌约',
      descEn: 'Sell tomorrow’s stone UNCUT: 55% the price doubles. 45% you lose — and the next night only 3 stones, pick 1.',
      descZh: '明日没切的石头未开就卖：55% 售价翻倍；45% 输掉——且下一晚只有 3 块选 1。',
      termsEn: '55% ×2 · 45% tomorrow 3-pick-1', termsZh: '55% ×2 · 45% 明晚3选1' }),
    precut: (cost) => ({ id: 'precut', icon: '💎', cost, trap: false,
      en: 'A Stone Already Cut 5 Times', zh: '已切五刀的石头',
      descEn: 'Tomorrow it waits in your pool, already +2 with the face open. Free to take; the cutting is done.',
      descZh: '明晚它就在池子里，已切到 +2、切开面敞开。免费拿走，刀已切好。',
      termsEn: 'certain · starts at +2', termsZh: '必定 · 起步 +2' }),
    tongue: (cost) => ({ id: 'tongue', icon: '👅', cost, trap: false,
      en: 'Talk-the-Price-Up Lesson', zh: '教你说涨价',
      descEn: 'Draw 2 Silver Tongue cards into your deck. Talk prices up — or pay pay-out money.',
      descZh: '牌库加入 2 张高超口技。说涨价，或赔赔的钱。',
      termsEn: 'certain · +2 cards', termsZh: '必定 · +2 张牌' }),
    supreme: () => ({ id: 'supreme', icon: '👑', cost: Math.floor(s.cash / 2), trap: true,
      en: 'THE SUPREME STONE — half your sleeve', zh: '最贵的大石头——要你一半现金',
      descEn: '“Brightest green, darling. Collectors pay triple.” It arrives tomorrow at +2, face open, truth printed by its own glow.',
      descZh: '“最亮的绿，亲爱的，藏家出三倍。”明晚 +2 到货，切开面敞开，样子自明。',
      termsEn: 'cost = 50% of your cash · tonight only', termsZh: '价 = 你现金的 50% · 仅限今晚' }),
    mystery: () => ({ id: 'mystery', icon: '🎁', cost: Math.floor(s.cash * 0.35), trap: true,
      en: 'Sealed Mystery Box', zh: '没打开的神秘盒子',
      descEn: 'Sealed shut. Open it here, together: 55% back ×0.2 · 30% ×0.7 · 12% ×1.6 · 3% ×3.',
      descZh: '盒子封着，当场一起开：55% 回 ×0.2 · 30% ×0.7 · 12% ×1.6 · 3% ×3。',
      termsEn: 'cost = 35% of your cash · odds printed', termsZh: '价 = 你现金的 35% · 概率明示' }),
  };
  if (phase === 'gift') return [O.shield(0), O.cash(0), O.luck(0)];
  if (phase === 'trust') {
    const pool = [O.shield(price(160)), O.double(price(170)), O.precut(price(340)), O.luck(price(180)), O.tongue(price(210))];
    return [pool[n % pool.length], pool[(n + 2) % pool.length], pool[(n + 4) % pool.length]];
  }
  if (phase === 'tempt') {
    const pool = [O.double(price(240)), O.precut(price(520)), O.shield(price(260)), O.tongue(price(300)), O.luck(price(270))];
    return [pool[n % pool.length], pool[(n + 1) % pool.length], pool[(n + 3) % pool.length]];
  }
  // drain: two traps and one honest shield at a painful price
  return [O.supreme(), O.mystery(), O.shield(price(320))];
}
// The priciest big stone's truth: expected resale ~55% of what she took. The
// mystery box returns ~60% in expectation. Both printed, both negative —
// the trap is the patter, not hidden math.
export const TRAP_EV = { supreme: 0.55, mystery: 0.55 * 0.2 + 0.30 * 0.7 + 0.12 * 1.6 + 0.03 * 3 };
export function chooseVisitor(s, index) {
  if (s.screen !== 'visitor') return false;
  if (index < 0) { // refuse: no cash cost, but she remembers (+8% prices)
    s.visitorGrudge++; s.stats.visitor.refused++;
    s.banner = { kind: 'night', text: '🌙 You shake your head. Madame Gu smiles thinly: “Next time, darling, friendship costs more.” (+8% her prices)' };
    log(s, 'You refuse Madame Gu. Her smile thins; her prices will remember.', 'bad');
    s.visitorOffers = [];
    advanceAfterVisitor(s);
    return true;
  }
  const offer = s.visitorOffers[index];
  if (!offer || s.cash < offer.cost) { s.banner = { kind: 'warn', text: 'Not enough taels for Madame Gu’s ware.' }; return false; }
  s.cash -= offer.cost;
  s.stats.visitor.bought++;
  if (offer.cost === 0) s.stats.visitor.gifts++;
  if (offer.trap) { s.stats.visitor.trapBought++; s.stats.visitor.trapSpent += offer.cost; }
  if (offer.id === 'shield') s.visitorShield++;
  else if (offer.id === 'luck') s.visitorLuck++;
  else if (offer.id === 'cash') s.cash += offer.amount;
  else if (offer.id === 'double') s.doubleBet = true;
  else if (offer.id === 'precut') s.giftStoneNext = { kind: 'precut', paid: offer.cost };
  else if (offer.id === 'tongue') { s.deck.push('silver-tongue', 'silver-tongue'); }
  else if (offer.id === 'supreme') s.giftStoneNext = { kind: 'supreme', paid: offer.cost };
  else if (offer.id === 'mystery') {
    const r = s.rng();
    const mult = r < 0.55 ? 0.2 : r < 0.85 ? 0.7 : r < 0.97 ? 1.6 : 3;
    const back = Math.round(offer.cost * mult);
    s.cash += back;
    s.banner = { kind: mult >= 1.6 ? 'sold' : 'warn',
      text: `🎁 The lacquer box opens: ×${mult} — ${fmt(back)} taels back on ${fmt(offer.cost)}. Madame Gu applauds, whatever it was.` };
    log(s, `Mystery box: paid ${fmt(offer.cost)}, back ${fmt(back)} (×${mult}).`, mult >= 1 ? 'good' : 'bad');
  }
  if (offer.id !== 'mystery')
    s.banner = { kind: 'night', text: `🌙 ${offer.en} — Madame Gu bows and vanishes into the lantern dark.` };
  log(s, `Madame Gu: ${offer.en} for ${fmt(offer.cost)} taels.`, offer.trap ? 'bad' : 'good');
  s.visitorOffers = [];
  advanceAfterVisitor(s);
  return true;
}
// Turn tomorrow's first pool stone into her delivery: already cut 5 times
// (+2, face open). A fair precut keeps its honest truth; the priciest big stone
// is dressed as brightest green but its truth is worth ~55% of what she took.
function applyGiftStone(s, st, gift) {
  st.giftFree = true; st.giftPaid = gift.paid;
  st.cutLevel = 2; st.stageProgress = 0; st.cuts = 5; st.cutFace = 0.62;
  st.info = 0.85; st.revealed.type = st.truth.type; st.revealed.tier = st.truth.tier;
  st.revealed.color = st.truth.colorPct;
  if (gift.kind === 'supreme') {
    st.truth.type = 'imperial'; st.revealed.type = 'imperial';
    st.truth.trueValue = Math.round(gift.paid * (0.3 + s.rng() * 0.5));
    st.asking = Math.max(50, gift.paid);
    st.quarry = 'Ghost Quarry';
  }
  refreshEstimate(s);
  st.peakEstimate = st.estimate;
}
// The bot is no fool: takes gifts, buys a cheap shield when rich, wagers
// now and then, and refuses the drain traps outright.
export function botVisitor(s) {
  const offers = s.visitorOffers;
  const gift = offers.findIndex((o) => o.cost === 0 && o.id === 'shield');
  if (gift >= 0) return chooseVisitor(s, gift);
  const due = DEBT_SCHEDULE[Math.min(TOTAL_NIGHTS - 1, s.night)];
  const shield = offers.findIndex((o) => o.id === 'shield' && !o.trap);
  if (shield >= 0 && s.cash > due * 2.2 && offers[shield].cost < due * 0.3) return chooseVisitor(s, shield);
  const dbl = offers.findIndex((o) => o.id === 'double');
  if (dbl >= 0 && s.night % 4 === 0 && s.cash > due * 2.5) return chooseVisitor(s, dbl);
  const precut = offers.findIndex((o) => o.id === 'precut');
  if (precut >= 0 && s.cash > due * 3 && offers[precut].cost < due * 0.3) return chooseVisitor(s, precut);
  return chooseVisitor(s, -1);
}

// --- the demo bot: a decent stall-keeper, used for the title-screen demo -------
// and for balance simulations. It reads only what a player could read.
export function botStep(s) {
  if (s.screen === 'visitor') return botVisitor(s);
  if (s.screen === 'reward') {
    const toolIdx = s.rewardChoices.findIndex((c) => c.kind === 'tool');
    return takeReward(s, toolIdx >= 0 ? toolIdx : 0);
  }
  if (s.screen !== 'market') return false;
  const due = dueTonight(s);
  const lt = levelUpTerms(s);
  if (s.level < lt.cap && s.xp >= lt.xpNeed && s.cash > due * 1.6 + lt.fee) return levelUp(s);
  if (!s.stone) {
    if (!s.stones.length || s.bells < 2 || s.picksLeft <= 0) return closeNight(s), true;
    const affordable = s.stones
      .map((st, i) => ({ st, i }))
      .filter(({ st }) => s.cash - st.asking > due * 0.25 || s.cash > st.asking * 1.35)
      .sort((a, b) => b.st.shellScore / b.st.asking - a.st.shellScore / a.st.asking);
    if (!affordable.length) {
      if (s.cash < due && borrow(s)) return true;
      return closeNight(s), true;
    }
    return buyStone(s, affordable[0].i);
  }
  const st = s.stone;
  const best = bestOffer(s);
  const ratio = st.estimate / Math.max(1, st.paid || st.asking);
  const handHas = (id) => s.hand.indexOf(id);
  // Reveal first, while bells allow.
  if (st.cracked && !st.salvageSpot) {
    const i = handHas('connoisseur-eye');
    if (i >= 0 && s.bells > 1) return playCard(s, i);
  }
  if (st.cuts > 0 && !st.freeNextCard) {
    const i = handHas('offcut-leverage');
    if (i >= 0) return playCard(s, i);
  }
  if (st.info < 0.45 && s.bells > 3) {
    for (const id of ['master-eye', 'lamp-trace', 'torch', 'window-rub', 'side-light', 'knock', 'splash', 'skin-map', 'final-glance']) {
      const i = handHas(id);
      if (i >= 0 && CARD_BY_ID[id].cost <= s.bells) return playCard(s, i);
    }
  }
  // Shield and guide before a brave climb; patter before a fat sale.
  if (!st.cracked && st.cutLevel >= 2 && st.shields === 0 && s.bells > 2) {
    const i = handHas('stone-guard'); if (i >= 0) return playCard(s, i);
    const j = handHas('red-string'); if (j >= 0) return playCard(s, j);
  }
  if (!st.cracked && st.cutLevel >= 3 && !st.nextRiskMod && s.bells > 2) {
    const i = handHas('laser-guide'); if (i >= 0) return playCard(s, i);
  }
  if (!st.carved && st.cutLevel >= 1 && s.bells > 1 && st.estimate > 400 * marketScaleForNight(s.night)) {
    const plan = carvePlan(s, 'wire');
    if (plan && plan.utilization >= 62 && plan.net > st.estimate) return carveStone(s, 'wire');
  }
  if (best && best.offer > 700 * marketScaleForNight(s.night) && !st.talkTried && s.bells > 1) {
    const i = handHas('silver-tongue'); if (i >= 0) return playCard(s, i);
  }
  if (st.cracked && best) return sellStone(s);
  if (ratio < 0.72 && best) return sellStone(s); // cut losses, sell the mystery
  if (best && best.offer > (st.paid || st.asking) * 3.1) return sellStone(s);
  if (ratio > 0.95 && st.cutLevel < 5 && s.bells > 1) {
    const odds = cutOutcomes(s, CUT_DEPTHS[1]);
    const risk = odds.fail + odds.destroy;
    const limit = st.shields > 0 ? 48 : st.cutLevel < 2 ? 40 : 34;
    if (risk < limit) return cutStone(s, 'slice');
    if (best) return sellStone(s);
  }
  if (s.bells <= 1 && best) return sellStone(s);
  if (s.bells <= 0) return closeNight(s), true;
  // Otherwise hype the room or take the money.
  const cry = handHas('auction-cry');
  if (cry >= 0 && best && s.bells > 2) return playCard(s, cry);
  if (best) return sellStone(s);
  return cutStone(s, 'shave');
}

export function botPlayGame(seed) {
  const s = newGame(seed);
  startRun(s);
  let guard = 0;
  while ((s.screen === 'market' || s.screen === 'reward' || s.screen === 'visitor') && guard++ < 3000) botStep(s);
  return s;
}
