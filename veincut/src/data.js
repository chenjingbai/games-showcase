// VEINCUT - all the named things in the night market.
// Original names, people, cards and numbers for this game.
// The money is fictional taels in a fictional market; nothing here is real gambling.

export const GAME_TITLE = 'VEINCUT';
export const GAME_TITLE_ZH = '玉脉 · VEINCUT';
export const GAME_SUBTITLE = 'APPRAISE · SLICE · OUTLIVE THE DEBT';
export const GAME_SUBTITLE_ZH = '鉴玉 · 落刀 · 熬过高利贷';
export const TOTAL_NIGHTS = 30;
export const CHAMPION_GOAL = 400000; // taels left after night 30 also takes the Champion Stone
export const START_CASH = 1600;
export const BELLS_PER_NIGHT = 11;

// The loan shark's book, anchored to the designer's own example:
// night 1 asks only 200 (open a 200-tael stone and you are fine), night 10
// already asks 5,000, night 30 asks 100,000 every single night. No single
// exponential hits all three anchors, so the book is piecewise-exponential:
//   nights 1-10:  due = 200 x 25^((n-1)/9)        (+43.0% a night)
//   nights 10-30: due = 5000 x 20^((n-10)/20)     (+16.2% a night)
// The market inflates too, but always a step slower (+39.5%, then +14.0%),
// so however well you earn, the interest keeps eating the difference.
export const DEBT_GROWTH_EARLY = Math.pow(25, 1 / 9); // 1.4303
export const DEBT_GROWTH_LATE = Math.pow(20, 1 / 20); // 1.1616
export function debtForNight(n) {
  const raw = n <= 10
    ? 200 * Math.pow(DEBT_GROWTH_EARLY, n - 1)
    : 5000 * Math.pow(DEBT_GROWTH_LATE, n - 10);
  const step = raw >= 10000 ? 100 : raw >= 1000 ? 50 : 10;
  return Math.round(raw / step) * step;
}
export const DEBT_SCHEDULE = Array.from({ length: TOTAL_NIGHTS }, (_, i) => debtForNight(i + 1));
// Stone prices / bids / carving yields ride this slower inflation curve.
export function marketScaleForNight(n) {
  return n <= 10 ? Math.pow(1.395, n - 1) : Math.pow(1.395, 9) * Math.pow(1.14, n - 10);
}
// Difficulty that is not money: buyers get impatient, bids swing wilder,
// and Uncle Nine's borrow rate climbs, all printed in the shark card.
export function difficultyForNight(n) {
  return {
    patiencePenalty: Math.floor((n - 1) / 7), // 0 early, up to 4 by night 29
    volatility: 0.06 + n * 0.004, // bid mood spread, 6.4% -> 18%
    borrowRate: Math.min(1.45, 1.15 + n * 0.01), // repay per tael borrowed
    debtGrowth: n <= 10 ? DEBT_GROWTH_EARLY : DEBT_GROWTH_LATE,
    marketGrowth: n <= 10 ? 1.395 : 1.14,
  };
}

// Four suits, told apart by colour and shape, never by text alone.
export const SUITS = {
  lamp:  { name: 'Lamp',  glyph: '◆', color: '#ffb340', dark: '#7a4a00' },
  water: { name: 'Water', glyph: '●', color: '#4fc3e8', dark: '#0d4a63' },
  sound: { name: 'Sound', glyph: '▲', color: '#c792ff', dark: '#47236e' },
  tool:  { name: 'Tool',  glyph: '■', color: '#63e6a4', dark: '#0d5c36' },
};


// Four schools over the 31 cards. Colour + glyph + name on every card face;
// playing two of one school back to back triggers its printed chain bonus.
export const SCHOOLS = {
  appraise: { en: 'APPRAISE', zh: '青鉴皮', glyph: '◆', color: '#2fd8c8', dark: '#0d5c55',
    chainEn: 'chain: +info', chainZh: '连携：看得更准' },
  steady:   { en: 'STEADY',   zh: '金稳刀', glyph: '▲', color: '#f3c95c', dark: '#7a4a00',
    chainEn: 'chain: next danger −3%', chainZh: '连携：下一刀危险 −3%' },
  craft:    { en: 'CRAFT',    zh: '紫巧工', glyph: '●', color: '#c792ff', dark: '#47236e',
    chainEn: 'chain: value +3%', chainZh: '连携：价值 +3%' },
  patter:   { en: 'PATTER',   zh: '朱口技', glyph: '■', color: '#ff7a6b', dark: '#7a2418',
    chainEn: 'chain: bids +4%', chainZh: '连携：出价 +4%' },
};
export const CARD_SCHOOL = {
  torch:'appraise','side-light':'appraise',magnifier:'appraise','master-eye':'appraise',
  'final-glance':'appraise','skin-map':'appraise',splash:'appraise','ice-shock':'appraise',
  knock:'appraise','lamp-trace':'appraise','vein-map':'appraise',
  'window-rub':'steady','steady-saw':'steady','chalk-line':'steady','red-string':'steady',
  'laser-guide':'steady','stone-guard':'steady','offcut-leverage':'steady',
  polish:'craft','quiet-corner':'craft',hedge:'craft','bargain-song':'craft',
  'borrowed-courage':'craft','sharp-bargain':'craft','connoisseur-eye':'craft',
  tea:'patter','patient-wait':'patter','auction-cry':'patter',rumor:'patter',
  'second-opinion':'patter','silver-tongue':'patter',
};
export const schoolOf = (cardId) => CARD_SCHOOL[cardId] || 'appraise';

// 31 looking cards. Cost is market bells (the night's clock), not mana.
// fx is the engine effect id; text is what the card promises the player.
export const CARDS = [
  { id: 'torch',        suit: 'lamp',  cost: 1, name: 'Torch Beam',      icon: '🔦', text: 'Shine through the outside: reveal how much green is hiding inside.' },
  { id: 'side-light',   suit: 'lamp',  cost: 1, name: 'Side Light',      icon: '🕯', text: 'Reveal the green, and get a first hint of any crack vein.' },
  { id: 'magnifier',    suit: 'lamp',  cost: 1, name: 'Brass Magnifier', icon: '🔍', text: 'Read the flaws up close: crack hint and true heaviness.' },
  { id: 'master-eye',   suit: 'lamp',  cost: 2, name: "Old Master's Eye", icon: '👁', text: 'The old master names the exact quality tier. Costs 2 bells.' },
  { id: 'final-glance', suit: 'lamp',  cost: 1, name: 'Final Glance',    icon: '🌙', text: 'One long look: your estimate jumps close to the truth.' },
  { id: 'skin-map',     suit: 'lamp',  cost: 1, name: 'Outside Map',       icon: '🗺', text: 'Read every outside clue and trust it.' },
  { id: 'splash',       suit: 'water', cost: 1, name: 'Water Splash',    icon: '💧', text: 'Wet outside shows colour and weight: reveal heaviness and a colour hint.' },
  { id: 'ice-shock',    suit: 'water', cost: 1, name: 'Ice-Water Shock', icon: '🧊', text: 'Reveal the crack vein exactly — but the shock raises cut risk +6%.' },
  { id: 'polish',       suit: 'water', cost: 1, name: 'Polish the Window', icon: '✨', text: 'If a window or cut-open face shows, buyers pay +18% for the shine. Else rub a small window.' },
  { id: 'tea',          suit: 'water', cost: 0, name: 'Tea for Buyers',  icon: '🍵', text: 'Free. Every buyer stays 2 bells longer and bids +4%.' },
  { id: 'quiet-corner', suit: 'water', cost: 1, name: 'Quiet Corner',    icon: '🤫', text: 'Talk one buyer back: a departed buyer returns, or the least patient gains +3.' },
  { id: 'patient-wait', suit: 'water', cost: 0, name: 'Let Them Sweat',  icon: '⏳', text: 'Free. +2 bells tonight; the bidding heats up +6%, patience wears thin.' },
  { id: 'knock',        suit: 'sound', cost: 1, name: 'Knock & Listen',  icon: '🔔', text: 'A clear ring or a dull thud: reveal a crack hint.' },
  { id: 'auction-cry',  suit: 'sound', cost: 1, name: 'Auction Cry',     icon: '📣', text: 'Call the bids up +12% now. Every buyer loses 1 patience.' },
  { id: 'rumor',        suit: 'sound', cost: 1, name: 'Rumor of Green',  icon: '🗣', text: 'Bids +18% while the stone stays uncut. Cut a dull face and they walk.' },
  { id: 'second-opinion', suit: 'sound', cost: 0, name: 'Second Opinion', icon: '👂', text: 'Free. Draw 2 cards.' },
  { id: 'hedge',        suit: 'sound', cost: 1, name: 'Hedge Pledge',    icon: '🤝', text: 'Lock the best current offer as a floor you can always sell at.' },
  { id: 'bargain-song', suit: 'sound', cost: 0, name: 'Bargain Song',    icon: '🎵', text: 'Free. Your next uncut stone costs 15% less.' },
  { id: 'window-rub',   suit: 'tool',  cost: 1, name: 'Rub a Window',    icon: '🪟', text: 'Grind a small window by hand. No crack risk, reveals the green.' },
  { id: 'steady-saw',   suit: 'tool',  cost: 1, name: 'Steady Saw',      icon: '🪚', text: 'Your next cut has half the crack risk.' },
  { id: 'chalk-line',   suit: 'tool',  cost: 1, name: 'Chalk Line',      icon: '✏', text: 'Mark the safe line: estimate sharpens, next cut risk −10%.' },
  { id: 'red-string',   suit: 'tool',  cost: 0, name: 'Lucky Red String', icon: '🧶', text: 'Free. Tie it on: the next crack that would split the stone is held.' },
  { id: 'borrowed-courage', suit: 'tool', cost: 0, name: 'Borrowed Courage', icon: '💸', text: 'Free. Take a loan scaled to tonight’s market; tonight Uncle Nine collects it back with interest.' },
  { id: 'sharp-bargain', suit: 'tool', cost: 1, name: 'Sharp Bargain',   icon: '🗡', text: 'Talk the room up: this stone sells for +12% whenever you let it go.' },
  { id: 'lamp-trace', suit: 'lamp', cost: 1, name: 'Lamp Trace', icon: '🕯', text: 'Trace the vein in lamplight: cut crack risk is capped at 17%, but buyers discount the sale 15%.' },
  { id: 'offcut-leverage', suit: 'tool', cost: 0, name: 'Use the Leftover', icon: '♻', text: 'Free after a cut. Your next looking card costs 0 bells and reveals colour and crack as well.' },
  { id: 'connoisseur-eye', suit: 'sound', cost: 1, name: "Connoisseur's Eye", icon: '🧐', text: 'Point out the beauty in a cracked stone: stone workers who love cracked jade bid up to +35% on a flawed stone.' },
  { id: 'laser-guide', suit: 'tool', cost: 1, name: 'Laser Guide Line', icon: '🔴', text: 'A red guide line along the safe vein: next cut crack risk −15% (shown in the formula).' },
  { id: 'stone-guard', suit: 'tool', cost: 1, name: 'Stone-Guard Foil', icon: '🛡', text: 'Wrap the stone in guard foil: the next crack is blocked once, progress kept.' },
  { id: 'silver-tongue', suit: 'sound', cost: 1, name: 'Silver Tongue', icon: '👅', text: 'Five-outcome patter: GREAT 15% price ×1.55 / SUCCESS 45% ×1.35 / HOLD 18% free / FAIL 14% pay 6% / DESTROY 8% pay 12%.' },
  { id: 'vein-map', suit: 'lamp', cost: 1, name: 'Crack Map', icon: '🧭', text: 'Show every crack clearly; every cut on this stone is 8% safer.' },
];

export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// The starting deck: basics in copies, the fancy tricks are earned between nights.
export const START_DECK = [
  'torch', 'torch', 'knock', 'splash', 'window-rub', 'tea',
  'second-opinion', 'chalk-line', 'side-light', 'magnifier',
  'auction-cry', 'red-string', 'bargain-song', 'patient-wait', 'silver-tongue',
];

// Cards that can appear as between-night rewards (everything not already basic-only).
export const REWARD_CARDS = CARDS.map((c) => c.id);

// 10 tools: passive, kept for the whole run once taken.
export const TOOLS = [
  { id: 'brass-lamp', name: 'Brass Lamp',    icon: '🏮', text: 'Start each night with +1 card in hand.' },
  { id: 'jade-saw',   name: 'Jade Saw',      icon: '🪚', text: 'Every cut has −8% crack risk.' },
  { id: 'ledger',     name: 'Red Ledger',    icon: '📕', text: 'Every sale pays +7%.' },
  { id: 'red-cord',   name: 'Red Cord',      icon: '🧵', text: 'The first crack each night is held together.' },
  { id: 'tea-set',    name: 'Tea Set',       icon: '🫖', text: 'Buyers arrive with +2 patience.' },
  { id: 'strongbox',  name: 'Iron Strongbox', icon: '🧰', text: "Uncle Nine's collection is 6% smaller each night." },
  { id: 'chalk-box',  name: 'Chalk Box',     icon: '🧂', text: 'Your estimates start sharper on every stone.' },
  { id: 'diamond-wire', name: 'Diamond Wire Saw', icon: '💎', text: 'Every cut crack risk −6% (shown in the formula).' },
  { id: 'guardian-seal', name: 'Guardian Seal', icon: '🧿', text: 'Each night, the first crack is blocked once and the progress is kept.' },
  { id: 'tongue-manual', name: 'Patter Manual', icon: '📖', text: 'Silver Tongue odds improve: GREAT 19% ×1.70 / SUCCESS 56% ×1.50 / HOLD 11% / FAIL 9% / DESTROY 5%, fees halved.' },
];
export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

// 6 named buyers. Their bid cards are the opponent's hand: read them, counter them.
// greed: how close to estimate they bid. greenLove: premium for revealed green.
// crackFear: how hard a crack hint scares them. gamble: premium for an uncut mystery.
export const BUYERS = [
  { id: 'shen', name: 'Widow Shen',   title: 'jade widow, careful hands', hue: 335, greed: 0.97, greenLove: 0.22, crackFear: 0.25, gamble: -0.06, patience: 6,
    pref: { love:{kind:'violet',pct:30,en:'VIOLET',zh:'紫色'}, hate:{kind:'flawed',pct:-20,en:'FLAWED',zh:'有毛病'} },
    lines: { bid: '“For my late husband’s shop. Slowly now.”', leave: '“Too much risk for a widow.”', win: '“He would have loved this green.”' } },
  { id: 'luo',  name: 'Master Luo',   title: 'carver of forty years',     hue: 150, greed: 1.0,  greenLove: 0.08, crackFear: 0.55, gamble: -0.1,  patience: 7,
    pref: { love:{kind:'cracked',pct:35,en:'CRACKED',zh:'裂玉'}, hate:{kind:'uncut',pct:-15,en:'UNCUT',zh:'没切'} },
    lines: { bid: '“Show me the face, then we talk.”', leave: '“That vein runs deep. I am out.”', win: '“Good stone. I can carve this.”' } },
  { id: 'fen',  name: 'Auntie Fen',   title: 'gambler in a silk jacket',  hue: 20,  greed: 0.94, greenLove: 0.05, crackFear: 0.05, gamble: 0.16,  patience: 5,
    pref: { love:{kind:'uncut',pct:25,en:'UNCUT',zh:'没切'}, hate:{kind:'deepcut',pct:-15,en:'+3 CUT',zh:'切太深'} },
    lines: { bid: '“Uncut? Even better. I feel lucky.”', leave: '“Boring now. Next stone!”', win: '“Ha! The night loves me.”' } },
  { id: 'bai',  name: 'Collector Bai', title: 'only buys the best green', hue: 265, greed: 0.92, greenLove: 0.42, crackFear: 0.3,  gamble: -0.12, patience: 8,
    pref: { love:{kind:'bright',pct:35,en:'BRIGHT GREEN',zh:'亮绿'}, hate:{kind:'dull',pct:-25,en:'DULL',zh:'灰暗'} },
    lines: { bid: '“Only the brightest green, darling.”', leave: '“Not my colour. Good night.”', win: '“At last. A green worth framing.”' } },
  { id: 'qi',   name: 'Young Master Qi', title: 'rich, bored, impulsive', hue: 45,  greed: 1.03, greenLove: 0.12, crackFear: 0.12, gamble: 0.08,  patience: 4,
    pref: { love:{kind:'rare',pct:30,en:'RARE COLOUR',zh:'稀有色'}, hate:{kind:'flawed',pct:-15,en:'FLAWED',zh:'有毛病'} },
    lines: { bid: '“Whatever she bid, I bid more.”', leave: '“You hesitated. I am done.”', win: '“Mine. Wrap it in silk.”' } },
  { id: 'chen', name: 'Old Chen',     title: 'weighs stones in his palm', hue: 200, greed: 0.99, greenLove: 0.1,  crackFear: 0.4,  gamble: -0.04, patience: 7,
    pref: { love:{kind:'heavy',pct:25,en:'HEAVY',zh:'够沉'}, hate:{kind:'light',pct:-20,en:'LIGHT',zh:'太轻'} },
    lines: { bid: '“Heavy in the hand. That is honest.”', leave: '“Light stone, light promises.”', win: '“Dense and true. Fair price.”' } },
];

// Salvage taste: how much each buyer secretly loves a cracked stone they can
// carve around. Only priced in once a Connoisseur's Eye points it out.
export const BUYER_SALVAGE = { shen: 0.12, luo: 0.35, fen: 0.1, bai: 0.02, qi: 0.06, chen: 0.22 };

// The Jade Album: 18 carved pieces to collect across runs, in four visual
// tiers from rough trinket to brightest green treasure. Cutting or selling a stone
// of the right quality and cut level lights a piece. Milestones at 6/12/18
// grant a small starting purse bonus on future runs.
export const ALBUM_TIERS = [
  { name: 'Rough Trinkets', color: '#8a8d84', glow: '#5c5f58' },
  { name: 'Carved Greens', color: '#4fc98a', glow: '#1f9d63' },
  { name: 'Fine Jade', color: '#2fe8a8', glow: '#0fc98a' },
  { name: 'Brightest green treasures', color: '#00e676', glow: '#00c853' },
];
// tier = stone quality tier needed (0 Dull .. 4 brightest green), cut = cut level needed.
export const ALBUM = [
  { id: 'alb-pebble', name: 'River Pebble', icon: '🪨', tier: 0, cut: 0, note: 'Every collection starts somewhere.' },
  { id: 'alb-bead', name: 'Rough Green Bead', icon: '🟢', tier: 1, cut: 0, note: 'A bead the colour of spring beans.' },
  { id: 'alb-thumb', name: 'Thumb Ring', icon: '💍', tier: 1, cut: 1, note: 'Worn by archers and gamblers.' },
  { id: 'alb-fish', name: 'Little Fish', icon: '🐟', tier: 1, cut: 2, note: 'It swims in lamplight.' },
  { id: 'alb-coin', name: 'Luck Coin', icon: '🪙', tier: 2, cut: 0, note: 'Square hole, round fortune.' },
  { id: 'alb-leaf', name: 'Jade Leaf', icon: '🍃', tier: 2, cut: 1, note: 'Veins thinner than real ones.' },
  { id: 'alb-bangle', name: 'Green Bangle', icon: '⭕', tier: 2, cut: 2, note: 'It rings when it knocks the table.' },
  { id: 'alb-cicada', name: 'Stone Cicada', icon: '🦗', tier: 2, cut: 3, note: 'Silent, but everyone listens.' },
  { id: 'alb-pendant', name: 'Clear Pendant', icon: '💧', tier: 3, cut: 1, note: 'Clear stone that looks wet.' },
  { id: 'alb-gourd', name: 'Double Gourd', icon: '🍐', tier: 3, cut: 2, note: 'Luck, bottled twice.' },
  { id: 'alb-lotus', name: 'Lotus Cup', icon: '🪷', tier: 3, cut: 3, note: 'Tea tastes greener in it.' },
  { id: 'alb-dragon', name: 'River Dragon', icon: '🐉', tier: 3, cut: 4, note: 'Carved along the crack, not against it.' },
  { id: 'alb-seal', name: 'Scholar Seal', icon: '🧧', tier: 4, cut: 1, note: 'Brightest green, stamped in red.' },
  { id: 'alb-cabbage', name: 'Jade Cabbage', icon: '🥬', tier: 4, cut: 2, note: 'A grasshopper hides in the leaves.' },
  { id: 'alb-phoenix', name: 'Phoenix Plaque', icon: '🦚', tier: 4, cut: 3, note: 'Feathers you can count.' },
  { id: 'alb-buddha', name: 'Laughing Buddha', icon: '🧘', tier: 4, cut: 4, note: 'He laughs at every crack risk.' },
  { id: 'alb-crown', name: 'Champion Crown', icon: '👑', tier: 4, cut: 5, note: 'Only a +5 brightest green cut earns this.' },
  { id: 'alb-heart', name: 'Cracked Heart', icon: '💚', tier: 2, cut: 1, salvage: true, note: 'Beauty that survived the vein.' },
];
export const ALBUM_MILESTONES = [
  { count: 6, bonus: 40, label: '6 pieces: +40 starting taels' },
  { count: 12, bonus: 90, label: '12 pieces: +90 starting taels' },
  { count: 18, bonus: 160, label: '18 pieces: +160 starting taels, full album' },
];
export function albumBonus(count) {
  let bonus = 0;
  for (const m of ALBUM_MILESTONES) if (count >= m.count) bonus = m.bonus;
  return bonus;
}
export function albumTierOf(piece) {
  return piece.tier <= 1 ? 0 : piece.tier === 2 ? 1 : piece.tier === 3 ? 2 : 3;
}

// Quarries the uncut stones claim to come from. Flavour with a real signal:
// each quarry skews the hidden truth a little.
export const QUARRIES = [
  { name: 'Mist River',  greenBias: 0.08, crackBias: -0.04, note: 'river-worn, easier to judge' },
  { name: 'Old Pit',     greenBias: 0.14, crackBias: 0.12,  note: 'deep pit, wild colour and cracks' },
  { name: 'Red Sand',    greenBias: -0.02, crackBias: -0.08, note: 'dry sand, steady stones' },
  { name: 'Black Skin',  greenBias: 0.18, crackBias: 0.06,  note: 'black outside can hide bright green' },
  { name: 'Pine Slope',  greenBias: 0.04, crackBias: 0.02,  note: 'green spots outside, mixed luck' },
  { name: 'Ghost Quarry', greenBias: 0.24, crackBias: 0.2,  note: 'nobody admits digging there' },
];

// Quality tiers, worst to best. mult is the truth behind the asking price.
export const TIERS = [
  { name: 'Dull, not see-through',    mult: 0.22, color: '#8a8d84', glow: '#5c5f58' },
  { name: 'Rough green, not see-through',   mult: 0.68, color: '#7fae6d', glow: '#4d7a3e' },
  { name: 'Half-clear, like rice soup',    mult: 1.35, color: '#4fc98a', glow: '#1f9d63' },
  { name: 'Clear and bright',     mult: 2.5,  color: '#2fe8a8', glow: '#0fc98a' },
  { name: 'Fully clear and glowing',     mult: 4.8,  color: '#00e676', glow: '#00c853' },
];

// Outside clues. good clues lean true, bad clues lean false; the outside can lie.
export const SHELL_CLUES = {
  good: ['bright green spots outside', 'a green belt around the waist', 'tight, smooth outside', 'green spots glow under a lamp', 'a window already showing green'],
  bad:  ['loose, crumbling outside', 'a dead grey patch', 'hollow sound at the corner', 'iron rust bleeding through', 'a long healed scar'],
  neutral: ['smooth outside, hard to judge', 'thick outside, no peek inside', 'odd shape, like a sleeping cat', 'heavy for its size'],
};

// --- jade colours: colour is its own axis, apart from 透亮程度 quality -------
// Real jadeite colour families. weight = printed rarity % (sums to 100),
// coef = price coefficient vs a plain sunny-green stone, flawBias shifts
// every flaw roll. The outside clue hints the family; looking confirms it.
export const JADE_TYPES = [
  { id:'oil', unlock:1,     en:'Dull grey-green', zh:'灰绿普通',   weight:22, coef:0.72, flawBias: 4, face:['#b7c4a8','#6f8262','#3f4f3c'], edge:'#2a3628', accent:'#8a9a7d', pattern:'cloud',  clueEn:'dull grey-green outside', clueZh:'外面灰绿发暗' },
  { id:'sunny', unlock:1,   en:'Bright green', zh:'鲜亮绿',   weight:18, coef:1.00, flawBias: 0, face:['#d8ffb0','#58d95e','#1e8a3a'], edge:'#145c26', accent:'#b9e8a8', pattern:'vein',   clueEn:'bright green spots on the outside', clueZh:'外面有亮绿小点' },
  { id:'floating', unlock:2,en:'Green threads', zh:'绿色丝纹',   weight:14, coef:1.08, flawBias:-2, face:['#eafff2','#9fe8c9','#3fae82'], edge:'#1f6b4e', accent:'#0d9d6e', pattern:'flower', clueEn:'thin green threads under the outside', clueZh:'外面下面有细绿丝' },
  { id:'clearwater', unlock:2,en:'Clear blue-green',zh:'清透蓝绿',weight:12, coef:1.12, flawBias:-3, face:['#e0fbff','#6fd8e8','#1e7a9d'], edge:'#0d4a63', accent:'#b9f2ff', pattern:'cloud',  clueEn:'a clear blue tint outside', clueZh:'外面透一点清蓝' },
  { id:'whiteice', unlock:3,en:'Clear white', zh:'白色清透',   weight:10, coef:1.18, flawBias:-4, face:['#ffffff','#e8f4f0','#a8c8bc'], edge:'#6b8a7e', accent:'#dff5ee', pattern:'cotton', clueEn:'pale white glow outside', clueZh:'外面泛白光' },
  { id:'violet', unlock:4,  en:'Purple', zh:'紫色', weight:8,  coef:1.35, flawBias: 2, face:['#f3e2ff','#c99aff','#7a3fae'], edge:'#47236e', accent:'#e2c9ff', pattern:'cloud',  clueEn:'a purple tint at the edge', clueZh:'边缘透一点紫' },
  { id:'yellow', unlock:3,  en:'Yellow', zh:'黄色',   weight:6,  coef:1.22, flawBias: 3, face:['#fff3c9','#f3c95c','#b97e14'], edge:'#7a4a00', accent:'#ffe9a8', pattern:'spots',  clueEn:'honey-yellow patches outside', clueZh:'外面有蜜黄色块' },
  { id:'red', unlock:5,     en:'Red', zh:'红色',   weight:4,  coef:1.45, flawBias: 5, face:['#ffe0d2','#ff7a4d','#b93a14'], edge:'#6e1f08', accent:'#ffb08a', pattern:'spots',  clueEn:'dark red outside', clueZh:'外面暗红' },
  { id:'ink', unlock:6,     en:'Black, green in light', zh:'黑色透绿',   weight:3,  coef:1.55, flawBias: 1, face:['#5a7a68','#1e3a2c','#050f0a'], edge:'#020805', accent:'#2eff9e', pattern:'vein',   clueEn:'black outside, barely reflects light', clueZh:'外面发黑，不反光' },
  { id:'spring', unlock:7,  en:'Purple and green', zh:'紫绿双色', weight:2,  coef:1.90, flawBias: 0, face:['#eafff2','#3fe0a0','#7a3fae'], edge:'#2c5c4a', accent:'#c99aff', pattern:'bicolor',clueEn:'green and purple hints outside', clueZh:'外面有绿也有紫' },
  { id:'imperial', unlock:8,en:'Brightest green', zh:'最亮的绿', weight:1,  coef:2.60, flawBias:-6, face:['#eafff2','#00f59a','#00a35c'], edge:'#023d24', accent:'#ffe9a8', pattern:'vein',   clueEn:'the outside glows softly', clueZh:'外面微微发亮' },
];
export const JADE_TYPE_BY_ID = Object.fromEntries(JADE_TYPES.map((x) => [x.id, x]));
// --- quality colour language: read goodness at a glance -------------------
// Early stones are grey, dull, one hue. The better the stone, the more
// saturated and the more hues it carries, until a legendary cut is frankly
// rainbow. Grade = cut stage + colour rarity, so colour alone tells the
// player "this is the good stuff" before any number is read.
export const QUALITY_GRADES = [
  { id:'common',    en:'COMMON',    zh:'普通', hues:1, colors:['#9a9d92'],                 sat:0.55 },
  { id:'good',      en:'GOOD',      zh:'优良', hues:2, colors:['#2eff9e','#b9e8a8'],       sat:0.95 },
  { id:'rare',      en:'RARE',      zh:'稀有', hues:3, colors:['#6fd8e8','#7a9dff','#c99aff'], sat:1.2 },
  { id:'epic',      en:'EPIC',      zh:'史诗', hues:5, colors:['#f3c95c','#c99aff','#ff7ad9','#2eff9e'], sat:1.45 },
  { id:'legendary', en:'LEGENDARY', zh:'传说', hues:7, colors:['#ff5252','#ffb340','#ffe95c','#2eff9e','#4fc3e8','#7a9dff','#c792ff'], sat:1.7 },
];
export function qualityScore(stageIdx, typeId) {
  const ty = typeId ? JADE_TYPE_BY_ID[typeId] : null;
  return stageIdx + (ty ? (ty.coef - 0.72) * 2.2 : 0.62);
}
export function qualityGrade(stageIdx, typeId) {
  if (stageIdx <= 0 || stageIdx >= 6) return 0;
  const score = qualityScore(stageIdx, typeId);
  return score < 1.6 ? 0 : score < 3.0 ? 1 : score < 4.4 ? 2 : score < 5.8 ? 3 : 4;
}

export const EXPECTED_TYPE_COEF = JADE_TYPES.reduce((a, x) => a + x.weight * x.coef, 0) / 100; // 1.09

// Flaws a cut can open: printed chance formula, printed price discount.
// discount multiplies value; carving can dodge part of it (see carvePlan).
export const FLAWS = [
  { id:'spots',    en:'black spots', zh:'黑点',   base:24, discount:0.375, revealStage:1 },
  { id:'cotton',   en:'white cloudy patches', zh:'白色雾块',     base:20, discount:0.25, revealStage:1 },
  { id:'impurity', en:'dirty patches', zh:'脏色块', base:15, discount:0.45, revealStage:2 },
  { id:'hairline', en:'thin crack', zh:'细裂纹纹',   base:13, discount:0.50, revealStage:2 },
  { id:'bigcrack', en:'big crack',     zh:'大裂',     base:5,  discount:0.625, revealStage:3 },
];
export const FLAW_BY_ID = Object.fromEntries(FLAWS.map((x) => [x.id, x]));

// A spot alone takes 800 -> 500, a big crack 800 -> 300. Stacked flaws
// multiply down to a salvage floor. The compensation factor prices clean
// stones up: with only two picks a night, a clean stone is scarce gold.
export const FLAW_FLOOR = 0.08;
export const FLAW_COMPENSATION = 2.05;

export const MAX_LEVEL = 8;
// Experience to leave each level, and the night cap: money alone cannot
// buy mastery before the market has taught you — cap rises every 3 nights.
export const xpForLevel = (level) => 25 * level;
export const levelCapForNight = (night) => Math.min(MAX_LEVEL, 1 + Math.floor((night - 1) / 3));
export const levelUpFee = (level, night) =>
  Math.round(200 * Math.pow(level, 1.5) * Math.sqrt(marketScaleForNight(night)) / 5) * 5;
