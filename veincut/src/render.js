// VEINCUT renderer: turns engine state into the lantern-lit table.
// Every screen is drawn here from live game state.

import {
  CARD_BY_ID, CHAMPION_GOAL, DEBT_SCHEDULE, SUITS, TIERS, TOOL_BY_ID, TOTAL_NIGHTS, difficultyForNight,
  JADE_TYPES, JADE_TYPE_BY_ID, FLAWS, FLAW_BY_ID, QUALITY_GRADES, qualityGrade, SCHOOLS, schoolOf,
} from './data.js';
import { CUT_DEPTHS, CUT_LADDER, MAX_CUT, STAGE_CUTS, bestOffer, borrowCap, cutRiskBreakdown, cutOutcomes, OUTCOMES, heavinessWord, displayedCutRisk, dueTonight, fmt, stageProgress, talkTerms, valueMult, CARVE_TOOLS, carvePlan, valuationBreakdown, levelUpTerms, lockedTypes, VISITOR, visitorLine, visitorPhase, buyerPreference, cutExpectedValue, advisorLine } from './engine.js';
import { ART } from './assets.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// --- bilingual UI: English / 中文, toggled live, remembered by main.js -------
export const ZH = {
  cards: {
    torch: ['强光手电', '照透外皮：揭示里面藏了多少绿。'], 'side-light': ['侧光', '揭示绿意，并初探裂纹。'],
    magnifier: ['黄铜放大镜', '近看毛病：裂纹提示与真实轻重。'], 'master-eye': ['老师傅之眼', '老师傅直言确切样子。耗 2 铃。'],
    'final-glance': ['最后一瞥', '久久凝视：估价逼近真相。'], 'skin-map': ['外皮线索图', '把外面所有线索看清并相信。'],
    splash: ['泼水', '湿皮显色显重：揭示轻重与颜色。'], 'ice-shock': ['冰水激裂', '确切揭示裂纹——但切刀风险 +6%。'],
    polish: ['抛光窗口', '有切开面时买家多付 18%；否则擦个小窗。'], tea: ['给买家倒茶', '免费。买家多留 2 铃，出价 +4%。'],
    'quiet-corner': ['角落私语', '劝回一位离场买家，或最没耐心者 +3。'], 'patient-wait': ['让他们煎熬', '免费。今晚 +2 铃；出价 +6%，耐心变薄。'],
    knock: ['敲石听声', '清脆或沉闷：揭示裂纹提示。'], 'auction-cry': ['拍卖吆喝', '出价立刻 +12%。每位买家耐心 -1。'],
    rumor: ['绿意传闻', '未切时出价 +18%。切出灰面他们就走。'], 'second-opinion': ['第二意见', '免费。抽 2 张牌。'],
    hedge: ['对冲承诺', '锁定当前最高出价为保底价。'], 'bargain-song': ['砍价小调', '免费。下一块没切的石头便宜 15%。'],
    'window-rub': ['擦窗', '手工擦小窗。无裂风险，揭示绿意。'], 'steady-saw': ['稳锯', '下一刀裂纹风险减半。'],
    'chalk-line': ['粉笔线', '画安全线：估价更准，下一刀风险 -10%。'], 'red-string': ['幸运红绳', '免费。系上：下一次裂石被兜住。'],
    'borrowed-courage': ['借来的胆量', '免费。按今晚市价借一笔；今晚连利息多还。雪球就是这样滚的。'], 'sharp-bargain': ['利落砍价', '说动全场：这块石头售价 +12%。'],
    'lamp-trace': ['灯下留痕', '灯下描裂：裂纹风险封顶 17%，售价打八五折。'],
    'offcut-leverage': ['借用边角料', '切后免费。下一张看石牌 0 铃并多揭示。'],
    'connoisseur-eye': ['行家点睛', '点出裂玉之美：爱裂玉的做玉的人出价最高 +35%。'],
    'laser-guide': ['激光导线', '红线沿安全脉：下一刀裂风险 -15%（公式明示）。'],
    'stone-guard': ['护石金箔', '金箔护石：下一次裂石被抵挡一次，进度保留。'],
    'silver-tongue': ['高超口技', '五档赌：大成功15%售价×1.55/成功45%×1.35/保持18%免费/失败14%赔6%/破坏8%赔12%。'],
    'vein-map': ['裂纹地图', '把裂纹看清；这块石头每刀少 8% 危险。'],
  },
  tools: {
    'brass-lamp': ['黄铜灯', '每晚起手多 1 张牌。'], 'jade-saw': ['切玉锯', '每刀裂纹风险 -8%。'],
    ledger: ['红账本', '每笔成交 +7%。'], 'red-cord': ['红绳', '每晚第一次裂石被兜住。'],
    'tea-set': ['茶具', '买家耐心 +2。'], 'strongbox': ['铁钱箱', '九叔每晚少收 6%。'],
    'chalk-box': ['粉笔盒', '每块石头估价起步更准。'],
    'diamond-wire': ['细线锯', '每刀裂风险 -6%（公式明示）。'],
    'guardian-seal': ['护石章', '每晚第一次裂石被抵挡，进度保留。'],
    'tongue-manual': ['口技秘籍', '口技成功 +15%，售价 ×1.50，失败费减半。'],
  },
  buyers: {
    shen: ['沈寡妇', '玉器寡妇，手稳心细', '“为我亡夫的铺子。慢慢来。”', '“风险太大，寡妇担不起。”'],
    luo: ['罗师傅', '四十年做玉的人', '“让我看切开面，再谈。”', '“那道裂太深。我退出。”'],
    fen: ['芬姨', '丝绸外套的赌徒', '“没切？更好。我手气正旺。”', '“没意思了。下一块！”'],
    bai: ['白藏家', '只买最亮的绿', '“只要最亮的绿，亲爱的。”', '“不是我的颜色。晚安。”'],
    qi: ['齐少爷', '有钱、无聊、冲动', '“她出多少，我出更多。”', '“你犹豫了。我走了。”'],
    chen: ['老陈', '掌心掂石', '“上手沉。这是实在货。”', '“石轻，承诺也轻。”'],
  },
  tiers: ['灰蒙蒙不透', '粗糙绿不透', '半透像糯米汤', '清亮透光', '全透发光'],
  quarries: { 'Mist River': '雾河', 'Old Pit': '老坑', 'Red Sand': '红沙', 'Black Skin': '黑皮', 'Pine Slope': '松坡', 'Ghost Quarry': '鬼场' },
  clues: {
    'bright green spots outside': '外面有亮绿小点', 'a green belt around the waist': '腰间一条绿带',
    'tight, smooth outside': '外面紧实光滑', 'green spots glow under a lamp': '绿点在灯下发亮',
    'a window already showing green': '已有窗口露绿', 'loose, crumbling outside': '外面松，容易碎',
    'a dead grey patch': '一片死灰', 'hollow sound at the corner': '边角空响',
    'iron rust bleeding through': '铁锈渗出', 'a long healed scar': '一道旧疤',
    'smooth outside, hard to judge': '外面光滑，难判断', 'thick outside, no peek inside': '外皮很厚，看不见里面',
    'odd shape, like a sleeping cat': '形状怪，像睡猫', 'heavy for its size': '个小分量重',
  },
  suits: { lamp: '灯', water: '水', sound: '声', tool: '器' },
};
export const t = (lang, en, zh) => (lang === 'zh' ? zh : en);
export const cardName = (lang, c) => (lang === 'zh' && ZH.cards[c.id] ? ZH.cards[c.id][0] : c.name);
export const cardText = (lang, c) => (lang === 'zh' && ZH.cards[c.id] ? ZH.cards[c.id][1] : c.text);
export const tierName = (lang, i) => (lang === 'zh' ? ZH.tiers[i] : TIERS[i].name);
export const quarryName = (lang, n) => (lang === 'zh' ? (ZH.quarries[n] || n) : n);
export const quarryNote = (lang, note) => lang !== 'zh' ? note : ({ 'river-worn, easier to judge':'河水磨过，比较好判断', 'deep pit, wild colour and cracks':'深坑，颜色和裂纹都野', 'dry sand, steady stones':'干沙地，石头较稳', 'black outside can hide bright green':'黑外皮可能藏亮绿', 'green spots outside, mixed luck':'外面有绿点，好坏参半', 'nobody admits digging there':'没人承认在那里挖' }[note] || note);
export const clueText = (lang, c) => {
  if (lang !== 'zh') return c;
  const ty = JADE_TYPES.find((x) => x.clueEn === c);
  return ty ? ty.clueZh : (ZH.clues[c] || c);
};
// Market-talk log lines are generated in English by the engine; translate the
// common shapes so the Chinese table reads Chinese too.
export function logText(lang, text) {
  if (lang !== 'zh') return text;
  return text
    .replace(/(Mist River|Old Pit|Red Sand|Black Skin|Pine Slope|Ghost Quarry) stone on the table — look at it, cut it, or sell the mystery\./, (m,q)=>({ 'Mist River':'雾河','Old Pit':'老坑','Red Sand':'红沙','Black Skin':'黑皮','Pine Slope':'松坡','Ghost Quarry':'鬼场' }[q])+'的石头上桌了——看石、切刀，还是卖掉这份神秘。')
    .replace(/(\w[\w ]*?) withdrew their bid!/, '$1 撤价了！')
    .replace('Not enough taels — borrow, or pick a cheaper stone.', '银两不够——借钱，或选便宜点的石头。')
    .replace('Two picks used tonight. Close the stall.', '今晚两次机会用完了。收摊吧。')
    .replace('Buy a stone first — that card needs something on the table.', '先买石头——这张牌需要桌上有石头。')
    .replace('Not enough bells left tonight.', '今晚铃不够了。')
    .replace(/💰 Sold for ([\d,]+) taels to (.+?)!/, '💰 以 $1 两卖出！')
    .replace(/Night (\d+) of 30 — Uncle Nine collects ([\d,]+) taels at close\./, '第 $1 / 30 夜——收摊时九叔收 $2 两。')
    .replace(/Night (\d+) survived\. Choose how you grow\./, '第 $1 夜活下来了。选一个变强。')
    .replace('A rumored treasure stirs:', '✨ 传闻中的宝物苏醒：')
    .replace('The market whispers of grander silhouettes…', '市集低语着更华丽的剪影…')
    .replace(/revealed by a \+(\d) cut/, '由 +$1 切刀揭示').replace('revealed by a sale', '由成交揭示')
    .replace(/The saw sings\. \+(\d) (\w+) reveals (.+?) green, value ×([\d.]+)\./, '锯声清亮。+$1 $2 揭示 $3，价值 ×$4。')
    .replace(/CRACK\. The vein splits the face\. Broken bits sold for ([\d,]+) taels\./, '裂了。裂纹劈开切开面。碎玉回收 $1 两。')
    .replace(/SOLD to Scrap Dealer for ([\d,]+) taels\..*/, '碎玉回收收走，$1 两。')
    .replace(/SOLD to (.+?) for ([\d,]+) taels\..*/, '以 $2 两卖给 $1。')
    .replace(/You buy the (.+?) stone for ([\d,]+) taels\. The buyers lean in\./, '你以 $2 两买下 $1 没切的石头。买家们凑近了。')
    .replace(/Night (\d)\. Uncle Nine collects ([\d,]+) taels at close\./, '第 $1 夜。九叔收摊时收 $2 两。')
    .replace(/Uncle Nine collects ([\d,]+) taels and nods, once\./, '九叔收下 $1 两，点了一下头。')
    .replace(/stands up and leaves\..*/, '起身离场。')
    .replace('Fresh stones are carried in. The night is not over.', '新没切的石头搬进来了。夜还没结束。')
    .replace(/Silver tongue lands \((\d+)%\): this stone will sell at ×([\d.]+) price\./, '高超口技成功（$1%）：本石售价 ×$2。')
    .replace(/Silver tongue flops \((\d+)%\): pay-out money ([\d,]+) taels paid, buyers cool\./, '高超口技失败（$1%）：赔出去的钱 $2 两，买家冷淡。')
    .replace(/The saw sings \((\d+)% survived\)\. STAGE UP \+(\d)! (.+?) green, value ×([\d.]+)\./, '锯声清亮（$1% 风险存活）。升阶 +$2！价值 ×$4。')
    .replace(/Small cut lands \((\d+)% survived\): \+(\d) progress (\d)\/(\d) toward \+(\d), value ×([\d.]+)\./, '小切成功（$1% 存活）：+$2 进度 $3/$4 → +$5，价值 ×$6。')
    .replace(/Carved with (.+?): stone used (\d+)%, pieces ([\d,]+) − fee ([\d,]+) = ([\d,]+) taels\./, '加工完成：料子用掉 $2%，产出 $3 − 加工费 $4 = $5 两。')
    .replace(/Workshop break \((\d+)%\): a piece chips, −([\d,]+) taels of value\./, '加工破损（$1%）：一件崩口，损失 $2 两。')
    .replace(/CRACK at (\d+)% — but the shield blocks it! Ladder kept at \+(\d)\./, '裂纹命中（$1%）——护盾抵挡！进度保留 +$2。')
    .replace(/The cut-open face shows (.+?)\. Price takes the hit\./, '切开面露出毛病：$1。价格重挫。')
    .replace(/GREAT SUCCESS \((\d+)%\):.*now \+(\d)\./, '🌈 大成功（$1%）：双倍进度，现 +$2。')
    .replace(/SUCCESS \((\d+)%\): STAGE UP \+(\d)!.*/, '✨ 成功（$1%）：升阶 +$2！')
    .replace(/SUCCESS \((\d+)%\): \+(\d) progress (\d)\/(\d) toward \+(\d), value ×([\d.]+)\./, '成功（$1%）：+$2 进度 $3/$4 → +$5，价值 ×$6。')
    .replace(/HOLD \((\d+)%\):.*\+(\d)\./, '＝ 保持（$1%）：不涨不跌，+$2 不动。')
    .replace(/FAIL \((\d+)%\):.*\+(\d) progress (\d)\./, '⚠ 失败（$1%）：进度掉回 +$2（$3）。')
    .replace(/DESTROY \((\d+)%\)\. The vein splits the face\. Broken bits sold for ([\d,]+) taels\./, '💥 破坏（$1%）。裂纹劈开切开面。碎玉回收 $2 两。')
    .replace(/DESTROY \((\d+)%\) — but the shield blocks it! Held at \+(\d) \((\d)\)\./, '🛡 破坏（$1%）被护盾抵挡！保持 +$2（$3）。')
    .replace(/Silver tongue (great|success) \((\d+)%\): this stone will sell at ×([\d.]+) price\./, '高超口技$1（$2%）：本石售价 ×$3。')
    .replace(/Silver tongue holds \((\d+)%\):.*/, '高超口技保持（$1%）：不赔不赚。')
    .replace(/Silver tongue (fail|destroy) \((\d+)%\): pay-out money ([\d,]+) taels paid, buyers cool\./, '高超口技$1（$2%）：赔出去的钱 $3 两。')
    .replace(/GREAT carving \((\d+)%\):.*= ([\d,]+) taels\./, '🌈 加工大成功（$1%）：最后价钱 $2 两。')
    .replace(/Workshop (fail|destroy) \((\d+)%\): a piece (?:breaks|chips), −([\d,]+) taels of value\./, '加工$1（$2%）：损失 $3 两。')
    .replace(/🌈 GREAT SUCCESS \((\d+)%\)! Double progress — \+(\d) · value ×([\d.]+) · estimate ([\d,]+)\./, '🌈 大成功（$1%）！双倍进度 +$2 · 价值 ×$3 · 估价 $4。')
    .replace(/✨ SUCCESS \((\d+)%\) — STAGE UP \+(\d)! Value ×([\d.]+) — estimate ([\d,]+) taels\./, '✨ 成功（$1%）升阶 +$2！价值 ×$3 · 估价 $4 两。')
    .replace(/🪚 SUCCESS \((\d+)%\) · \+(\d) progress (\d)\/(\d) → \+(\d) · value ×([\d.]+) · estimate ([\d,]+)\./, '🪚 成功（$1%）· +$2 进度 $3/$4 → +$5 · 价值 ×$6 · 估价 $7。')
    .replace(/＝ HOLD \((\d+)%\) — no progress, no damage\. \+(\d) stands\./, '＝ 保持（$1%）——不涨不跌，+$2 不动。')
    .replace(/⚠ FAIL \((\d+)%\) — progress slips to \+(\d) \((\d)\)\. Value ×([\d.]+)\. Still sellable\./, '⚠ 失败（$1%）——进度掉回 +$2（$3），价值 ×$4。还能卖。')
    .replace(/💥 DESTROY \((\d+)%\) chasing \+(\d)! Broken bits sold for ([\d,]+) taels\. The cracked stone can still be sold\./, '💥 破坏（$1%）冲 +$2 碎了！碎玉回收 $3 两。裂开的石头还能卖。')
    .replace(/🛡 DESTROY \((\d+)%\) blocked by shield — held at \+(\d)\./, '🛡 破坏（$1%）被护盾抵挡——保持 +$2。')
    .replace(/Night (\d+) paid ([\d,]+)\. A knock at the door — Madame Gu has come to help\. Probably\./, '🌙 第 $1 夜已还 $2 两。有人敲门——顾清晏来帮忙了。大概吧。')
    .replace(/Madame Gu: (.+?) for ([\d,]+) taels\./, '顾清晏：$1，$2 两。')
    .replace('You refuse Madame Gu. Her smile thins; her prices will remember.', '你拒绝了顾清晏。她笑意变薄，价格会记住。')
    .replace('Appraise chain: the second look sees more (+info).', '青鉴皮连携：第二眼看得更准。')
    .replace('Steady chain: hands settle, next danger −3%.', '金稳刀连携：手稳了，下一刀危险 −3%。')
    .replace('Craft chain: the piece is finished finer, value +3%.', '紫巧工连携：做得更精，价值 +3%。')
    .replace('Patter chain: the room leans in, bids +4%.', '朱口技连携：全场凑近，出价 +4%。')
    .replace('You shuffle the hand away and draw fresh — once a night, free.', '你换掉整手牌重抽——每晚一次，免费。')
    .replace(/🎲 Every cut rolls the five printed odds — best bid ([\d,]+) taels\. Carved pieces on the table — sell, or patter the price up\?/, '🎲 每一刀都按明示的五档概率掷——最高出价 $1 两。加工件摆在桌上——卖掉，还是用口技抬价？')
    .replace('🪚 The slice is open. The room goes quiet.', '🪚 切开面打开了。全场安静下来。')
    .replace(/🎲 Five printed odds, priced: best bid ([\d,]+) taels\. Cut again, carve it, or take the money\?/, '🎲 五档概率明码标价：最高出价 $1 两。再切、加工，还是落袋为安？')
    .replace(/🔨 Every part used — bangle, beads, pendant, offcuts\. Best bid ([\d,]+) taels\./, '🔨 每处料都用上——手镯、珠子、吊坠、边角料。最高出价 $1 两。')
    .replace(/Night (\d+) of 30: Uncle Nine came for ([\d,]+) taels\. You had ([\d,]+)\..*/, '第 $1 / 30 夜：九叔来收 $2 两，你只有 $3 两。摊子、没切的石头和红绳都归他了。无论挣多少、切得多幸运，高利贷最后都吃干抹净。账本边上娟秀小字：顾清晏佣金，按夜结算。')
    .replace(/Thirty nights, every payment made — 200 to 100,000 — and ([\d,]+) taels still in your sleeve\..*/, '三十夜，每一笔都还清了——从 200 到 100,000——袖中还剩 $1 两。账本烧了，冠军石归你。但算算利息吃掉的：比大多数石头一辈子见过的都多。最后一页写着：顾清晏，九叔的佣金代理——每一次敲门，都在九叔账上。')
    .replace(/Thirty nights, every payment made — 200 to 100,000\. You are free, with ([\d,]+) taels.*/, '三十夜，每一笔都还清了——从 200 到 100,000。你自由了，袖中 $1 两，手还在抖。债死了；它路上吃掉的，再也回不来。最后一页写着：顾清晏，九叔的佣金代理——每一次敲门，都在九叔账上。');
}

// --- glory stages, grounded in real jadeite grading ------------------------
// Real 透亮程度 runs 粗糙不透→半透像糯米汤→清亮透光→全透发光 (coarse opaque grains to
// near-transparent and glowing); colour runs dull grey-green→bright green→clear blue-green→
// 紫绿双色→最亮的绿 (正浓阳均). Each cut stage climbs both progresss at once:
// plainer and duller early, more translucent, saturated and radiant late.
export const STAGES = [
  { cut: 0, en: 'Plain grey stone', zh: '灰扑扑的石头', gradeEn: 'rough outside · green spots', gradeZh: '外面粗糙 · 有绿点',
    face: ['#7a7668', '#5d594e', '#3d3a33'], edge: '#2c2a25', glow: 0, dust: 0, cotton: 0, gold: 0, sat: 0.55, bright: 0.82 },
  { cut: 1, en: '+1 Small peek', zh: '+1 切开小口', gradeEn: 'rough · not see-through', gradeZh: '粗糙 · 不透光',
    face: ['#a8c68a', '#7fae6d', '#4d7a3e'], edge: '#39542e', glow: 4, dust: 2, cotton: 0, gold: 0, sat: 0.85, bright: 0.92 },
  { cut: 2, en: '+2 Outside off', zh: '+2 剥掉外皮', gradeEn: 'half-clear · like rice soup', gradeZh: '半透 · 像糯米汤',
    face: ['#b9e8a8', '#5fc96e', '#2e8a4a'], edge: '#1f6b38', glow: 9, dust: 4, cotton: 2, gold: 0, sat: 1.05, bright: 1.0 },
  { cut: 3, en: '+3 Clearer', zh: '+3 越切越透', gradeEn: 'clearer · green threads', gradeZh: '更透 · 有绿色丝纹',
    face: ['#c9ffe0', '#3fe0a0', '#0d9d6e'], edge: '#087a54', glow: 16, dust: 7, cotton: 5, gold: 1, sat: 1.2, bright: 1.07 },
  { cut: 4, en: '+4 To the centre', zh: '+4 切到中心', gradeEn: 'very clear · purple and green', gradeZh: '很透 · 紫绿双色',
    face: ['#e2fff0', '#19e08c', '#07975a'], edge: '#045c36', glow: 26, dust: 11, cotton: 3, gold: 2, sat: 1.35, bright: 1.13, spring: true },
  { cut: 5, en: '+5 Brightest', zh: '+5 顶级发光', gradeEn: 'fully clear · glowing green', gradeZh: '全透 · 绿得发光',
    face: ['#eafff2', '#00f59a', '#00a35c'], edge: '#023d24', glow: 42, dust: 18, cotton: 1, gold: 4, sat: 1.55, bright: 1.22, spring: true, imperial: true },
  { cut: -1, en: 'Cracked', zh: '切裂了', gradeEn: 'dark face · bits left', gradeZh: '切开面发暗 · 只剩碎块',
    face: ['#4a5a50', '#24352c', '#0d1712'], edge: '#050a07', glow: 0, dust: 3, cotton: 0, gold: 0, sat: 0.4, bright: 0.7, cracked: true },
];
export const stageName = (lang, i) => (lang === 'zh' ? STAGES[i].zh : STAGES[i].en);

// One stone at one glory stage, as inline SVG. uid keeps gradient ids unique
// when several stones share a page. Higher stage = wider cut-open face, clearer
// 透亮程度 (more light through), richer colour, cotton, gold veins, dust, halo.
// Variety texture: each colour family wears its own pattern on the face.
function patternSvg(ty, faceW) {
  const x0 = 268 - faceW;
  if (ty.pattern === 'flower') return Array.from({length:7},(_,i)=>
    `<path d="M${x0+14+(i*23)%Math.max(30,faceW-30)} ${36+i*26} q16 10 30 2 q-14 12 -30 6 q-8 -4 0 -8Z" fill="${ty.accent}" opacity="0.55"/>`).join('');
  if (ty.pattern === 'bicolor') return `<ellipse cx="${x0+faceW*0.72}" cy="70" rx="${faceW*0.34}" ry="46" fill="#c99aff" opacity="0.62"/>
    <ellipse cx="${x0+faceW*0.3}" cy="186" rx="${faceW*0.3}" ry="38" fill="#19e08c" opacity="0.5"/>`;
  if (ty.pattern === 'spots') return Array.from({length:16},(_,i)=>
    `<circle cx="${x0+12+(i*31)%Math.max(24,faceW-20)}" cy="${34+(i*41)%180}" r="${3+(i%3)*2}" fill="${ty.accent}" opacity="0.5"/>`).join('');
  if (ty.pattern === 'cotton') return Array.from({length:8},(_,i)=>
    `<ellipse cx="${x0+20+(i*29)%Math.max(30,faceW-36)}" cy="${48+(i*37)%150}" rx="20" ry="8" fill="#ffffff" opacity="0.5"/>`).join('');
  if (ty.pattern === 'vein') return `<path d="M${x0+16} 40 q${faceW*0.3} 60 ${faceW*0.16} 120 M${x0+faceW*0.55} 30 q-14 70 10 140" stroke="${ty.accent}" stroke-width="3" fill="none" opacity="0.45"/>`;
  return Array.from({length:5},(_,i)=>
    `<ellipse cx="${x0+24+(i*37)%Math.max(30,faceW-40)}" cy="${56+(i*43)%140}" rx="26" ry="11" fill="${ty.accent}" opacity="0.28"/>`).join('');
}
// Revealed flaws are drawn on the face: spots, cotton, dirty patches, cracks.
function flawSvg(flawIds, faceW) {
  if (!faceW || !flawIds.length) return '';
  const x0 = 268 - faceW; let out = '';
  if (flawIds.includes('spots')) out += Array.from({length:14},(_,i)=>
    `<circle cx="${x0+14+(i*27)%Math.max(24,faceW-24)}" cy="${40+(i*47)%168}" r="${2.6+(i%3)*1.6}" fill="#14100a" opacity="0.85"/>`).join('');
  if (flawIds.includes('cotton')) out += Array.from({length:6},(_,i)=>
    `<ellipse cx="${x0+24+(i*33)%Math.max(30,faceW-40)}" cy="${60+(i*39)%130}" rx="22" ry="9" fill="#f4f1e6" opacity="0.65"/>`).join('');
  if (flawIds.includes('impurity')) out += `<ellipse cx="${x0+faceW*0.45}" cy="150" rx="${faceW*0.3}" ry="34" fill="#5a4a2c" opacity="0.55"/>
    <ellipse cx="${x0+faceW*0.75}" cy="76" rx="${faceW*0.2}" ry="22" fill="#3d3423" opacity="0.5"/>`;
  if (flawIds.includes('hairline')) out += `<path d="M${x0+faceW*0.3} 36 L${x0+faceW*0.45} 96 L${x0+faceW*0.36} 150 L${x0+faceW*0.52} 214" stroke="#0a0a08" stroke-width="2.2" fill="none" opacity="0.8"/>`;
  if (flawIds.includes('bigcrack')) out += `<path d="M${x0+faceW*0.55} 28 L${x0+faceW*0.4} 92 L${x0+faceW*0.62} 136 L${x0+faceW*0.44} 196 L${x0+faceW*0.58} 232" stroke="#000" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M${x0+faceW*0.4} 92 L${x0+faceW*0.78} 116 M${x0+faceW*0.62} 136 L${x0+faceW*0.2} 162" stroke="#000" stroke-width="3.6" fill="none"/>`;
  return out;
}
// --- glory FX ---------------------------------------------------------------
// The plain stone must stay plain so the glory can be obscene by contrast.
// FX intensity = cut stage (透亮程度 climb) + colour rarity. Every layer is
// transform/opacity only: aura breathing, rotating dashed rings, god-rays,
// a sheen band sweeping the glass face, fluorescence wandering inside,
// twinkling four-point stars, gold/jade dust, table reflection, and for the
// rare families a signature effect (spring dual-glow, brightest green gold crown,
// ink night-glow rim, red flame halo). No heavy SVG filters.
const FX_SPECIAL = {
  spring:   { aura2: '#c99aff', ring: '#c99aff', label: 'dual' },
  imperial: { aura2: '#ffe9a8', ring: '#f3c95c', label: 'crown' },
  ink:      { aura2: '#2eff9e', ring: '#2eff9e', label: 'night' },
  red:      { aura2: '#ff9a4d', ring: '#ffb08a', label: 'flame' },
  violet:   { aura2: '#e2c9ff', ring: '#c99aff', label: 'violet' },
  yellow:   { aura2: '#ffe9a8', ring: '#f3c95c', label: 'gold' },
  clearwater:{ aura2: '#b9f2ff', ring: '#6fd8e8', label: 'water' },
  whiteice: { aura2: '#ffffff', ring: '#dff5ee', label: 'ice' },
};
function starPath(cx, cy, r, fill, cls, delay) {
  const k = r * 0.16;
  return `<path class="${cls}" style="animation-delay:${delay}s" d="M${cx} ${cy - r} L${cx + k} ${cy - k} L${cx + r} ${cy} L${cx + k} ${cy + k} L${cx} ${cy + r} L${cx - k} ${cy + k} L${cx - r} ${cy} L${cx - k} ${cy - k} Z" fill="${fill}"/>`;
}
function fxLayers(stageIdx, ty, face, uid) {
  if (stageIdx === 0 || stageIdx === 6) return { behind: '', inside: '', front: '' };
  const rare = ty ? Math.max(0, ty.coef - 1) : 0; // brightest green 1.6, spring .9, ink .55
  const power = stageIdx + rare * 1.6;            // +5 brightest green ≈ 7.6, +3 oil ≈ 2.6
  const sp = ty ? FX_SPECIAL[ty.id] : null;
  const auraCol = face[1], aura2 = sp ? sp.aura2 : '#ffe9a8';
  const cx = 196, cy = 124;
  // god-rays behind the stone, slow rotation, only once it starts to glow
  let rays = '';
  if (power >= 2.6) {
    const n = power >= 5 ? 12 : 8, len = 118 + power * 14;
    rays = `<g class="fx-rays" opacity="${Math.min(0.62, 0.20 + power * 0.065)}">${Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2, w = 0.045;
      const x1 = cx + Math.cos(a - w) * 46, y1 = cy + Math.sin(a - w) * 40;
      const x2 = cx + Math.cos(a) * len, y2 = cy + Math.sin(a) * len * 0.86;
      const x3 = cx + Math.cos(a + w) * 46, y3 = cy + Math.sin(a + w) * 40;
      return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} L${x3.toFixed(1)} ${y3.toFixed(1)} Z" fill="${i % 2 ? aura2 : auraCol}"/>`;
    }).join('')}</g>`;
  }
  // concentric breathing auras + rotating dashed rings (high stage)
  const auras = `<ellipse class="fx-aura" cx="${cx}" cy="${cy}" rx="${104 + power * 13}" ry="${84 + power * 10}" fill="url(#aura-${uid})"/>
    <ellipse class="fx-aura fx-aura2" cx="${cx}" cy="${cy}" rx="${76 + power * 9}" ry="${60 + power * 7}" fill="url(#aura2-${uid})"/>`;
  let rings = '';
  if (power >= 3.4) {
    rings = `<g class="fx-ring"><ellipse cx="${cx}" cy="${cy}" rx="${128 + power * 7}" ry="${102 + power * 6}" fill="none" stroke="${sp ? sp.ring : auraCol}" stroke-width="1.6" stroke-dasharray="3 9" opacity="0.75"/></g>
    <g class="fx-ring fx-ring-rev"><ellipse cx="${cx}" cy="${cy}" rx="${112 + power * 6}" ry="${90 + power * 5}" fill="none" stroke="${aura2}" stroke-width="1.1" stroke-dasharray="14 7" opacity="0.55"/></g>`;
  }
  if (power >= 5.6) {
    rings += `<g class="fx-ring fx-ring-slow"><ellipse cx="${cx}" cy="${cy}" rx="${146 + power * 6}" ry="${116 + power * 5}" fill="none" stroke="#ffe9a8" stroke-width="2.2" stroke-dasharray="1 14" stroke-linecap="round" opacity="0.9"/></g>`;
  }
  // light pillar for the truly absurd stones
  const pillar = power >= 5.2
    ? `<path class="fx-pillar" d="M${cx - 34} 236 L${cx - 10} -34 L${cx + 26} -34 L${cx + 52} 236 Z" fill="url(#pillar-${uid})"/>` : '';
  // signature extras
  let signature = '';
  if (sp && sp.label === 'dual') signature = `<ellipse class="fx-aura" cx="248" cy="76" rx="86" ry="58" fill="url(#aura2-${uid})"/><ellipse class="fx-aura fx-aura2" cx="150" cy="188" rx="80" ry="52" fill="url(#aura-${uid})"/>`;
  if (sp && sp.label === 'flame') signature = `<ellipse class="fx-flame" cx="${cx}" cy="${cy + 6}" rx="126" ry="104" fill="url(#aura2-${uid})"/>`;
  if (sp && sp.label === 'night') signature = `<ellipse class="fx-aura" cx="${cx}" cy="${cy}" rx="120" ry="98" fill="none" stroke="#2eff9e" stroke-width="2.4" opacity="0.5"/>`;
  // inside the face: wandering fluorescence + sweeping sheen (clipped by caller)
  const fluor = Array.from({ length: Math.min(6, 1 + stageIdx) }, (_, i) =>
    `<ellipse class="fx-fluor" style="animation-delay:${(-i * 1.7).toFixed(1)}s" cx="${168 + ((i * 41) % 86)}" cy="${62 + ((i * 53) % 128)}" rx="${30 + (i % 3) * 13}" ry="${15 + (i % 2) * 8}" fill="url(#fluor-${uid})"/>`).join('');
  const sheen = power >= 1.8
    ? `<g class="fx-sheen"><path d="M-70 246 L86 -20 L138 -20 L-18 246 Z" fill="url(#sheen-${uid})"/></g>
       <g class="fx-sheen fx-sheen2"><path d="M-70 246 L86 -20 L104 -20 L-52 246 Z" fill="url(#sheen-${uid})" opacity="0.7"/></g>` : '';
  // front: twinkling stars + drifting dust, counts climb with power
  const starN = Math.round(Math.min(11, power * 1.7));
  const stars = Array.from({ length: starN }, (_, i) => {
    const x = 74 + ((i * 67) % 226), y = 18 + ((i * 59) % 204);
    const r = (i === 0 && power >= 5 ? 17 : 6 + (i % 4) * 2.6) * (0.7 + power * 0.07);
    return starPath(x, y, r, i % 3 ? '#fffbe8' : aura2, 'fx-star', (-i * 0.83).toFixed(2));
  }).join('');
  const dustN = Math.round(Math.min(38, 4 + power * 4.6));
  const dust = Array.from({ length: dustN }, (_, i) => {
    const x = 52 + ((i * 53) % 252), y = 12 + ((i * 43) % 222);
    const gold = i % 3 !== 1;
    return i % 5 === 4
      ? `<path class="fx-dust" style="animation-delay:${(-i * 0.61).toFixed(2)}s" d="M${x} ${y - 4} L${x + 3} ${y} L${x} ${y + 4} L${x - 3} ${y} Z" fill="${gold ? '#ffe082' : auraCol}"/>`
      : `<circle class="fx-dust" style="animation-delay:${(-i * 0.61).toFixed(2)}s" cx="${x}" cy="${y}" r="${1.2 + (i % 3) * 0.85}" fill="${gold ? '#ffe9a8' : '#a8ffd2'}"/>`;
  }).join('');
  const crown = sp && sp.label === 'crown' && stageIdx >= 4
    ? starPath(cx + 6, 6, 20, '#ffe9a8', 'fx-star fx-crown', '0') + starPath(cx - 58, 26, 10, '#fffbe8', 'fx-star', '-1.2') + starPath(cx + 72, 30, 10, '#fffbe8', 'fx-star', '-2.1')
    : '';
  // quality colour language: hue count climbs with grade — one dull hue
  // early, a frankly rainbow iridescence on legendary stones.
  const grade = qualityGrade(stageIdx, ty ? ty.id : null);
  const hueCols = ['#2eff9e','#4fc3e8','#7a9dff','#c792ff','#ff7ad9','#ffb340','#ffe95c'];
  const irid = grade >= 1 ? `<g class="fx-irid" opacity="${0.07 + grade * 0.075}">${Array.from({ length: QUALITY_GRADES[grade].hues + 1 }, (_, i) =>
    `<path d="M${96 + i * 34} 246 L${196 + i * 34} -10 L${222 + i * 34} -10 L${122 + i * 34} 246 Z" fill="${hueCols[i % hueCols.length]}"/>`).join('')}</g>` : '';
  return {
    behind: `${pillar}${rays}${auras}${signature}${rings}`,
    inside: `${irid}${fluor}${sheen}`,
    front: `${stars}${dust}${crown}`,
    power,
  };
}
export function stageStoneSvg(stageIdx, size = 300, uid = 's', typeId = null, flawIds = []) {
  const g = STAGES[stageIdx];
  const ty = typeId ? JADE_TYPE_BY_ID[typeId] : null;
  const face = ty && stageIdx > 0 && stageIdx < 6 ? ty.face : g.face;
  const edge = ty && stageIdx > 0 && stageIdx < 6 ? ty.edge : g.edge;
  const faceW = [0, 62, 118, 168, 214, 248, 190][stageIdx];
  const fx = fxLayers(stageIdx, ty, face, uid);
  const cotton = Array.from({ length: g.cotton }, (_, i) =>
    `<ellipse cx="${190 + ((i * 31) % 70)}" cy="${70 + ((i * 43) % 110)}" rx="${16 + (i % 3) * 7}" ry="7" fill="#ffffff" opacity="0.20"/>`).join('');
  const grains = stageIdx === 1
    ? Array.from({ length: 26 }, (_, i) => `<circle cx="${222 + ((i * 17) % 44)}" cy="${52 + ((i * 29) % 150)}" r="4.5" fill="#5d8a4e" opacity="0.55"/>`).join('')
    : '';
  const goldVeins = g.gold ? `<path d="M${268 - faceW + 26} 44 l20 46 l-12 32 l28 44 M${268 - faceW + 92} 76 l-18 34 l16 42" stroke="#8a5c10" stroke-width="${3 + g.gold * 0.8}" fill="none" opacity="0.85" stroke-linecap="round"/>
    <path d="M${268 - faceW + 26} 44 l20 46 l-12 32 l28 44 M${268 - faceW + 92} 76 l-18 34 l16 42" stroke="url(#goldline-${uid})" stroke-width="${1.6 + g.gold * 0.5}" fill="none" stroke-linecap="round"/>` : '';
  const spring = g.spring && !ty ? `<ellipse cx="238" cy="66" rx="42" ry="26" fill="#c99aff" opacity="${g.imperial ? 0.52 : 0.58}"/>
    <ellipse cx="262" cy="196" rx="34" ry="20" fill="#ff9a7a" opacity="0.20"/>` : '';
  const outsideMarks = `<path d="M66 92 q22 -12 40 2 M58 150 q26 10 44 -4 M88 206 q20 -14 38 -6" stroke="#3d5a3a" stroke-width="6" fill="none" opacity="0.5" stroke-linecap="round"/>
    <path d="M52 128 C96 108 128 132 168 112" stroke="#8a7f68" stroke-width="7" fill="none" opacity="0.45" stroke-linecap="round"/>
    <circle cx="96" cy="76" r="8" fill="#22271f" opacity="0.65"/><circle cx="132" cy="188" r="6" fill="#22271f" opacity="0.55"/>`;
  const crack = g.cracked ? `<path d="M150 34 L136 92 L170 130 L140 178 L160 228" stroke="#000" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M150 92 L204 114 M140 178 L92 200 M170 130 L224 150" stroke="#000" stroke-width="4.5" fill="none" stroke-linecap="round"/>
    <path d="M104 238 l14 -16 l12 14 M196 240 l16 -18 l12 16" fill="#2e8a5e" opacity="0.8"/>` : '';
  const sp = ty ? FX_SPECIAL[ty.id] : null;
  return `<svg class="stone-svg stage-${stageIdx} q${qualityGrade(stageIdx, typeId)}${ty ? ' type-' + ty.id : ''}" style="filter:saturate(${(g.sat * QUALITY_GRADES[qualityGrade(stageIdx, typeId)].sat / 1.2).toFixed(2)}) brightness(${g.bright}) drop-shadow(0 0 ${g.glow + (ty ? Math.max(0, ty.coef - 1) * 16 : 0)}px ${face[1]}cc)" width="${size}" height="${Math.round(size * 0.82)}" viewBox="0 0 300 246" role="img" aria-label="${esc(g.en)} jade stone">
    <defs>
      <radialGradient id="outside-${uid}" cx="38%" cy="30%" r="85%">
        <stop offset="0%" stop-color="#9a8a72"/><stop offset="55%" stop-color="#6e5f4b"/><stop offset="100%" stop-color="#463a2c"/>
      </radialGradient>
      <radialGradient id="face-${uid}" cx="42%" cy="32%" r="82%">
        <stop offset="0%" stop-color="${face[0]}"/><stop offset="34%" stop-color="${face[1]}"/>
        <stop offset="76%" stop-color="${face[2]}"/><stop offset="100%" stop-color="${edge}"/>
      </radialGradient>
      <radialGradient id="aura-${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${face[1]}" stop-opacity="0.42"/><stop offset="55%" stop-color="${face[1]}" stop-opacity="0.16"/><stop offset="100%" stop-color="${face[1]}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="aura2-${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${sp ? sp.aura2 : '#ffe9a8'}" stop-opacity="0.36"/><stop offset="60%" stop-color="${sp ? sp.aura2 : '#ffe9a8'}" stop-opacity="0.12"/><stop offset="100%" stop-color="${sp ? sp.aura2 : '#ffe9a8'}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="fluor-${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.5"/><stop offset="55%" stop-color="${face[0]}" stop-opacity="0.28"/><stop offset="100%" stop-color="${face[0]}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="sheen-${uid}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/><stop offset="45%" stop-color="#ffffff" stop-opacity="0.34"/>
        <stop offset="58%" stop-color="#fffbe8" stop-opacity="0.62"/><stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="pillar-${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${face[1]}" stop-opacity="0"/><stop offset="45%" stop-color="${face[1]}" stop-opacity="0.20"/><stop offset="100%" stop-color="#ffe9a8" stop-opacity="0.30"/>
      </linearGradient>
      <linearGradient id="goldline-${uid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff2b2"/><stop offset="55%" stop-color="#f3c95c"/><stop offset="100%" stop-color="#d99b2e"/>
      </linearGradient>
      <clipPath id="blob-${uid}"><path d="M58 168 L40 108 L72 52 L138 28 L208 38 L258 82 L270 140 L238 198 L168 226 L96 218 L58 168 Z"/></clipPath>
    </defs>
    ${fx.behind}
    <ellipse cx="152" cy="232" rx="106" ry="13" fill="#000" opacity="0.45"/>
    ${stageIdx > 0 && stageIdx < 6 ? `<ellipse class="fx-reflect" cx="204" cy="230" rx="${48 + stageIdx * 9}" ry="${4.5 + stageIdx}" fill="${face[1]}" opacity="${0.10 + stageIdx * 0.028}"/>
    <ellipse class="fx-reflect" cx="204" cy="228" rx="${26 + stageIdx * 6}" ry="3" fill="#fffbe8" opacity="${0.06 + stageIdx * 0.02}"/>` : ''}
    <g clip-path="url(#blob-${uid})">
      <rect x="0" y="0" width="300" height="246" fill="url(#outside-${uid})"/>
      ${outsideMarks}
      ${faceW > 0 ? `<rect x="${268 - faceW}" y="0" width="${faceW}" height="246" fill="url(#face-${uid})"/>
      <rect x="${268 - faceW}" y="0" width="7" height="246" fill="#eafff2" opacity="${0.25 + stageIdx * 0.12}"/>
      <ellipse cx="${300 - faceW / 2}" cy="82" rx="${26 + stageIdx * 6}" ry="15" fill="#ffffff" opacity="${0.10 + stageIdx * 0.07}" transform="rotate(-16 ${300 - faceW / 2} 82)"/>
      <path d="M${268 - faceW + 18} 226 C${268 - faceW + 70} 196 ${300 - faceW / 3} 214 286 178 L286 246 L${268 - faceW} 246 Z" fill="${edge}" opacity="0.34"/>
      ${spring}${cotton}${grains}${goldVeins}` : ''}
      <path d="M40 198 C110 168 190 204 272 164 L272 246 L40 246 Z" fill="#000" opacity="0.16"/>
      ${ty && faceW > 0 ? patternSvg(ty, faceW) : ''}
      ${faceW > 0 ? fx.inside : ''}
      ${faceW > 0 && stageIdx >= 2 ? `<path d="M${292 - faceW / 4} 52 q26 44 8 104" stroke="#ffffff" stroke-width="${2 + stageIdx}" fill="none" opacity="${0.16 + stageIdx * 0.07}" stroke-linecap="round"/>
      <ellipse cx="${276 - faceW / 3}" cy="64" rx="${16 + stageIdx * 3}" ry="7" fill="#ffffff" opacity="${0.28 + stageIdx * 0.08}" transform="rotate(-24 ${276 - faceW / 3} 64)"/>` : ''}
      ${flawSvg(flawIds, faceW)}
      ${crack}
    </g>
    <path d="M58 168 L40 108 L72 52 L138 28 L208 38 L258 82 L270 140 L238 198 L168 226 L96 218 L58 168 Z" fill="none" stroke="#241708" stroke-width="5" stroke-linejoin="round"/>
    ${stageIdx >= 3 && stageIdx < 6 ? `<path class="fx-rim" d="M208 38 L258 82 L270 140 L238 198" fill="none" stroke="${face[0]}" stroke-width="2.6" stroke-linecap="round" opacity="0.75"/>` : ''}
    ${fx.front}
  </svg>`;
}

// The uncut stone as inline SVG: grey-brown outside, and a cut-open face whose green
// is only as bright as what has actually been revealed about the truth.
export function stoneSvg(st, size = 300, lang = 'en') {
  const stageIdx = st.cracked ? 6 : (st.cutLevel || (st.cutFace > 0 ? 1 : 0));
  const grade = qualityGrade(stageIdx, st.truth.type);
  const label = st.cracked
    ? `<div class="stone-stage-label cracked">${t(lang,'CRACKED','切裂了')}</div>`
    : st.cutFace >= 0.62
      ? `<div class="stone-stage-label q${grade}">◆ ${lang==='zh'?QUALITY_GRADES[grade].zh:QUALITY_GRADES[grade].en} · ${esc(lang==='zh'?STAGES[stageIdx].zh:STAGES[stageIdx].en)} · ${esc(lang==='zh'?JADE_TYPE_BY_ID[st.truth.type].zh:JADE_TYPE_BY_ID[st.truth.type].en)}</div>`
      : stageIdx > 0 ? `<div class="stone-stage-label q${grade}">◆ ${lang==='zh'?QUALITY_GRADES[grade].zh:QUALITY_GRADES[grade].en} · ${esc(lang==='zh'?STAGES[stageIdx].zh:STAGES[stageIdx].en)} · ${esc(lang==='zh'?STAGES[stageIdx].gradeZh:STAGES[stageIdx].gradeEn)}</div>` : '';
  const showType = st.cutFace > 0 || st.revealed.type ? (st.revealed.type || st.truth.type) : null;
  return `<span class="stone-wrap">${stageStoneSvg(stageIdx, size, `st${st.id}`, showType, st.revealed.flaws || [])}${label}</span>`;
}

// The hero's own handwritten warning, pinned to the table corner. It stays
// in view while he cuts, borrows and listens to Madame Gu — the irony is
// the point: he wrote "no gambling" and now gambles to repay a loan shark.
export function vowNote(lang, hot = false) {
  return `<aside class="vow-note${hot ? ' hot' : ''}" aria-label="${t(lang,'His handwritten warning pinned to the table','他亲手写下、贴在桌角的警示')}">
    <b>${t(lang,'Work. Repay. No gambling.','努力还债 · 拒绝赌博')}</b>
    <span>${t(lang,'Uncle Nine first — no more bets.','先还九叔，不碰赌局。')}</span>
  </aside>`;
}

function hud(s, lang, muted) {
  const dots = Array.from({ length: TOTAL_NIGHTS }, (_, i) =>
    `<i class="${i + 1 < s.night ? 'done' : i + 1 === s.night ? 'on' : ''}"></i>`).join('');
  const bells = `🔔 ${Math.max(0, s.bells)}`;
  return `<header class="hud">
    <div class="logo">VEINCUT<span class="yu">玉</span></div>
    <div class="stat"><b>${t(lang,`Night ${s.night} / ${TOTAL_NIGHTS}`,`第 ${s.night} / ${TOTAL_NIGHTS} 夜`)}</b><div class="night-dots">${dots}</div></div>
    <div class="stat"><b class="bells">${bells}</b><span>${t(lang,'market bells','夜市铃')}</span></div>
    <div class="stat cash"><b>💰 ${fmt(s.cash)}</b><span>${t(lang,'taels in sleeve','袖中银两')}</span></div>
    <div class="stat due"><b>${s.duePaid ? t(lang,'✓ PAID','✓ 已还') : `☠ ${fmt(dueTonight(s))}`}</b><span>${s.duePaid ? t(lang,'tonight settled','今晚已清') : t(lang,'due at close','收摊要还')}</span></div>
    <div class="stat"><b>⬆ Lv.${s.level}</b><span>${s.level>=8?t(lang,'master · all colours open','大师 · 全种类开放'):`XP ${s.xp}/${25*s.level}`}</span></div>
    ${vowNote(lang, s.screen === 'visitor')}
    <div class="spacer"></div>
    <button class="icon-btn" data-action="lang">${lang === 'zh' ? 'English' : '中文'}</button>
    <button class="icon-btn" data-action="help">${t(lang,'? Help','? 玩法')}</button>
    <button class="icon-btn" data-action="mute">${muted ? '🔇' : '🔊'}</button>
  </header>`;
}

// The three things a new player must not miss, big and right under the HUD:
// level up (unlock grander colours), borrow (expensive), close the stall.
function topActions(s, lang) {
  const lt = levelUpTerms(s);
  const nxt = lt.nextTypes.map((ty) => lang === 'zh' ? ty.zh : ty.en).join(' + ');
  const upgrade = s.level >= 8
    ? `<button class="top-btn top-upgrade" disabled>⬆ ${t(lang,'Lv.8 master — all colours open','Lv.8 大师——种类全开')}</button>`
    : `<button class="top-btn top-upgrade" data-action="levelup">⬆ ${t(lang,`Level up to Lv.${s.level + 1}`,`升级到 Lv.${s.level + 1}`)} · ${fmt(lt.fee)} ${t(lang,'taels','两')}<small>${t(lang,'unlocks','解锁')} ${nxt} · XP ${s.xp}/${lt.xpNeed}</small></button>`;
  return `<nav class="top-actions" aria-label="${t(lang,'Level up, borrow, close the stall','升级、借钱、收摊')}">
    ${upgrade}
    <button class="top-btn top-borrow" data-action="borrow">🦈 ${t(lang,'Borrow money','借钱')}<small>${t(lang,`dear — ${2 - s.borrowsTonight} left tonight`,`很贵——今晚还剩 ${2 - s.borrowsTonight} 次`)}</small></button>
    <button class="top-btn top-close" data-action="close">🌙 ${t(lang,'Close stall','收摊')}<small>${t(lang,`pay Uncle Nine ${fmt(dueTonight(s))} taels`,`还九叔 ${fmt(dueTonight(s))} 两`)}</small></button>
  </nav>`;
}

function buyerCard(s, lang, b, best) {
  const gone = b.status === 'gone';
  const mood = gone ? t(lang,'WALKING','离场') : b.patience <= 2 ? t(lang,'SWEATING','冒汗') : best && best.id===b.id ? t(lang,'EAGER','急切') : t(lang,'CURIOUS','好奇');
  const patience = gone ? '' : `🔔×${Math.max(b.patience, 0)} ${t(lang,'patience','耐心')} · ${mood}`;
  const zh = lang==='zh' ? ZH.buyers[b.id] : null;
  const pref = buyerPreference(s, b);
  const cap = (side, hit) => `<span class="pref-cap ${side}${hit ? ' hit' : ''}">${side === 'love' ? '★' : '✕'} ${esc(lang==='zh' ? b.pref[side].zh : b.pref[side].en)} ${b.pref[side].pct > 0 ? '+' : ''}${b.pref[side].pct}%</span>`;
  const prefHtml = b.pref ? `<div class="pref-row">${cap('love', pref.loveHit)}${cap('hate', pref.hateHit)}</div>` : '';
  const prefBadge = s.stone && !gone && pref.delta ? `<span class="pref-badge ${pref.delta > 0 ? 'up' : 'down'}">${pref.delta > 0 ? '+' : ''}${pref.delta}%</span>` : '';
  return `<article class="buyer ${gone ? 'gone' : ''} ${best && best.id === b.id ? 'best' : ''}">
    ${best && best.id === b.id ? `<div class="best-tag">★ ${t(lang,'BEST BID','最高出价')}</div>` : ''}
    ${gone ? `<div class="stamp">${t(lang,'WITHDRAWN','已撤价')}</div>` : ''}
    <div class="who">
      <div class="avatar buyer-${b.id}" role="img" aria-label="${esc(zh?zh[0]:b.name)}"></div>
      <div><h3>${esc(zh?zh[0]:b.name)}</h3><div class="title">${esc(zh?zh[1]:b.title)}</div></div>
    </div>
    ${prefHtml}
    <div class="bid-row">
      <div class="offer">${s.stone && !gone ? fmt(b.offer) : '—'} <small>${t(lang,'taels','两')}</small>${prefBadge}</div>
      <div class="patience" title="patience">${gone ? '' : patience}</div>
      ${s.stone && !gone ? `<button class="sell-to" data-action="sell" data-id="${b.id}">${t(lang,'Sell ✓','卖 ✓')}</button>` : ''}
    </div>
  </article>`;
}

function sharkCard(s, lang) {
  const d = difficultyForNight(s.night);
  const tomorrow = s.night < TOTAL_NIGHTS ? DEBT_SCHEDULE[s.night] : null;
  const formula = s.night <= 10
    ? t(lang,'due = 200 × 1.430^(night−1) · +43%/night, market only +39.5%','还款 = 200 × 1.430^(夜−1) · 每晚 +43%，市价只涨 +39.5%')
    : t(lang,'due = 5,000 × 1.162^(night−10) · +16.2%/night, market only +14%','还款 = 5,000 × 1.162^(夜−10) · 每晚 +16.2%，市价只涨 +14%');
  return `<aside class="shark">
    <img class="shark-portrait" src="${ART['uncle-nine.jpg']}" alt="Uncle Nine, loan shark with abacus and ledger">
    <div>
      <h3>${t(lang,'Uncle Nine · loan shark','九叔 · 放贷的')}</h3>
      <div class="due-big">${fmt(dueTonight(s))} ${t(lang,'taels','两')}</div>
      <div class="sub">${tomorrow?t(lang,`tomorrow ${fmt(tomorrow)} · `,`明晚 ${fmt(tomorrow)} · `):''}${formula}</div>
    </div>
  </aside>`;
}

function infoChips(s, lang) {
  const st = s.stone;
  const chips = [`<span class="chip">⚖ ${st.weight} ${t(lang,'jin','斤')}</span>`];
  for (const clue of st.clues.slice(0,2)) chips.push(`<span class="chip">${esc(clueText(lang,clue))}</span>`);
  if (st.revealed.color != null) chips.push(`<span class="chip good">💚 ~${st.revealed.color}% ${t(lang,'green','绿')}</span>`);
  if (st.revealed.tier != null) chips.push(`<span class="chip good">◆ ${tierName(lang,st.revealed.tier)}</span>`);
  if (st.revealed.heaviness != null) chips.push(`<span class="chip">${t(lang,'how heavy','轻重')}: ${lang==='zh'?({ 'heavy and dense':'很沉', solid:'结实', ordinary:'普通', 'light, worrying':'偏轻，担心' }[heavinessWord(st.revealed.heaviness)]):heavinessWord(st.revealed.heaviness)}</span>`);
  if (st.revealed.crackHint) {
    const kind = st.revealed.crackHint === 'danger' ? 'bad' : st.revealed.crackHint === 'clear' ? 'good' : 'gold';
    chips.push(`<span class="chip ${kind}">⚡ ${t(lang,'crack clue','裂纹线索')}: ${lang==='zh'?({danger:'危险',some:'有一点',clear:'看着干净'}[st.revealed.crackHint]):st.revealed.crackHint}</span>`);
  }
  const knownTy = st.revealed.type ? JADE_TYPE_BY_ID[st.revealed.type] : null;
  const hintTy = JADE_TYPE_BY_ID[st.typeHint];
  chips.push(knownTy
    ? `<span class="chip gold">◆ ${lang==='zh'?knownTy.zh:knownTy.en} · ${t(lang,'rarity','稀有')} ${knownTy.weight}% · ${t(lang,'price','价格')} ×${knownTy.coef}</span>`
    : `<span class="chip">◆ ${t(lang,'outside hints','外面暗示')} ${lang==='zh'?hintTy.zh:hintTy.en} (${hintTy.weight}%, ×${hintTy.coef})?</span>`);
  for (const fid of st.revealed.flaws || []) {
    const f = FLAW_BY_ID[fid];
    chips.push(`<span class="chip bad">⚠ ${lang==='zh'?f.zh:f.en} −${Math.round(f.discount*1000)/10}%</span>`);
  }
  if (st.cutLevel > 0) chips.push(`<span class="chip gold">🪚 ${t(lang,'cut','切')} +${st.cutLevel} · ${t(lang,'value','价值')} ×${CUT_LADDER[st.cutLevel]}</span>`);
  if (st.riskCap != null) chips.push(`<span class="chip good">🕯 ${t(lang,'lamp line: risk ≤17%, sale −15%','灯下描裂：风险≤17%，售价八五折')}</span>`);
  if (st.freeNextCard) chips.push(`<span class="chip good">♻ ${t(lang,'next card free + extra reveal','下牌免费+多揭示')}</span>`);
  if (st.salvageSpot) chips.push(`<span class="chip gold">🧐 ${t(lang,'beauty in a cracked stone spotted','裂玉之美已点出')}</span>`);
  if (st.shields > 0) chips.push(`<span class="chip good">🛡 ${t(lang,`crack shields ×${st.shields}`,'裂纹护盾 ×'+st.shields)}</span>`);
  if (st.carved) chips.push(`<span class="chip gold">🔨 ${t(lang,`made · stone used ${st.carved.utilization}% · net ${fmt(st.carved.net)}`,`已加工 · 料子用掉 ${st.carved.utilization}% · 最后价钱 ${fmt(st.carved.net)}`)}</span>`);
  if (st.talkMult > 1) chips.push(`<span class="chip gold">👅 ${t(lang,'patter price','口技售价')} ×${st.talkMult}</span>`);
  if (st.nextRiskMod) chips.push(`<span class="chip good">🔴 ${t(lang,'laser guide −15% next cut','激光导线 下一刀-15%')}</span>`);
  if (st.rumor) chips.push(`<span class="chip gold">🗣 ${t(lang,'rumor of green (+18% bids)','绿意传闻（出价+18%）')}</span>`);
  if (s.lockedFloor > 0) chips.push(`<span class="chip good">🤝 ${t(lang,'floor locked','保底锁定')}: ${fmt(s.lockedFloor)}</span>`);
  return chips.slice(0,7).join('');
}

// Itemised valuation: gross -> each revealed flaw deduction -> net, plus
// the printed chance of flaws not yet opened (800 -> spot -300 -> 500).
function valuationHtml(s, lang) {
  const vb = valuationBreakdown(s);
  if (!vb) return '';
  const st = s.stone;
  const gross = Math.round(st.estimate / Math.max(0.08, vb.revealedFactor));
  let run = gross; const steps = [`${t(lang,'gross','没扣毛病前')} ${fmt(gross)}`];
  for (const fid of st.revealed.flaws) {
    const f = FLAW_BY_ID[fid];
    const cut = Math.round(run * f.discount); run -= cut;
    steps.push(`${lang==='zh'?f.zh:f.en} −${Math.round(f.discount*1000)/10}% (−${fmt(cut)}) → ${fmt(run)}`);
  }
  const hidden = vb.flawRows.filter((r) => !r.revealed)
    .map((r) => `${lang==='zh'?r.flaw.zh:r.flaw.en} ${r.chance}%→−${Math.round(r.flaw.discount*1000)/10}%`).join(' · ');
  const ty = vb.knownType || vb.hintType;
  return `<details class="formula valuation"><summary>◆ ${lang==='zh'?ty.zh:ty.en} · ${steps.join(' · ')}</summary><span>◆ ${lang==='zh'?ty.zh:ty.en} ${vb.knownType?t(lang,'confirmed','已确认'):t(lang,'outside hint','外面暗示')} · ${t(lang,'rarity','稀有度')} ${ty.weight}% · ${t(lang,'price multiple','价格倍数')} ×${ty.coef}</span>
    <span>${t(lang,'hidden flaw odds (base + colour + source + outside clues + clarity)','还没露出的毛病概率（基础+颜色+产地+外面线索+透亮程度）')}: ${hidden}</span></details>`;
}
function tableCenter(s, lang) {
  if (s.stone) {
    const st = s.stone;
    const paid = st.paid || st.asking;
    const up = st.estimate >= paid;
    return `<section class="table ${s.banner && s.banner.kind === 'crack' ? 'shake' : ''} ${s.banner && (s.banner.kind === 'cut' || s.banner.kind === 'saved') ? 'cut-flash' : ''}">
      <div class="stone-stage">
        ${stoneSvg(st, 208, lang)}
        <div class="stone-info">
          <h3>${esc(quarryName(lang,st.quarry))} ${t(lang,'uncut stone','没切的石头')} <span class="big-level q${qualityGrade(st.cutLevel, st.revealed.type || st.truth.type)}">+${st.cutLevel}</span></h3>
          <div class="big-value">${fmt(st.estimate)} <small>${t(lang,'taels','两')}</small></div>
          <div class="chips">${infoChips(s, lang)}</div>
          <div class="paid-line">${t(lang,'paid','买入')} ${fmt(paid)} · <span class="${up ? 'est-up' : 'est-down'}">${up ? '▲' : '▼'} ${fmt(Math.abs(st.estimate-paid))}</span></div>
          ${valuationHtml(s, lang)}
          <div class="progress">${[1, 2, 3, 4, 5].map((n) => `<i class="${st.cutLevel >= n ? 'on' : ''}" title="${esc(lang==='zh'?STAGES[n].zh:STAGES[n].en)}">+${n} ${esc(lang==='zh'?STAGES[n].zh.slice(3):STAGES[n].en.slice(3))}</i>`).join('')}</div>
          <div class="face-label">${st.cutLevel>=5?t(lang,` +5 brightest complete · value ×${CUT_LADDER[5]}`,`+5 顶级发光完成 · 价值 ×${CUT_LADDER[5]}`):t(lang,`stage +${st.cutLevel} progress ${st.stageProgress||0}/${STAGE_CUTS[st.cutLevel+1]} cuts → +${st.cutLevel+1} ${STAGES[st.cutLevel+1].en.slice(3)} · value ×${valueMult(st).toFixed(2)} → ×${CUT_LADDER[st.cutLevel+1]}`,`+${st.cutLevel} ${STAGES[st.cutLevel].zh.replace(/^\+\d /,'')} 进度 ${st.stageProgress||0}/${STAGE_CUTS[st.cutLevel+1]} 刀 → +${st.cutLevel+1} ${STAGES[st.cutLevel+1].zh.slice(3)} · 价值 ×${valueMult(st).toFixed(2)} → ×${CUT_LADDER[st.cutLevel+1]}`)}</div>
        </div>
      </div>
    </section>`;
  }
  const stones = s.stones.map((st, i) => {
    const price = Math.round(st.asking * (s.discountNext ? 0.85 : 1));
    return `<article class="shop-stone">
      ${stoneSvg(st, 86, lang)}
      <h3>${esc(quarryName(lang,st.quarry))}</h3>
      <div class="note">${esc(quarryNote(lang, st.quarryNote))} · ⚖ ${st.weight} ${t(lang,'jin','斤')}</div>
      <ul>${st.clues.slice(0,2).map((c) => `<li>${esc(clueText(lang,c))}</li>`).join('')}</ul>
      <div class="price">${fmt(price)} <small>${t(lang,'taels','两')}</small></div>
      <button class="buy-btn" data-action="buy" data-id="${i}" ${s.cash < price ? 'disabled' : ''}>
        ${s.cash < price ? t(lang,'Too dear','买不起') : t(lang,'Buy it · 1 🔔','买下 · 1 🔔')}</button>
    </article>`;
  }).join('');
  const locked = lockedTypes(s).slice(0, 3);
  const lockedStrip = locked.length ? `<div class="locked-strip">
      <span>${t(lang,'🔒 Grander colours beyond your level:','🔒 等级之外的更华丽种类：')}</span>
      ${locked.map((ty) => `<span class="locked-one" title="Lv.${ty.unlock}">🌑 ？？？ <small>Lv.${ty.unlock}</small></span>`).join('')}
</div>` : '';
  return `<section class="table">
    <h2>— ${t(lang,`${s.stones.length} blind stones · pick ${s.picksLeft} of ${s.stones.length} tonight · nobody can tell the colour from outside`,s.stones.length+' 块看不出颜色的石头 · 今晚 '+s.stones.length+' 选 '+s.picksLeft+' · 光看外面猜')} —</h2>
    <p class="blind-note">${t(lang,'All look grey outside — colour hidden. Outside clues hint, and lie. 🌙 After close, Madame Gu knocks.','外面全是灰的，颜色藏着。外面的线索只暗示，还会说谎。🌙 收摊后，顾清晏来敲门。')}</p>
    <div class="shop shop5">${stones || '<p style="text-align:center;font-size:19px">The stalls are empty. Close the night and face Uncle Nine.</p>'}</div>
    ${lockedStrip}
  </section>`;
}


// Five-outcome odds, side by side over one proportional colour band:
// rainbow great / green success / grey hold / orange fail / red destroy.
export function outcomeBand(lang, odds) {
  const cells = OUTCOMES.map((o) => `<span class="oc oc-${o.id}"><b>${odds[o.id]}%</b><small>${lang==='zh'?o.zh:o.en}</small></span>`).join('');
  const segs = OUTCOMES.map((o) => `<i class="oc-seg oc-${o.id}" style="width:${odds[o.id]}%"></i>`).join('');
  return `<div class="outcome-band"><div class="oc-cells">${cells}</div><div class="oc-bar">${segs}</div></div>`;
}

// Hover preview: what this card (or cut depth) does to the printed odds
// and the EV, computed on a clone. The band stretches before you commit.
export function previewFor(s, cardId) {
  if (!s.stone || s.stone.cutLevel >= MAX_CUT) return null;
  const st = { ...s.stone, revealed: { ...s.stone.revealed, flaws: [...(s.stone.revealed.flaws || [])] } };
  const cs = { ...s, stone: st, tools: [...s.tools], hand: [...s.hand] };
  switch (cardId) {
    case 'steady-saw': st.steadyNext = true; break;
    case 'chalk-line': st.riskMod -= 0.10; break;
    case 'laser-guide': st.nextRiskMod = (st.nextRiskMod || 0) - 0.15; break;
    case 'vein-map': st.veinMapped = true; break;
    case 'red-string': case 'stone-guard': st.shields = (st.shields || 0) + 1; break;
    case 'lamp-trace': st.riskCap = 17; break;
    case 'ice-shock': st.riskMod += 0.06; break;
    case 'silver-tongue': {
      if (st.talkTried) return null;
      const terms = talkTerms(s); const o = terms.outcomes;
      const mult = (o.great * terms.greatMult + o.success * terms.mult + o.hold
        + o.fail * (1 - terms.feeRate) + o.destroy * (1 - terms.feeRate * 2)) / 100;
      return { odds: cutOutcomes(s, CUT_DEPTHS[1]), ev: Math.round(st.estimate * mult),
               pct: Math.round((mult - 1) * 100), now: st.estimate };
    }
    default: return null;
  }
  const v = cutExpectedValue(cs, CUT_DEPTHS[1]);
  return v ? { odds: v.odds, ev: v.ev, pct: v.pct, now: v.now } : null;
}
const previewAttrs = (pv) => pv
  ? ` data-preview-odds='${JSON.stringify({ great: pv.odds.great, success: pv.odds.success, hold: pv.odds.hold, fail: pv.odds.fail, destroy: pv.odds.destroy })}' data-preview-ev="${pv.ev}" data-preview-pct="${pv.pct}" data-preview-now="${pv.now}"`
  : '';

function actionPanel(s, lang) {
  const best = bestOffer(s);
  const cuts = CUT_DEPTHS.map((d) => {
    const odds = s.stone ? cutOutcomes(s, d) : null;
    const disabled = !s.stone || s.stone.cutLevel >= MAX_CUT || s.bells < 1;
    const next = s.stone ? Math.min(MAX_CUT, s.stone.cutLevel + 1) : 1;
    const mini = odds ? OUTCOMES.map((o) => `<span class="oc-mini oc-${o.id}">${lang==='zh'?o.zh:o.en} ${odds[o.id]}%</span>`).join('') : '';
    const pv = s.stone && s.stone.cutLevel < MAX_CUT ? cutExpectedValue(s, d) : null;
    return `<button class="cut-btn" data-action="cut" data-id="${d.id}" ${disabled ? 'disabled' : ''}${previewAttrs(pv ? { odds: pv.odds, ev: pv.ev, pct: pv.pct, now: pv.now } : null)}>
      🪚 ${t(lang,d.name,({shave:'薄切',slice:'切开',split:'劈开'})[d.id])} ${s.stone?`${s.stone.stageProgress||0}/${STAGE_CUTS[next]}→`:''}+${next} ·1🔔<small>${t(lang,'stage','升阶')} ×${CUT_LADDER[next]}</small>
</button>`;
  }).join('');
  const bd = s.stone && s.stone.cutLevel < MAX_CUT ? cutOutcomes(s, CUT_DEPTHS[1]) : null;
  const terms = talkTerms(s);
  const ev = s.stone ? cutExpectedValue(s, CUT_DEPTHS[1]) : null;
  const evClass = !ev ? '' : ev.pct >= 10 ? 'ev-good' : ev.pct >= -5 ? 'ev-flat' : 'ev-bad';
  const evLine = ev ? `<div class="ev-line ${evClass}" title="${t(lang,'EV = five printed outcomes priced by value step + buyer certainty','期望 = 五档概率按价值阶梯定价 + 买家为确定性多付')}"><span>${t(lang,'NOW','现在')}</span><b>${fmt(ev.now)}</b><i>▸</i><span>${t(lang,'CUT EV','切刀期望')}</span><b class="ev-num">${fmt(ev.ev)}</b><b class="ev-pct">(${ev.pct >= 0 ? '+' : ''}${ev.pct}%)</b></div>` : '';
  const line = advisorLine(s);
  const advisor = s.stone ? `<div class="advisor-line adv-${line.kind}">🧭 ${esc(lang==='zh' ? line.zh : line.en)}</div>` : '';
  const formula = bd ? `<div class="formula"><b>🎲 ${t(lang,'Cut odds (Slice) = 100%','切刀概率（切开）= 100%')}</b>
    ${evLine}${outcomeBand(lang, bd)}
    <span>${t(lang,`danger pool fail+destroy = ${bd.danger}%: `,`危险池 失败+破坏 = ${bd.danger}%：`)}${bd.parts.map((x) => `${esc(lang==='zh'?x.zh:x.en)} ${x.v>0?'+':''}${x.v}%`).join(' · ')}</span></div>${advisor}` : advisor;
  const workshop = (() => {
    if (!s.stone) return '';
    const st = s.stone;
    if (st.carved) return `<details class="formula" open><summary>🔨 ${st.carved.flawWinBack>1?t(lang,'FLAW SALVAGED','绕开毛病挽回')+' · ':''}${t(lang,'Pieces made','做出的东西')} · ${t(lang,'stone used','料子用掉')} ${st.carved.utilization}% · ${t(lang,'waste','损耗')} ${100-st.carved.utilization}%</summary>
      <span>${st.carved.pieces.map((x)=>`${esc(lang==='zh'?x.zh:x.en)} ${fmt(x.value)}`).join(' · ')}</span>
      ${st.carved.flawWinBack>1?`<span>${t(lang,`carving around cracks ×${st.carved.flawWinBack.toFixed(2)} won back, waste ${Math.round((st.carved.dodgeWaste||0)*100)}%`,`绕开裂纹加工 ×${st.carved.flawWinBack.toFixed(2)} 挽回，损耗 ${Math.round((st.carved.dodgeWaste||0)*100)}%`)}</span>`:''}
      <span>${t(lang,'gross','总产出')} ${fmt(st.carved.gross)} − ${t(lang,'fee','加工费')} ${fmt(st.carved.fee)} = <b>${fmt(st.carved.net)}</b>${st.talkMult>1?` ×${st.talkMult} ${t(lang,'patter','口技')}`:''}</span></details>`;
    if (st.cutLevel < 1 && st.cutFace <= 0) return `<div class="formula"><b>🔨 ${t(lang,'Workshop: cut at least +1 first, then carve every part','加工坊：先切到 +1，再把每处料都用上')}</b></div>`;
    const btns = CARVE_TOOLS.map((tool) => {
      const plan = carvePlan(s, tool.id);
      return `<button class="carve-btn" data-action="carve" data-id="${tool.id}" ${s.bells<1?'disabled':''}>
        🔨 ${lang==='zh'?tool.zh:tool.name} ·1🔔<small>${t(lang,'stone used','料子用掉')} ${plan.utilization}% · ${t(lang,'net','最后价钱')} ${fmt(plan.net)} · ${t(lang,'fee','费')} ${fmt(plan.fee)}</small>
</button>`;
    }).join('');
    const wire = carvePlan(s, 'wire');
    return `<div class="workshop">
      <div class="carve-row">${btns}</div>
      <details class="formula"><summary>${t(lang,'stone used','料子用掉')} ${wire.utilization}% · ${t(lang,'net','最后价钱')} ${fmt(wire.net)}</summary><span> ${wire.parts.map((x)=>`${esc(lang==='zh'?x.zh:x.en)} ${x.v>0?'+':''}${x.v}`).join(' ')} · ${wire.pieces.map((x)=>`${esc(lang==='zh'?x.zh:x.en)} ${fmt(x.value)}`).join(' · ')}</span></details></div>`;
  })();
  const logHtml = s.log.slice(0, 1).map((l) => `<p class="${l.kind}">${esc(logText(lang,l.text))}</p>`).join('');
  return `<aside class="panel">
    <h2>🪚 ${t(lang,'Cut — or take the money','切一刀——还是落袋为安')}</h2>
    <div class="cut-row">${cuts}</div>${formula}${workshop}
    <button class="big-btn" data-action="sell-best" ${best ? '' : 'disabled'}>
      ${best ? `💰 ${best.status==='scrap' ? t(lang,'Scrap dealer buys it','碎玉回收收走') : `${t(lang,'Sell to','卖给')} ${esc(lang==='zh'&&ZH.buyers[best.id]?ZH.buyers[best.id][0]:best.name)}`} · ${fmt(best.offer)} ${t(lang,'taels','两')}` : t(lang,'💰 No bid yet — buy a stone','💰 还没出价——先买没切的石头')}</button>
  </aside>`;
}

export function cardHtml(id, action, index, disabled = false, lang = "en", s = null) {
  const c = CARD_BY_ID[id];
  const school = SCHOOLS[schoolOf(id)];
  const chainReady = s && action === 'card' && s.lastSchool === schoolOf(id) && s.stone;
  const pv = s && action === 'card' ? previewFor(s, id) : null;
  return `<button class="card school-${schoolOf(id)}${chainReady ? ' chain-ready' : ''}" style="--suit:${school.color};--suit-dark:${school.dark}"
    ${action ? `data-action="${action}" data-id="${index}"` : ''} ${disabled ? 'disabled' : ''}${previewAttrs(pv)}
    title="${esc(lang==='zh' ? school.zh + ' · ' + school.chainZh : school.en + ' · ' + school.chainEn)}">
    <div class="suit-band"><span>${school.glyph} ${lang==='zh'?school.zh:school.en}</span><span class="cost">${c.cost} 🔔</span></div>
    <div class="icon">${c.icon}</div>
    <h3>${esc(cardName(lang,c))}</h3>
    <p>${esc(cardText(lang,c))}</p>
    ${action === 'card' ? `<span class="key">${index + 1}</span>` : ''}
  </button>`;
}

function handHtml(s, lang) {
  const cards = s.hand.map((id, i) => {
    const c = CARD_BY_ID[id];
    const needsStone = !['second-opinion', 'bargain-song', 'borrowed-courage', 'patient-wait', 'tea'].includes(id);
    return cardHtml(id, 'card', i, s.bells < c.cost || (needsStone && !s.stone), lang, s);
  }).join('');
  const tools = s.tools.length
    ? `<div class="chips" style="justify-content:center">${s.tools.map((t) => `<span class="chip gold">${TOOL_BY_ID[t].icon} ${lang==='zh'&&ZH.tools[t]?ZH.tools[t][0]:TOOL_BY_ID[t].name}</span>`).join('')}</div>`
    : '';
  const counts = {};
  for (const id of s.hand) counts[schoolOf(id)] = (counts[schoolOf(id)] || 0) + 1;
  const combo = Object.entries(counts).filter(([, n]) => n >= 2)
    .map(([k, n]) => `<span class="combo-chip" style="--suit:${SCHOOLS[k].color}">${SCHOOLS[k].glyph} ${lang==='zh'?SCHOOLS[k].zh:SCHOOLS[k].en} ×${n}</span>`).join('');
  const chainHint = s.lastSchool && s.stone
    ? `<span class="chain-hint">${t(lang,'chain','连携')} ${SCHOOLS[s.lastSchool].glyph} ${lang==='zh'?SCHOOLS[s.lastSchool].chainZh:SCHOOLS[s.lastSchool].chainEn}</span>` : '';
  return `<section class="hand-wrap">
    <div class="hand-label">— ${t(lang,'your hand · 4 schools','你的手牌 · 四流派')} — ${combo}${chainHint} ${s.redrawUsed?'':`<button class="icon-btn" data-action="redraw">♻ ${t(lang,'free redraw','免费换手')}</button>`}</div>
    ${tools}
    <div class="hand">${cards}</div>
  </section>`;
}

function bannerHtml(s, lang) {
  if (!s.banner) return '';
  const q = s.banner.quality;
  const tag = q != null ? `<b class="quality-tag q${q}">◆ ${lang==='zh'?QUALITY_GRADES[q].zh:QUALITY_GRADES[q].en}</b> ` : '';
  const flash = q != null && q >= 2
    ? `<div class="quality-flash q${q}" aria-hidden="true"><i></i></div>` : '';
  return `${flash}<div class="banner ${s.banner.kind}${q != null ? ' quality q' + q : ''}">${tag}${esc(logText(lang,s.banner.text))}</div>`;
}

export function renderMarket(s, muted, lang) {
  const best = bestOffer(s);
  const rumors = [
    t(lang,'🌙 Market rumor: a plain grey stone tonight hides something glorious.','🌙 市集传闻：今晚一块平平无奇的灰石里，藏着华丽的东西。'),
    t(lang,'🌙 Market rumor: stone workers pay extra for beautiful cracks.','🌙 市集传闻：做玉的人愿为美丽的裂纹多付钱。'),
    t(lang,'🌙 Market rumor: nobody who stopped at +2 became a legend.','🌙 市集传闻：停在 +2 的人，没人成了传奇。'),
    t(lang,'🌙 Market rumor: the +5 crown has only ever been a silhouette.','🌙 市集传闻：+5 王冠至今只是个剪影。'),
  ];
  const guide = s.night === 1 && !s.stone && s.stats.bought === 0
    ? `<div class="banner night">${t(lang,'👉 Buy a stone, look at with cards, then sell — or cut +1 and climb.','👉 买一块没切的石头，用牌看石，然后卖掉——或切 +1 往上爬。')}</div>` : '';
  return `${hud(s, lang, muted)}${topActions(s, lang)}${guide}${bannerHtml(s, lang)}
    <section class="buyers">${s.buyers.map((b) => buyerCard(s, lang, b, best)).join('')}${sharkCard(s, lang)}</section>
    <div class="table-wrap">${tableCenter(s, lang)}${actionPanel(s, lang)}</div>
    ${handHtml(s, lang)}`;
}

// --- title hero: one stone, split by a single diagonal cut -----------------
// Left half: dull grey crust, no highlight at all. Right half: brightest green
// green cut heart. The contrast is the whole pitch: plain outside, glory in.
function heroStoneSvg() {
  const dust = Array.from({ length: 34 }, (_, i) => {
    const x = 210 + ((i * 53) % 150), y = 40 + ((i * 37) % 200);
    return `<circle class="hero-dust" cx="${x}" cy="${y}" r="${1.4 + (i % 3)}" style="animation-delay:${-(i * 0.7).toFixed(1)}s"/>`;
  }).join('');
  const heroStars = [[300,34,15],[248,58,9],[336,96,11],[282,150,8],[330,206,12],[238,224,9],[196,40,8],[356,158,8]]
    .map(([x,y,r],i)=>starPath(x,y,r,i%3?'#fffbe8':'#ffe9a8','fx-star hero-glory-fx',(-i*0.83).toFixed(2))).join('');
  const heroRays = `<g class="fx-rays hero-glory-fx" opacity="0.42">${Array.from({length:12},(_,i)=>{
    const a=i/12*Math.PI*2,w=0.04,cx=252,cy=142;
    return `<path d="M${(cx+Math.cos(a-w)*52).toFixed(1)} ${(cy+Math.sin(a-w)*46).toFixed(1)} L${(cx+Math.cos(a)*196).toFixed(1)} ${(cy+Math.sin(a)*168).toFixed(1)} L${(cx+Math.cos(a+w)*52).toFixed(1)} ${(cy+Math.sin(a+w)*46).toFixed(1)} Z" fill="${i%2?'#ffe9a8':'#2eff9e'}"/>`;}).join('')}</g>`;
  return `<svg class="hero-stone" viewBox="0 0 380 290" role="img" aria-label="uncut stone split open to brightest green">
  <defs>
    <linearGradient id="crust" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6b675c"/><stop offset=".55" stop-color="#4c4941"/><stop offset="1" stop-color="#37352f"/>
    </linearGradient>
    <linearGradient id="mist" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#8a9a7d" stop-opacity="0"/><stop offset="1" stop-color="#b9e8c8" stop-opacity=".55"/>
    </linearGradient>
    <radialGradient id="heart" cx=".38" cy=".3" r=".95">
      <stop offset="0" stop-color="#7dffc4"/><stop offset=".35" stop-color="#19d97e"/>
      <stop offset=".72" stop-color="#07975a"/><stop offset="1" stop-color="#045c36"/>
    </radialGradient>
    <linearGradient id="blade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fffbe8"/><stop offset=".5" stop-color="#ffe9a8"/><stop offset="1" stop-color="#fffbe8" stop-opacity=".15"/>
    </linearGradient>
    <radialGradient id="glow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#2eff9e" stop-opacity=".34"/><stop offset="1" stop-color="#2eff9e" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="heroSheen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fffbe8" stop-opacity=".65"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="heroPillar" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2eff9e" stop-opacity="0"/><stop offset=".5" stop-color="#2eff9e" stop-opacity=".22"/><stop offset="1" stop-color="#ffe9a8" stop-opacity=".34"/>
    </linearGradient>
    <filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5"/></filter>
    <clipPath id="stoneClip"><path d="M96 44 L196 22 L286 52 L338 118 L322 206 L246 252 L138 258 L66 206 L48 118 Z"/></clipPath>
  </defs>
  <path class="fx-pillar hero-glory-fx" d="M216 272 L242 -30 L292 -30 L330 272 Z" fill="url(#heroPillar)"/>
  ${heroRays}
  <ellipse class="hero-glow" cx="238" cy="140" rx="150" ry="118" fill="url(#glow)"/>
  <ellipse class="fx-aura hero-glory-fx" cx="252" cy="142" rx="158" ry="124" fill="url(#glow)"/>
  <g class="fx-ring hero-glory-fx"><ellipse cx="216" cy="142" rx="188" ry="140" fill="none" stroke="#f3c95c" stroke-width="1.8" stroke-dasharray="3 10" opacity="0.8"/></g>
  <g class="fx-ring fx-ring-rev hero-glory-fx"><ellipse cx="216" cy="142" rx="168" ry="126" fill="none" stroke="#2eff9e" stroke-width="1.2" stroke-dasharray="16 8" opacity="0.6"/></g>
  <ellipse class="hero-halo" cx="196" cy="142" rx="172" ry="128" fill="none" stroke="#ffe9a8" stroke-width="2"/>
  <ellipse class="hero-halo halo2" cx="196" cy="142" rx="150" ry="110" fill="none" stroke="#2eff9e" stroke-width="1.4"/>
  <ellipse cx="196" cy="268" rx="138" ry="13" fill="#02120a" opacity=".62"/>
  <ellipse class="hero-reflect" cx="252" cy="264" rx="84" ry="7" fill="#19d97e" opacity=".16"/>
  <g class="hero-float">
    <g clip-path="url(#stoneClip)">
      <path d="M40 10 L206 10 L150 280 L40 280 Z" fill="url(#crust)"/>
      <path d="M150 10 L232 10 L176 280 L96 280 Z" fill="url(#mist)"/>
      <path d="M206 10 L360 10 L360 280 L150 280 Z" fill="url(#heart)"/>
      <path d="M206 10 L286 52 L246 150 L176 280 L150 280 Z" fill="#ffffff" opacity=".07"/>
      <path d="M286 52 L338 118 L322 206 L246 252 L246 150 Z" fill="#023d24" opacity=".28"/>
      <ellipse cx="258" cy="104" rx="52" ry="20" fill="#eafff2" opacity=".34" filter="url(#soft)" transform="rotate(-18 258 104)"/>
      <ellipse cx="292" cy="188" rx="38" ry="14" fill="#c9ffe0" opacity=".22" filter="url(#soft)" transform="rotate(14 292 188)"/>
      <path d="M214 66 q34 22 58 10 M228 150 q40 -8 66 18 M206 214 q30 -20 58 -12" stroke="#eafff2" stroke-width="5" fill="none" opacity=".18" filter="url(#soft)"/>
      <path d="M232 40 l18 44 l-12 30 l26 42 M300 84 l-20 34 l16 40" stroke="#f3c95c" stroke-width="2.2" fill="none" opacity=".85"/>
      <path d="M84 78 l26 14 M70 150 l34 -8 M104 214 l28 -18" stroke="#2c2a25" stroke-width="3" fill="none" opacity=".5"/>
    </g>
    <g class="hero-glory">
      <path d="M206 10 L360 10 L360 280 L150 280 Z" fill="url(#heart)" opacity=".55" clip-path="url(#stoneClip)"/>
      <path d="M232 40 l18 44 l-12 30 l26 42 M300 84 l-20 34 l16 40 M196 96 l30 26 l-8 34" stroke="#ffe9a8" stroke-width="3.4" fill="none" stroke-linecap="round"/>
      <path d="M214 66 q34 22 58 10 M228 150 q40 -8 66 18" stroke="#ffffff" stroke-width="7" fill="none" opacity=".35" filter="url(#soft)"/>
      <ellipse cx="272" cy="72" rx="34" ry="10" fill="#fff7d6" opacity=".85" transform="rotate(-24 272 72)"/>
      <ellipse cx="252" cy="58" rx="46" ry="24" fill="#c99aff" opacity=".30" filter="url(#soft)"/>
      <ellipse cx="300" cy="210" rx="30" ry="16" fill="#ff9a7a" opacity=".18" filter="url(#soft)"/>
      <g clip-path="url(#stoneClip)">
        <ellipse class="fx-fluor" cx="262" cy="96" rx="52" ry="26" fill="#eafff2" opacity=".34" filter="url(#soft)"/>
        <ellipse class="fx-fluor" style="animation-delay:-3.1s" cx="292" cy="190" rx="44" ry="22" fill="#c99aff" opacity=".30" filter="url(#soft)"/>
        <g class="fx-irid" opacity="0.5">${['#2eff9e','#4fc3e8','#7a9dff','#c792ff','#ff7ad9','#ffb340','#ffe95c'].map((c,i)=>`<path d="M${120+i*36} 290 L${240+i*36} -20 L${264+i*36} -20 L${144+i*36} 290 Z" fill="${c}"/>`).join('')}</g>
        <g class="fx-sheen"><path d="M70 290 L250 -20 L318 -20 L138 290 Z" fill="url(#heroSheen)"/></g>
        <g class="fx-sheen fx-sheen2"><path d="M70 290 L250 -20 L274 -20 L94 290 Z" fill="url(#heroSheen)" opacity=".7"/></g>
      </g>
    </g>
    ${heroStars}
    <path d="M96 44 L196 22 L286 52 L338 118 L322 206 L246 252 L138 258 L66 206 L48 118 Z" fill="none" stroke="#141a15" stroke-width="3"/>
    <path class="hero-blade" d="M206 8 L150 282" stroke="url(#blade)" stroke-width="5" stroke-linecap="round"/>
    <path d="M206 8 L150 282" stroke="#ffffff" stroke-width="1.4" opacity=".9"/>
    <g class="hero-veil" clip-path="url(#stoneClip)">
      <path d="M40 10 L206 10 L150 280 L40 280 Z" fill="#5d6b5c" opacity=".92"/>
      <path d="M84 78 l26 14 M70 150 l34 -8 M104 214 l28 -18" stroke="#39443a" stroke-width="3" fill="none" opacity=".55"/>
    </g>
    <g class="hero-mist" clip-path="url(#stoneClip)">
      <path d="M206 10 L360 10 L360 280 L150 280 Z" fill="#4e7a5b" opacity=".38"/>
    </g>
    ${dust}
  </g>
</svg>`;
}

export function renderTitle(s, muted, lang, save = null, confirmRestart = false) {
  return `<main class="title-screen v3 lang-${lang}${save ? ' has-save' : ''}">
    <div class="title-topbar">
      <span class="title-kicker">${t(lang,'ROUGH JADE · RISING DEBT · THIRTY NIGHTS','玉脉 · 递增债务 · 三十个夜晚')}</span>
      <span class="title-tools">
        <button class="icon-btn" data-action="help">${t(lang,'How to play','玩法')}</button>
        <button class="icon-btn" data-action="demo">${t(lang,'Demo','演示')}</button>
        <button class="icon-btn" data-action="mute">${muted ? t(lang,'Sound off','静音') : t(lang,'Sound on','声音')}</button>
        <button class="icon-btn lang-btn" data-action="lang">${lang==='zh'?'EN':'中文'}</button>
      </span>
    </div>
    <h1 class="title-logo">${lang==='zh' ? '玉脉 · VEINCUT' : 'VEINCUT'}<span class="yu-seal">玉</span></h1>
    <p class="title-subtitle">${t(lang,'APPRAISE · SLICE · OUTLIVE THE DEBT','鉴玉 · 落刀 · 熬过高利贷')}</p>
    <p class="hook">${t(lang,'Dull crust outside. Bright fortune within. <b>Dare another cut?</b>','灰外皮藏着绿，一刀定魂。<b>再切一阶，还是见好就收？</b>')}</p>
    <div class="hero-stage" tabindex="0" role="button" aria-label="${t(lang,'Hover or tap the plain stone to glimpse what sleeps inside','悬停或轻触这块平凡没切的石头，看看它真正的样子')}">${heroStoneSvg()}</div>
    <p class="hero-hint">${t(lang,'✦ Half grey, half glory — hover to wake it ✦','✦ 半灰半华丽——悬停唤醒它 ✦')}</p>
    <div class="tier-marks" aria-hidden="true">
      <span>${t(lang,'plain grey crust','灰扑扑的石头')}</span><i>─</i>
      <span class="tier-mid">${t(lang,'brightest cut','顶级亮绿切开面')}</span><i>─</i>
      <span class="tier-unknown">？？？</span>
    </div>
    ${save ? `<button class="enter-btn continue-btn" data-action="continue"><span class="enter-sheen"></span>▶ ${t(lang,`Continue · Night ${save.night}/${TOTAL_NIGHTS} · ${fmt(save.cash)} taels · ${fmt(save.due)} due tonight`,`继续游戏 · 第 ${save.night}/${TOTAL_NIGHTS} 夜 · 现金 ${fmt(save.cash)} 两 · 今晚还 ${fmt(save.due)} 两`)}</button>
    <button class="restart-btn${confirmRestart ? ' armed' : ''}" data-action="restart">${confirmRestart
      ? t(lang,'⚠ Tap again to erase the save and start over','⚠ 再点一次，清掉存档重新开始')
      : t(lang,'↻ Start over (erases save)','↻ 重新开始（清掉存档）')}</button>`
    : `<button class="enter-btn" data-action="start"><span class="enter-sheen"></span><span class="enter-knife">🪚</span>${t(lang,'ENTER MARKET','入市落刀')}</button>`}
    <p class="title-prologue">${t(lang,'<b>Before:</b> he borrowed until his wife and child left, then sank into the dark. Tonight he swears to change — pin the warning to the table, and repay Uncle Nine cut by cut.','<b>前情：</b>他欠下巨债，妻离子散，一度堕入黑暗。今夜他决定痛改前非——先把警示贴上桌，再一刀一刀还清九叔。')}</p>
    <div class="title-vow">${vowNote(lang)}</div>
    <div class="ledger-line">${t(lang,'31 cards · 4 schools ◆ 6 buyers ◆ 11 jade colours ◆ 17 cuts ◆ 30 nights','31 张牌 · 四流派 ◆ 6 位买家 ◆ 11 类玉石 ◆ 17 刀 ◆ 30 夜')}</div>
    <p class="title-fine">${t(lang,`Uncle Nine collects every night — 200 taels night 1, 5,000 by night 10, 100,000 by night 30. However much you earn, the interest eats faster. All taels fictional.`,`九叔每晚收钱——第 1 夜 200 两，第 10 夜 5,000 两，第 30 夜 100,000 两。你挣得再多，利息吃得更快。银两全是虚构。`)}</p>
  </main>`;
}


// Madame Gu's knock: generated portrait of the adult night-market broker —
// deep-red qipao, folding fan, lacquer box, warm lantern backlight.
// Sexy and tempting by allure and control, never explicit. One clean screen.
export function visitorPortraitSvg() {
  return `<img class="visitor-portrait" src="${ART['madame-gu.jpg']}" alt="Madame Gu Qingyan, alluring night-market broker in a deep-red qipao, fan half-covering her smile, offering a lacquer box">`;
}
export function renderVisitor(s, muted, lang) {
  const line = visitorLine(s);
  const phase = visitorPhase(s.night);
  const phaseTag = { gift: t(lang,'a gift, she says','她说，是礼物'), trust: t(lang,'a friend’s price','友情价'),
                     tempt: t(lang,'a tempting offer','诱人的提议'), drain: t(lang,'tonight only…','仅限今晚……') }[phase];
  const offers = s.visitorOffers.map((o, i) => `
    <button class="visitor-offer${o.trap ? ' trap' : ''}" data-action="visitor" data-id="${i}" ${s.cash < o.cost ? 'disabled' : ''}>
      <div class="vo-icon">${o.icon}</div>
      <h3>${esc(lang === 'zh' ? o.zh : o.en)}</h3>
      <p>${esc(lang === 'zh' ? o.descZh : o.descEn)}</p>
      <div class="vo-terms">${esc(lang === 'zh' ? o.termsZh : o.termsEn)}</div>
      <div class="vo-cost">${o.cost === 0 ? t(lang,'FREE','免费') : fmt(o.cost) + ' ' + t(lang,'taels','两')}</div>
    </button>`).join('');
  return `${hud(s, lang, muted)}${bannerHtml(s, lang)}
    <main class="visitor-screen">
      <div class="visitor-left">${visitorPortraitSvg()}
        <div class="visitor-name">${lang === 'zh' ? VISITOR.zh : VISITOR.en}<small>${lang === 'zh' ? VISITOR.titleZh : VISITOR.titleEn} · ${phaseTag}</small></div>
      </div>
      <div class="visitor-right">
        <h1>🌙 ${t(lang,'A knock before sleep','睡前敲门')}</h1>
        <p class="visitor-line">${esc(lang === 'zh' ? line.zh : line.en)}</p>
        <p class="vow-echo">${t(lang,'She smiles and sells. The note pinned to your table watches in silence.','她笑着推销，桌角那张警示纸却在静静看着你。')}</p>
        <div class="visitor-offers">${offers}</div>
        <button class="ghost-btn visitor-refuse" data-action="visitor-refuse">🚪 ${t(lang,'Refuse politely (her prices +8% next time)','礼貌拒绝（她下次涨价 8%）')}</button>
        <p class="visitor-fine">${t(lang,`Cash ${fmt(s.cash)} taels · tomorrow Uncle Nine collects ${fmt(DEBT_SCHEDULE[s.night] || 0)} · every price and chance above is printed before you choose.`,`现金 ${fmt(s.cash)} 两 · 明晚九叔收 ${fmt(DEBT_SCHEDULE[s.night] || 0)} 两 · 上面价格概率都明示，选前看清。`)}</p>
      </div>
    </main>`;
}

export function renderReward(s, muted, lang) {
  const choices = s.rewardChoices.map((choice, i) => {
    if (choice.kind === 'tool') {
      const tool = TOOL_BY_ID[choice.id];
      return `<button class="tool-choice" data-action="reward" data-id="${i}">
        <div class="tag">🛠 ${t(lang,'tool · keeps forever','工具 · 永久保留')}</div><div class="icon">${tool.icon}</div>
        <h3>${esc(lang==='zh'&&ZH.tools[tool.id]?ZH.tools[tool.id][0]:tool.name)}</h3><p>${esc(lang==='zh'&&ZH.tools[tool.id]?ZH.tools[tool.id][1]:tool.text)}</p></button>`;
    }
    return cardHtml(choice.id, 'reward', i, false, lang);
  }).join('');
  return `${hud(s, lang, muted)}${bannerHtml(s, lang)}
    <main class="overlay">
      <h1 style="font-size:44px">🌙 ${t(lang,`Night ${s.night} survived`,`第 ${s.night} 夜活下来了`)}</h1>
      <p class="story">${t(lang,`Uncle Nine counted his taels and left. You have <b>${fmt(s.cash)} taels</b>; tomorrow night he collects <b>${fmt(DEBT_SCHEDULE[s.night]||0)} taels</b>. Grow stronger: take one.`,`九叔数完银两走了。你有 <b>${fmt(s.cash)} 两</b>；明晚他收 <b>${fmt(DEBT_SCHEDULE[s.night]||0)} 两</b>。变强一点：选一个。`)}</p>
      <div class="reward-row">${choices}</div>
    </main>`;
}

function bestStoneText(s, lang) { if (!s.stats.bestStone) return ''; const [quarry, typeId] = s.stats.bestStone.split('|'); const ty = JADE_TYPE_BY_ID[typeId]; return ty ? `${quarryName(lang, quarry)} · ${lang==='zh'?ty.zh:ty.en}` : s.stats.bestStone; }
export function renderEnd(s, muted, lang) {
  const win = s.screen === 'win';
  const confetti = win
    ? `<div class="confetti">${Array.from({ length: 70 }, (_, i) =>
        `<i style="left:${(i * 37) % 100}%;background:${['#00e676', '#ffb340', '#ff5252', '#4fc3e8'][i % 4]};
          animation-duration:${2.4 + (i % 7) * 0.35}s;animation-delay:${(i % 11) * 0.14}s"></i>`).join('')}</div>`
    : '';
  return `${confetti}
    <main class="overlay end-screen ${win ? 'win-screen' : 'loss-screen'}">
      <div class="end-emblem">${win ? '🏆' : '🧾'}</div>
      <h1 class="${win ? 'win' : 'loss'}">${win ? t(lang,'THIRTY NIGHTS — THE BOOK BURNS','三十夜——账本烧了') : t(lang,'UNCLE NINE TAKES THE STALL','九叔收走摊子')}</h1>
      <p class="story">${esc(logText(lang,s.endReason))}</p>
      <p class="vow-echo end">${win
        ? t(lang,'The warning note is still on the table. This time, he kept enough of it to walk away.','那张警示纸还贴在桌角。这一次，他总算守住了足够多，得以转身离开。')
        : t(lang,'The warning note is still on the table — “No gambling” — under Uncle Nine’s ledger.','那张警示纸还贴在桌角——“拒绝赌博”——压在九叔的账本底下。')}</p>
      <p class="debt-warning">${win
        ? t(lang,'⚠ You escaped — this once, in a fictional market. In real life there is no +5 cut waiting: never borrow from a loan shark.','⚠ 你逃出来了——只是在虚构市集里这一次。现实里没有 +5 顶级石头等着你：永远不要借高利贷。')
        : t(lang,'⚠ However much you earn, however lucky you are, a loan shark eats it all in the end. Never borrow at shark rates — the debt always grows faster than you do.','⚠ 无论你多能挣钱、运气多好，高利贷最后都会把你吃干抹净。永远不要借高利贷——债务永远比你长得快。')}</p>
      <div class="bill-stamp ${win?'paid':'default'}">${win?t(lang,'CLEARED ✓','已清 ✓'):s.shortBy?t(lang,`SHORT BY ${fmt(s.shortBy)}`,'差 '+fmt(s.shortBy)):t(lang,'DEFAULT','违约')}</div>
      <div class="stats">
        <div class="num"><b>${fmt(s.cash)}</b><span>${t(lang,'taels left','剩余银两')}</span></div>
        <div class="num"><b>${fmt(s.totalPaid)}</b><span>${t(lang,'debt repaid','已还债务')}</span></div>
        <div class="num"><b>${s.stats.sold}</b><span>${t(lang,'stones sold','卖出没切的石头')}</span></div>
        <div class="num"><b>${s.stats.cuts}</b><span>${t(lang,'cuts made','切刀次数')}</span></div>
        <div class="num"><b>${s.stats.cracksHit}</b><span>${t(lang,'cracks suffered','裂石次数')}</span></div>
        <div class="num"><b>${fmt(s.stats.bestSale)}</b><span>${t(lang,'best sale','最高成交')}${s.stats.bestStone ? ` · ${esc(bestStoneText(s, lang))}` : ''}</span></div>
        <div class="num"><b>+${s.stats.maxCut}</b><span>${t(lang,'highest cut','最高切阶')}</span></div>
        <div class="num"><b>×${s.stats.bestPremium.toFixed(1)}</b><span>${t(lang,'best premium','最高多卖的倍数')}</span></div>
        <div class="num"><b>${s.album.newly.length}</b><span>${t(lang,'rumored treasures stirred','传闻宝物苏醒')}</span></div>
      </div>
      <div class="title-actions">
        <button class="start-btn" data-action="start">${t(lang,'↻ Another thirty nights','↻ 再来三十夜')}</button>
        <button class="secondary-btn" data-action="title">${t(lang,'Title screen','标题屏')}</button>
      </div>
    </main>`;
}

export function renderHelp(s, muted, lang) {
  if (lang === 'zh') {
    return `<main class="overlay help">
    <h1>🏮 玉脉 · VEINCUT · 玩法</h1>
    <p><b>前情：</b>他欠下巨债，妻离子散，一度堕入黑暗，决定痛改前非，在桌角贴下亲手写的警示——“努力还债 · 拒绝赌博”。讽刺的是，他只能靠赌玉还高利贷；每晚收摊后，顾清晏还会来敲门诱惑他。</p>
    <h2>每晚循环</h2>
    <p>你有 <b>11 个夜市铃</b> 🔔。买一块没切的石头（1 铃），用手牌看石，然后决定：<b>趁买家出价还在时卖掉</b>，或<b>切一刀</b>看估价飙升——或听见隐藏裂纹劈开它。铃用完或收摊时，<b>九叔来收钱</b>。三十个晚上：<b>第 1 夜只要 200 两，开出 200 的玉就没事；第 10 夜已要 5,000 两；第 30 夜每天要 100,000 两。</b>撑满 30 夜赎身，剩 ${fmt(CHAMPION_GOAL)}+ 两拿下冠军石。</p>
    <h2>读石</h2>
    <ul>
      <li>外皮线索多半是真的，但外皮有三分之一时候说谎。</li>
      <li>四流派：◆ 青鉴皮看石 · ▲ 金稳刀稳切护石 · ● 紫巧工加工变现 · ■ 朱口技抬价。同流派连打两张触发连携（看得更准/危险-3%/价值+3%/出价+4%）。悬停牌面可预览概率带与期望变化。</li>
      <li>买家各有一喜一厌胶囊（如 ★紫色+30% ✕有毛病-20%），命中点亮并真实改出价。切刀区明示 NOW 现在估价 ▸ CUT EV 切刀期望与一行刀意建议。</li>
      <li>五阶段 <b>+1 到 +5</b>，每阶要多次小切（2/3/3/4/5 刀）才升阶：每小刀价值小涨，集满升阶大涨变华丽。<b>裂纹概率公式逐项明示</b>（基础+深度+裂纹提示−看石−道具），掷骰就是这个数。切好后进<b>加工坊</b>：大件、手镯中间料、珠子、吊坠、边角小件、碎玉全用上，料子用掉公式明示，工具影响料子用掉/加工费/破损概率，护盾可抵加工破损。护盾抵挡一次裂石保进度；高超口技 60% 售价 ×1.35，失败赔估价 6%。</li>
      <li><b>灯下留痕</b>封顶裂风险 17%，售价八五折。<b>错刀借力</b>让下一张牌免费多揭示。<b>行家点睛</b>让做玉的人为裂玉多付最高 35%。</li>
      <li><b>每晚 5 选 2 盲选</b>：五块没切的石头统一灰扑扑的石头，看不出种类，只能靠外皮线索赌，看石开窗才露真容。前期只有普通灰绿和鲜亮绿；切石加工卖石涨经验，天数越高等级上限越高，花钱升级解锁紫色、红色、黑色透绿、紫绿双色、最亮的绿等更华丽更贵的类型进池子——依然不标注哪块是哪类。</li>
      <li><b>11 类玉石</b>：灰绿普通到最亮的绿，还有紫色、紫绿双色、红色黄色、黑色透绿、清透蓝绿、绿色丝纹、白色清透，稀有度与价格倍数明示，外皮暗示种类、看石确认。<b>毛病狠降价</b>：黑点 -37.5%（800→500）、白色雾块 -25%、脏色块 -45%、细裂纹 -50%、大裂 -62.5%（800→300），叠加到残值下限；概率公式逐项明示，加工绕开裂纹加工可挽回部分但损耗料。</li>
      <li><b>睡前敲门</b>：收摊后掮客顾清晏来推销三件道具选一或拒绝——护盾、未开双倍赌约（55% 翻倍，输了明晚 3 选 1）、已切五刀的石头等，价格概率明示。前期她送礼帮忙，后期她劝你用一半现金买最贵的大石头/神秘盒——期望为负，拒绝只涨价。小心被诱惑掏空。</li>
      <li>传闻说<b>五档华丽</b>藏在平凡没切的石头里。切出好石会唤醒它们；发现会被记住，悄悄垫高起手银两。没人会给你看清单。</li>
      <li>买家为确定性付钱：切开面比神秘更值钱。赌徒除外。每晚可免费换手一次。</li>
    </ul>
    <h2>读买家</h2>
    <p>出价牌面朝上：名字、出价、耐心 🔔 与情绪。犹豫、切出坏消息、炒太热，他们会<b>撤价</b>。对冲承诺是唯一不会走的出价。</p>
    <h2>债务是时钟</h2>
    <p>还款公式：第 1–10 夜 200 × 1.430^(夜−1)（每晚 +43%），第 10–30 夜 5,000 × 1.162^(夜−10)（每晚 +16.2%）；市价只涨 +39.5% / +14%，永远慢一步——挣得再多也被利息吃掉。买家耐心随天数变薄、出价波动变大、借钱利率从 ×1.16 涨到 ×1.45。借钱上限为今晚还款的 60%，借来的钱最贵。每三夜选牌或工具构筑牌库。<b>警示：现实里不要借高利贷。</b></p>
    <h2>按键</h2>
    <div class="keys"><span>1–6 出牌</span><span>B 买石</span><span>C 切开</span><span>S 卖最高价</span><span>L 借钱</span><span>Enter 收摊</span><span>H 玩法</span><span>M 静音</span></div>
    <p style="margin-top:14px"><i>银两、没切的石头、放贷的全是虚构。没有真钱输赢。</i></p>
    <div class="title-actions"><button class="start-btn" data-action="back">← 回市集</button></div>
  </main>`;
  }
  return `<main class="overlay help">
    <h1>🏮 How to play VEINCUT</h1>
    <p><b>Before:</b> he borrowed until his wife and child left, sank into the dark, then swore to change and pinned his own warning to the table — “Work. Repay. No gambling.” The irony: only gambling on jade can repay the loan shark, and every night Madame Gu knocks to tempt him.</p>
    <h2>The loop, every night</h2>
    <p>You have <b>11 market bells</b> 🔔. Buy a uncut stone (1 bell), look at it with your hand of
      cards, then decide: <b>sell it to a buyer while their bid stands</b>, or <b>cut it</b> and watch
      the estimate soar — or hear the hidden crack vein split it. When the bells run out or you close
      the stall, <b>Uncle Nine collects</b>. Thirty nights: <b>night 1 asks only 200 taels — open a
      200-tael stone and you are fine; night 10 already asks 5,000; night 30 asks 100,000 every night.</b>
      Survive all 30 to burn the book; finish with ${fmt(CHAMPION_GOAL)}+ taels to take the Champion Stone.</p>
    <h2>Reading a stone</h2>
    <ul>
      <li>Outside clues lean true, but the outside lies about a third of the time.</li>
      <li>Four schools: ◆ APPRAISE reads the stone · ▲ STEADY guards the cut · ● CRAFT carves and cashes · ■ PATTER moves bids. Two of one school back to back triggers its chain bonus (+info / danger −3% / value +3% / bids +4%). Hover a card to preview the odds band and EV move.</li>
      <li>Every buyer wears one love + one hate capsule (★ VIOLET +30%, ✕ FLAWED −20%): a hit lights gold and really moves the offer. The cut panel prints NOW ▸ CUT EV and a one-line advisor.</li>
      <li>Five stages <b>+1 to +5</b>, each needing several small cuts (2/3/3/4/5): every cut nudges value up, filling a stage jumps it grander. Every cut is a <b>five-outcome gamble printed to 100%</b> — GREAT / SUCCESS / HOLD / FAIL / DESTROY side by side over one colour band; the danger pool formula is printed term by term (stage + depth + hint − looking + colour + flaws − items) and the band is exactly the roll. Then the <b>workshop</b>: big piece, bangle centre, beads, pendant, small leftovers and broken bits — stone used formula printed, tools trade stone used, fee and breakage, shields block workshop breaks. Shields block one destroy and hold the progress; carving and Silver Tongue roll the same five printed outcomes.</li>
      <li><b>Lamp Trace</b> caps crack risk at 17% for a 15% sale discount. <b>Offcut Leverage</b> makes the next card free with extra reveal. <b>Connoisseur's Eye</b> makes stone workers pay up to +35% for cracked salvage.</li>
      <li><b>The knock before sleep</b>: after close, broker Madame Gu offers three wares — shield, uncut double wager (55% ×2, lose and tomorrow is 3-pick-1), a stone already cut 5 times — prices and odds printed. Early she gives gifts; late she urges half your cash into a priciest big stone or mystery box at negative expectation. Refusing only raises her prices. Do not be emptied by temptation.</li>
      <li>Market rumor says <b>five glory stages</b> of carved treasure hide in plain stones. Cutting finer stone stirs them awake; what you uncover is remembered between runs and quietly fattens your starting purse. Nobody will show you the list.</li>
      <li>Buyers pay for certainty: a cut-open face bids higher than a mystery. Gamblers are the exception.</li>
    </ul>
    <h2>Reading the buyers</h2>
    <p>Their bid cards are face up: name, offer, patience 🔔. Hesitate, cut bad news, or hype them too
      hard and they <b>withdraw</b>. A locked hedge pledge is the only bid that cannot walk away.</p>
    <h2>Debt is the clock</h2>
    <p>Debt formula: nights 1–10, 200 × 1.430^(night−1) (+43%/night); nights 10–30,
      5,000 × 1.162^(night−10) (+16.2%/night). Market prices rise only +39.5% / +14% — always one step
      slower, so however much you earn, interest eats the difference. Buyer patience thins, bid swings
      widen, and the borrow rate climbs ×1.16 → ×1.45. Borrowing is capped at 60% of tonight's payment;
      borrowed money is the most expensive money. Every third night, take a card or tool.
      <b>Warning: in real life, never borrow from a loan shark.</b></p>
    <h2>Keys</h2>
    <div class="keys"><span>1–6 play card</span><span>B buy first affordable</span><span>C slice cut</span>
      <span>S sell best bid</span><span>L borrow</span><span>Enter close / confirm</span><span>H help</span><span>M mute</span></div>
    <p style="margin-top:14px"><i>All taels, stones and loan sharks are fictional. No real money is wagered, won or lost.</i></p>
    <div class="title-actions"><button class="start-btn" data-action="back">← Back to the market</button></div>
  </main>`;
}
