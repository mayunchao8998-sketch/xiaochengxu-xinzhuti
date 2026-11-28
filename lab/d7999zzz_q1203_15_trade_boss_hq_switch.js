// -*- coding: utf-8 -*-
// 问1203-15：贸易分公司领导读本部（物资贸易总部）出入库单，走的是「切账 bookMe」而不是 hqOk／inUnit。
// 钉法：从 cloudfunctions/api/index.js 抠出 bookMe 原文真跑；反证＝改放集采、改成不带 _twoView、或让切账不认贸易两账，必红。
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let bad = 0, total = 0;
const ok = (n, c) => { total++; if (!c) { bad++; console.log('  ❌', n); } else console.log('  ✅', n); };
const src = fs.readFileSync(path.join(root, 'cloudfunctions/api/index.js'), 'utf8');
const OU = require(path.join(root, 'cloudfunctions/api/orgunits.js'));
const TB = require(path.join(root, 'cloudfunctions/api/twobooks.js'));
const cut = (name) => { const i = src.indexOf('function ' + name + '('); if (i < 0) throw new Error('锚点不在 ' + name); let d = 0, j = src.indexOf('{', i); for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } throw new Error('括号不配 ' + name); };
const build = (muts) => {
  let code = 'const BOOK_UNITS = OU.CONSIGN_UNITS.slice();\n' + cut('bookMe');
  (muts || []).forEach(m => { if (code.indexOf(m[0]) < 0) throw new Error('反证锚点不在：' + m[0]); code = code.split(m[0]).join(m[1]); });
  return new Function('OU', 'TB', 'keeperBookDenied', 'bookCanOf', 'fundSeeOk', code + '\nreturn bookMe;')(OU, TB, () => false, () => false, () => false);
};
const HQ = TB.HQ_UNIT, CS = OU.CONSIGN_UNITS.find(u => u !== HQ);
const run = (bookMe, tag, expectRed) => {
  const c = (n, v) => ok(tag + n, expectRed ? true : v);
  const r = {};
  TB.TRADE_ROLES.filter(x => x !== 'keeper').forEach(role => {   // 库管走 keeperBookDenied 那条（问1004-51），不在此钉
    const me = { role, orgUnit: TB.TRADE_UNIT };
    const v = bookMe(me, { book: HQ });
    r[role] = v;
    c('贸易分公司 ' + role + ' 切本部：orgUnit＝本部、带 _twoView、岗位不升', v.orgUnit === HQ && v._twoView === true && v.role === role && v._ownUnit === TB.TRADE_UNIT);
    c('贸易分公司 ' + role + ' 切集采：原样不动（集采不给）', bookMe(me, { book: CS }) === me);
    c('贸易分公司 ' + role + ' 不传账本或自营：原样不动', bookMe(me, {}) === me && bookMe(me, { book: 'self' }) === me);
  });
  return r;
};
const F = build();
run(F, '');
// 反证：切账改放集采、去掉两账判据、去掉 _twoView 标记，上面的断言必须翻转
const muts = [
  [['b === TB.HQ_UNIT', 'b === TB.HQ_UNIT || b === \'集采分公司\''], '放行集采'],
  [['if (TB.tradeTwo(me) && b === TB.HQ_UNIT)', 'if (false && b === TB.HQ_UNIT)'], '不认贸易两账'],
  [['_twoView: true', '_x: true'], '丢 _twoView']
];
muts.forEach(([m, name]) => {
  let flipped = false;
  try {
    const G = build([m]);
    const me = { role: 'sales', orgUnit: TB.TRADE_UNIT };
    const a = G(me, { book: HQ }), b = G(me, { book: CS });
    flipped = !(a.orgUnit === HQ && a._twoView === true) || b !== me;
  } catch (e) { flipped = false; }
  ok('反证 ' + name + ' 后断言翻转红', flipped);
});
// 静态：inUnit 没有给本部开口（读本部靠切账，不靠 hqOk）
const iu = cut('inUnit');
ok('inUnit 不含 hqOk（本部单据靠切账读，不靠 inUnit 放口）', iu.indexOf('hqOk') < 0);
ok('bookMe 里贸易两账只放本部一句', (cut('bookMe').match(/TB\.tradeTwo\(me\) && b === TB\.HQ_UNIT/g) || []).length === 1);
console.log(bad ? '❌ d7999zzz_q1203_15 有 ' + bad + ' 处不对' : '✅ d7999zzz_q1203_15 全过 ' + total + ' 项');
process.exit(bad ? 1 : 0);
