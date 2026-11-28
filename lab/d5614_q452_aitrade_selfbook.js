// 演练 d5614（问452 第7条 aitrade 侧）：两单位（集采、本部）里除运维、库管外的人，不收自营账的派单、提醒，不盯自营库存
//   用户 11-02 原话：「集采，山晋，本部自营，必须有各自的库存各自的账，以人员为基础进行数据隔离，包括 AI 数据隔离」
//   ① 询价（物采池）：自营物采收，集采、本部物采都不收；库存核实（库管池）：库房共用（问452-6「库管用的一个」），自营、本部库管照收（集采库管照 10-30 令本就不收）
//   ② 定时提醒：自营物采收自营 G 提醒；本部、集采只收本账的 G（问1297-12 开放），一条自营的都不漏；本部领导本单位 C01 排第一
//   ③ 盯库存（watch）：本部、集采的物采设不了、看不了自营库存线；库管、运维照旧
// 反证：recipients.selfBookOff 恒为 false（＝修前只认集采），本部物采必须重新收到自营询价、自营提醒、能设盯库存
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path'), Module = require('module');
const F = require('./aitrade/fixtures');
const G = require('./g56_fixture');
const S = F.S;
const JC = '集采分公司', BZ = '物资贸易总部';
const cp = Object.assign;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SELF_NEW = "const selfBookOff = u => !!u && roleOf(u) !== 'admin' && roleOf(u) !== 'keeper' && isConsignUnit(u.orgUnit);";
// 换掉 recipients.js 后重新加载 aitrade 的 recipients／remind_scan／watch（不在仓里落临时文件）
function mods(revert) {
  Object.keys(require.cache).forEach(k => { if (k.indexOf(F.FN_DIR + path.sep) === 0) delete require.cache[k]; });
  if (revert) {
    const p = path.join(F.FN_DIR, 'recipients.js');
    let src = fs.readFileSync(p, 'utf8');
    if (src.indexOf(SELF_NEW) < 0) throw new Error('反证没改到代码：selfBookOff');
    src = src.split(SELF_NEW).join('const selfBookOff = u => false;');
    const m = new Module(p, null); m.filename = p; m.paths = Module._nodeModulePaths(path.dirname(p)); m._compile(src, p); m.loaded = true;
    require.cache[p] = m;
  }
  const M = n => require(path.join(F.FN_DIR, n));
  return { RC: M('recipients.js'), RS: M('remind_scan.js'), W: M('watch.js') };
}
async function run(revert, title) {
  console.log('\n══ ' + title + ' ══');
  F.fresh();
  const base = S.users.find(u => u._id === 'U-S1');
  const mkU = (id, role, unit) => { const x = cp({}, base, { _id: 'U-' + id, _openid: 'oT-' + id, uid: undefined, oldOpenid: undefined, retiredOpenids: undefined, revokedOpenids: undefined, name: '合成' + id, role: role, orgUnit: unit }); if (unit === undefined) delete x.orgUnit; return x; };
  const U = {
    TP: mkU('TP', 'purchase', '贸易分公司'), TK: mkU('TK', 'keeper', '贸易分公司'), TS: mkU('TS', 'sales', '贸易分公司'),
    HP: mkU('HP', 'purchase', BZ), HK: mkU('HK', 'keeper', BZ), HS: mkU('HS', 'sales', BZ), HB: mkU('HB', 'boss', BZ),
    CP: mkU('CP', 'purchase', JC), CK: mkU('CK', 'keeper', JC), CB: mkU('CB', 'boss', JC),
    AD: mkU('AD', 'admin', undefined)
  };
  const users = Object.keys(U).map(k => U[k]);
  const { RC, RS, W } = mods(revert);
  const r = {};
  // ① 派单池
  const got = RC.resolve([{ taskKind: 'quote', role: 'purchase' }, { taskKind: 'verify', role: 'keeper' }], {}, users, false);
  r.quote = JSON.stringify(got.filter(x => x.taskKind === 'quote'));
  r.verify = JSON.stringify(got.filter(x => x.taskKind === 'verify'));
  // ② 定时提醒（自营老批次、新批次贵、出货停滞、自营询价缺货 → 公司级、物采 G 提醒；本部、集采各一张待审寄存计划 → C01）
  const P20 = G.P20;
  const orders = [Object.assign(G.IN('L1', '2026-08-15', P20, 40, 900), { orgUnit: '贸易分公司' }), G.IN('L2', '2026-10-05', P20, 60, 1000), Object.assign(G.OUT('O1', '2026-09-01', P20, 5, 4500), { orgUnit: '贸易分公司' })];
  const plans = [{ _id: 'PQ', schemeCode: 'FA-PQ', status: 'pending', salesOpenid: 'oT-TS', orgUnit: '贸易分公司', createTime: new Date('2026-10-13T01:00:00Z'), rows: [{ spec: G.P16, weight: 50, quotePrice: 940 }] },   // 自营询价、无 Φ16 库存 → 物采 G20
    { _id: 'PH1', status: 'pending', stockOwner: BZ, salesOpenid: 'oT-HS', rows: [{ spec: 'Φ16×9000', weight: 12, quotePrice: 3900 }] }, { _id: 'PJ1', status: 'pending', stockOwner: JC, salesOpenid: 'oT-CS', rows: [{ spec: 'Φ16×9000', weight: 30, quotePrice: 3900 }] }];
  const out = RS.plan({ orders, plans, prices: [G.PR(20, 910), G.PR(16, 940)], users, remindRaw: null }, Date.parse('2026-10-14T02:00:00Z'));
  r.rem = k => out.filter(x => x.userId === 'U-' + k);
  // ③ 盯库存
  const actor = k => ({ userId: U[k]._id, role: U[k].role, orgUnit: U[k].orgUnit || '', scopeKey: 'role:' + U[k].role });
  r.watch = {};
  for (const k of ['TP', 'TK', 'HP', 'HK', 'CP', 'AD']) {
    const x = await W.save(actor(k), { rules: [{ specKey: P20, name: 'Φ20', belowTon: 50 }], expectedRev: 0 });
    r.watch[k] = !(x && x.ok === false && x.code === 'ROLE_NOT_ALLOWED');
  }
  return r;
}
(async () => {
  const r = await run(false, '修后');
  ok(/U-TP/.test(r.quote) && !/U-HP/.test(r.quote) && !/U-CP/.test(r.quote), '① 询价：自营物采收，本部、集采物采不收：' + r.quote);
  ok(/U-TK/.test(r.verify) && /U-HK/.test(r.verify), '① 核实：库房共用，自营、本部库管都收：' + r.verify);
  ok(r.rem('TP').some(x => /^G/.test(x.id)), '② 自营物采收到自营 G 提醒（' + r.rem('TP').map(x => x.id).join('、') + '）');
  // 问1297-12：集采、本部的资金／金额规则按本单位那本账开放（不再「一条没有」）；本演练只守「不见自营」：条目只来自本账的计划（本部 12 吨、集采 30 吨），自营的询价（50 吨）、自营的库存与成交一条不漏
  const own = (k, t) => r.rem(k).some(x => x.id === 'G20' && String(x.content).split('|')[3].split(',')[1] === String(t));
  const leak = k => r.rem(k).some(x => x.id !== 'C01' && (x.id !== 'G20' || String(x.content).indexOf('Φ16×9000') < 0 || /(^|,)50(,|$)/.test(String(x.content).split('|')[3])));
  ok(r.rem('HP').length === 1 && own('HP', '12') && r.rem('HS').length === 0 && !leak('HP'), '② 本部物采只收本账缺货询价（12 吨），业务经理无、自营条目不漏（' + r.rem('HP').concat(r.rem('HS')).map(x => x.id).join('、') + '）');
  ok(r.rem('HB').length === 2 && r.rem('HB')[0].id === 'C01' && r.rem('HB')[0].content.indexOf(JC) < 0 && own('HB', '12') && !leak('HB'), '② 本部领导：本单位 C01 排第一，其后只有本账 G20（12 吨）');
  ok(r.rem('CP').length === 1 && own('CP', '30') && !leak('CP'), '② 集采物采只收集采本账缺货询价（30 吨），不收自营、不收本部');
  ok(r.rem('CB').length === 2 && r.rem('CB')[0].id === 'C01' && own('CB', '30') && !leak('CB'), '② 集采领导：C01 第一，其后只有集采本账 G20（30 吨）');
  ok(r.watch.TP && r.watch.TK && r.watch.HK && r.watch.AD, '③ 自营物采、库管、本部库管、运维能设盯库存');
  ok(!r.watch.HP && !r.watch.CP, '③ 本部、集采物采设不了自营盯库存');

  const r0 = await run(true, '反证：selfBookOff 恒为 false（修前只认集采）');
  ok(/U-HP/.test(r0.quote), '撤掉修复后本部物采重新收到自营询价');
  ok(r0.rem('HP').some(x => /^G/.test(x.id)), '撤掉修复后本部物采重新收到自营 G 提醒');
  ok(r0.watch.HP, '撤掉修复后本部物采能设自营盯库存');

  console.log('\n' + (bad ? ('❌ d5614 有 ' + bad + ' 处不对') : '✅ d5614 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5614 异常'); process.exit(1); });
