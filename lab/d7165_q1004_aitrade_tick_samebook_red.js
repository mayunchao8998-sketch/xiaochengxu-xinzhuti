// -*- coding: utf-8 -*-
// 演练 d7165（问1004 乙22 · tick 全链收件人同账，G30 与 C01 两段）——AI2 写
// 口径（审核裁定1、4）：贸易分公司领导（无 bookAll）、空单位老领导不跨账：集采、本部的 G30 四档提醒与 C01 待审提醒一概不收；
//   只有公司领导单位的领导、运维跨三家；集采领导只收集采、本部领导只收本部；杨晓锋档（bookAll＋planUnits=本部）C01 不含集采。
// 现红＝坐实缺陷「remind_scan.g30For 把贸易分公司领导、空单位领导当公司领导，发三本账的 G30」（remind_scan.js 约 47～50 行）。
// 反证：①构造越权时断言能抓到——公司领导、运维确实收到三本账（正对照，防断言空转）；②MUT＝把 g30For 的 unitBoss 分支改成「非公司领导单位的 boss 只收自营」
//   后，贸易领导、空单位领导的 G30 红项应全部转绿（证明红项就是这一行造成的）。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path'), Module = require('module');
const F = require('./aitrade/fixtures');
const G = require('./g56_fixture');
const J = '集采分公司', H = '物资贸易总部';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MIN = 60000, now = Date.parse('2026-10-11T16:00:00Z') + 9 * 60 * MIN;
const P20 = G.P20;
const book = (owner, tag) => [G.IN('LB' + tag, '2026-09-15', P20, 10, 900), G.IN('LA' + tag, '2026-10-08', P20, 10, 815), G.IN('LN' + tag, '2026-10-10', P20, 10, 815)]
  .map(o => (owner ? Object.assign(o, { stockOwner: owner }) : o));
const U = (id, role, unit, x) => Object.assign({ _id: id, _openid: 'oT-' + id, name: '合成' + id, role, orgUnit: unit, status: 'active', phoneVerified: true }, x || {});
const users = () => [U('U-B0', 'boss', '公司领导'), U('U-TB', 'boss', '贸易分公司'), U('U-EB', 'boss', ''), U('U-A1', 'admin', ''),
  U('U-JB', 'boss', J), U('U-HB', 'boss', H), U('U-YX', 'boss', '贸易分公司', { bookAll: true, planUnits: [H] }),
  U('U-JS', 'sales', J), U('U-HS', 'sales', H), U('U-TS', 'sales', '贸易分公司')];
const plans = () => [
  { _id: 'PJ1', status: 'pending', stockOwner: J, salesOpenid: 'oT-U-JS', rows: [{ spec: 'Φ25×9000', weight: 7, quotePrice: 3900 }] },
  { _id: 'PH1', status: 'pending', stockOwner: H, salesOpenid: 'oT-U-HS', rows: [{ spec: 'Φ28×9000', weight: 9, quotePrice: 3900 }] }];
function load(mut) {
  Object.keys(require.cache).forEach(k => { if (k.indexOf(F.FN_DIR + path.sep) === 0) delete require.cache[k]; });
  if (mut) {
    const p = path.join(F.FN_DIR, 'remind_scan.js');
    // 2026-11-12 问1004 E 修后：反证＝撤修（把 g30For 改回「非单位领导一律三本账」），正跑应绿、撤修应红
    const A = "if (!recipients.unitBoss(u)) return (String(u.orgUnit || '') === OU.TOP_UNIT || u.bookAll === true)";
    let src = fs.readFileSync(p, 'utf8');
    const k = src.indexOf(A);
    if (k < 0) throw new Error('反证没改到代码：g30For');
    const e = src.indexOf('\n', k);
    src = src.slice(0, k) + "if (!recipients.unitBoss(u)) return [].concat(books['山晋'], books['集采'], books['本部']);" + src.slice(e);
    const m = new Module(p, null); m.filename = p; m.paths = Module._nodeModulePaths(path.dirname(p)); m._compile(src, p); m.loaded = true; require.cache[p] = m;
  }
  return require(path.join(F.FN_DIR, 'remind_scan.js'));
}
function run(mut, title) {
  console.log('\n══ ' + title + ' ══');
  F.fresh();
  const RS = load(mut);
  const mk = orders => RS.plan({ orders, plans: plans(), prices: [G.PR(20, 910)], users: users(), remindRaw: undefined }, now);
  const books3 = book('', 'S').concat(book(J, 'J'), book(H, 'H'));
  const g = (out, u, re) => out.filter(x => x.userId === u && x.id === 'G30' && (!re || re.test(x.key))).length;
  const gAny = (out, u) => out.filter(x => x.userId === u && x.id === 'G30').map(x => x.key.split('|')[2]);
  // A：自营账空，只有集采、本部两本有货——贸易领导、空单位领导必须一条 G30 都没有
  const outA = mk(book(J, 'J').concat(book(H, 'H')));
  ok(g(outA, 'U-TB', /\|集采#/) === 0 && g(outA, 'U-TB', /\|本部#/) > 0, 'A 贸易分公司领导（无 bookAll）不收集采 G30、收本部 G30（问1025：贸易看本部；实得 ' + gAny(outA, 'U-TB').join('、') + '）');
  ok(g(outA, 'U-EB') === 0, 'A 空单位老领导不收集采、本部 G30（实得 ' + gAny(outA, 'U-EB').join('、') + '）');
  ok(g(outA, 'U-TS') === 0, 'A 贸易业务经理不收集采、本部 G30');
  // B：三本账都有货——贸易领导、空单位领导只能是山晋账；集采、本部领导只各自账；公司领导、运维正对照＝三本都有候选
  const outB = mk(books3);
  const onlyS = k => { const a = gAny(outB, k); return a.length > 0 && a.every(s => /^山晋#/.test(s)); };
  ok(g(outB, 'U-TB', /\|集采#/) === 0 && gAny(outB, 'U-TB').every(s => /^(山晋|本部)#/.test(s)), 'B 贸易领导 G30 里没有集采条目、只有自营山晋＋本部（问1025；实得 ' + gAny(outB, 'U-TB').join('、') + '）');
  ok(g(outB, 'U-EB', /\|(集采|本部)#/) === 0, 'B 空单位领导 G30 里没有集采、本部条目（实得 ' + gAny(outB, 'U-EB').join('、') + '）');
  ok(gAny(outB, 'U-JB').length > 0 && gAny(outB, 'U-JB').every(s => /^集采#/.test(s)), 'B 集采领导只收集采账');
  ok(gAny(outB, 'U-HB').length > 0 && gAny(outB, 'U-HB').every(s => /^本部#/.test(s)), 'B 本部领导只收本部账');
  const outC = mk(book(J, 'J').concat(book(H, 'H')));
  ok(g(outC, 'U-B0') > 0 && g(outC, 'U-A1') > 0, '正对照：公司领导、运维在只有集采、本部有货时仍收到 G30（断言不空转）');
  // C：C01 待审寄存计划
  const c01 = u => outB.filter(x => x.userId === u && x.id === 'C01').map(x => x.content).join('|');
  ok(c01('U-TB') === '', 'C 贸易分公司领导没有 C01（实得「' + c01('U-TB') + '」）');
  ok(c01('U-EB') === '', 'C 空单位领导没有 C01');
  ok(/7\.000/.test(c01('U-B0')) && /9\.000/.test(c01('U-B0')), 'C 公司领导 C01 含集采 7.000 吨与本部 9.000 吨（正对照；content 只有数没有单位名）');
  ok(/9\.000/.test(c01('U-YX')) && !/7\.000/.test(c01('U-YX')), 'C 杨晓锋档 C01 含本部 9.000、不含集采 7.000（实得「' + c01('U-YX').slice(0, 60) + '」）');
  ok(/7\.000/.test(c01('U-JB')) && !/9\.000/.test(c01('U-JB')), 'C 集采领导 C01 只含集采 7.000');
  return;
}
run(false, '正跑：修后（应全绿）');
const b1 = bad; console.log('正跑红项数 ' + b1);
bad = 0; run(true, '反证 MUT：撤修，g30For 改回非单位领导一律三本账');
console.log('MUT 后红项数 ' + bad + '（撤修应 > 0 才说明断言抓得到）');
if (!bad) { console.log('撤修未变红，断言空转'); process.exit(1); }
process.exit(b1 ? 1 : 0);
