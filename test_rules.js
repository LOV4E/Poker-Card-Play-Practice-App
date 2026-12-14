const { analyze } = require('./rules.js');
const V = { J: 11, Q: 12, K: 13, A: 14, '2': 15, S: 16, B: 17 };
const p = s => s.split(' ').map(t => ({ v: V[t] || Number(t) }));
const cases = [
  ['5', 'single'], ['5 5', 'pair'], ['S B', 'rocket'], ['S S', null], ['7 7 7', 'triple'], ['7 7 7 7', 'bomb'],
  ['7 7 7 3', 'triple1'], ['7 7 7 3 3', 'triple2'], ['3 4 5 6 7', 'straight'], ['10 J Q K A', 'straight'],
  ['J Q K A 2', null], ['3 3 4 4 5 5', 'pairs'], ['3 3 4 4', null], ['3 3 3 4 4 4', 'plane'], ['K K K A A A 2 2 2', null], ['Q Q Q K K K A A A', 'plane'],
  ['A A A 2 2 2', null], ['3 3 3 4 4 4 7 9', 'plane1'], ['3 3 3 4 4 4 4 9', 'plane1'], ['3 3 3 4 4 4 5 5 5 7 8 9', 'plane1'],
  ['3 3 3 4 4 4 5 5 5 6 6 6', 'plane'], ['3 3 3 4 4 4 7 7 9 9', 'plane2'], ['6 6 6 6 3 9', 'four2'], ['6 6 6 6 3 3 8 8', 'four22'],
  ['3 4 5 6', null], ['3 3 3 5 5 5 7 8', null], ['5 6 7 8 9 10 J Q K A', 'straight'], ['3 3 3 4 4 4 5 5', 'plane1'],
];
let fail = 0;
for (const [s, exp] of cases) { const r = analyze(p(s)); const got = r ? r.key : null; if (got !== exp) { fail++; console.log('FAIL', s, 'expected', exp, 'got', got); } }
console.log(fail ? `${fail} failed` : `all ${cases.length} passed`);
