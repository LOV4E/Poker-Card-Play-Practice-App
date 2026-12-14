// 斗地主牌型规则
const RANK_TXT = { 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '小王', 17: '大王' };
const TXT2V = { '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14, '2': 15 };

const TYPES = [
  { key: 'single',   name: '单张',     rule: '任意一张牌。',                                            ex: '8♠' },
  { key: 'pair',     name: '对子',     rule: '两张点数相同的牌。',                                      ex: '8♠ 8♥' },
  { key: 'triple',   name: '三张',     rule: '三张点数相同的牌（三不带）。',                            ex: '8♠ 8♥ 8♣' },
  { key: 'triple1',  name: '三带一',   rule: '三张相同的牌 + 任意一张单牌。',                           ex: '8♠ 8♥ 8♣ 5♦' },
  { key: 'triple2',  name: '三带一对', rule: '三张相同的牌 + 一个对子。',                               ex: '8♠ 8♥ 8♣ 5♦ 5♠' },
  { key: 'straight', name: '顺子',     rule: '5 张或以上点数连续的单牌，范围 3~A，不能含 2 和王。',     ex: '3♠ 4♥ 5♣ 6♦ 7♠' },
  { key: 'pairs',    name: '连对',     rule: '3 对或以上点数连续的对子，范围 3~A，不能含 2 和王。',     ex: '3♠ 3♥ 4♣ 4♦ 5♠ 5♥' },
  { key: 'plane',    name: '飞机',     rule: '2 组或以上点数连续的三张，不能含 2。',                    ex: '3♠ 3♥ 3♣ 4♠ 4♥ 4♣' },
  { key: 'plane1',   name: '飞机带单', rule: '飞机 + 与组数相同的单牌作翅膀（12 张手牌最多 3 组）。',   ex: '3♠ 3♥ 3♣ 4♠ 4♥ 4♣ 7♦ 9♠' },
  { key: 'plane2',   name: '飞机带对', rule: '飞机 + 与组数相同的对子作翅膀（12 张手牌最多 2 组）。',   ex: '3♠ 3♥ 3♣ 4♠ 4♥ 4♣ 7♦ 7♠ 9♠ 9♥' },
  { key: 'four2',    name: '四带二',   rule: '四张相同的牌 + 两张单牌（不算炸弹）。',                   ex: '6♠ 6♥ 6♣ 6♦ 3♠ 9♥' },
  { key: 'four22',   name: '四带两对', rule: '四张相同的牌 + 两个对子（不算炸弹）。',                   ex: '6♠ 6♥ 6♣ 6♦ 3♠ 3♥ 8♣ 8♦' },
  { key: 'bomb',     name: '炸弹',     rule: '四张点数相同的牌，可压过除王炸外的任何牌型。',            ex: '7♠ 7♥ 7♣ 7♦' },
  { key: 'rocket',   name: '王炸',     rule: '大王 + 小王，又称火箭，最大的牌型。',                     ex: 'BJ SJ' },
];
const TYPE_NAME = Object.fromEntries(TYPES.map(t => [t.key, t.name]));

function analyze(cards) {
  const n = cards.length;
  if (!n) return null;
  const cnt = {};
  cards.forEach(c => (cnt[c.v] = (cnt[c.v] || 0) + 1));
  const vals = Object.keys(cnt).map(Number).sort((a, b) => a - b);
  const by = k => vals.filter(v => cnt[v] === k);
  const g1 = by(1), g2 = by(2), g3 = by(3), g4 = by(4);
  const T = RANK_TXT;
  const consec = a => a.length > 0 && a[a.length - 1] <= 14 && a.every((v, i) => !i || v === a[i - 1] + 1);
  const range = a => `${T[a[0]]}~${T[a[a.length - 1]]}`;
  const R = (key, detail) => ({ key, name: TYPE_NAME[key], detail });

  if (n === 1) return R('single', `单张 ${T[vals[0]]}`);
  if (n === 2 && cnt[16] && cnt[17]) return R('rocket', '大王 + 小王');
  if (vals.length === 1 && vals[0] < 16) {
    const v = T[vals[0]];
    if (n === 2) return R('pair', `一对 ${v}`);
    if (n === 3) return R('triple', `三个 ${v}`);
    if (n === 4) return R('bomb', `四个 ${v}`);
  }
  if (n === 4 && g3.length === 1) return R('triple1', `三个 ${T[g3[0]]} 带 ${T[g1[0]]}`);
  if (n === 5 && g3.length === 1 && g2.length === 1) return R('triple2', `三个 ${T[g3[0]]} 带一对 ${T[g2[0]]}`);
  if (n >= 5 && g1.length === n && consec(vals)) return R('straight', `${n} 张 · ${range(vals)}`);
  if (n >= 6 && n % 2 === 0 && g2.length === n / 2 && consec(vals)) return R('pairs', `${n / 2} 连对 · ${range(vals)}`);
  if (n >= 6 && n % 3 === 0 && g3.length === n / 3 && consec(vals)) return R('plane', `${n / 3} 连 · ${range(vals)}`);
  if (n === 6 && g4.length === 1) return R('four2', `四个 ${T[g4[0]]} 带两张单牌`);
  if (n === 8 && g4.length === 1 && g2.length === 2) return R('four22', `四个 ${T[g4[0]]} 带两对`);
  if (n === 8 && g4.length === 2) return R('four22', `四个 ${T[g4[1]]} 带两对`);

  // 找 k 组连续三张（取最大的一组）
  const findRun = (k, exact) => {
    const cand = vals.filter(v => v <= 14 && (exact ? cnt[v] === 3 : cnt[v] >= 3));
    for (let i = cand.length - k; i >= 0; i--) {
      const run = cand.slice(i, i + k);
      if (consec(run)) return run;
    }
    return null;
  };
  if (n >= 8 && n % 4 === 0) {
    const k = n / 4, run = findRun(k, false);
    if (run) return R('plane1', `${k} 连 ${range(run)} + ${k} 张单牌`);
  }
  if (n >= 10 && n % 5 === 0) {
    const k = n / 5, run = findRun(k, true);
    if (run && vals.every(v => run.includes(v) || cnt[v] % 2 === 0))
      return R('plane2', `${k} 连 ${range(run)} + ${k} 个对子`);
  }
  return null;
}

if (typeof module !== 'undefined') module.exports = { analyze, TYPES, RANK_TXT, TXT2V };
