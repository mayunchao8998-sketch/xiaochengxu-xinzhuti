// d514 · 2026-10-03 审核 1640 甲：贸易分公司领导＝公司领导（FULL_UNITS）
//   用户令：「贸易分公司的领导，公司领导，可以看到全部成本内容」。全项目「是不是公司领导」一律认 orgunits.js 的 FULL_UNITS / isFullUnit。
//   ① isFullUnit：空、公司领导、贸易分公司＝真；电商等其他单位＝假；FULL_UNITS 各镜像逐字节相同
//   ② api：贸易领导的流水、单据详情、批计划与公司领导逐字相同；会签人名单含贸易领导；电商领导照旧只看本单位（甲②不变）
//   ③ 权限表 scopeOk top / unit、AI 取数、导出 unitScopeOf 同口径
//   ④ 业务经理、库管在贸易分公司仍按岗位权限（只有领导变）
// 反证（子进程改坏再跑）：M1 FULL_UNITS 去掉贸易分公司 → 红；M2 api unitScope 回手写「公司领导」→ 红；M3 bossSigners top 回手写 → 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D514_MUT ? JSON.parse(process.env.D514_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, ROOT } = require('./load');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const E = '电商分公司', TJ = '天津分公司', MY = '贸易分公司';
const base = { mode: 'out', voided: false, date: '2026-09-20', exported: true, saleSettleStatus: 'settled', todoSealed: false,
  items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3000 }], totalWeight: 10, createTime: new Date() };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'bT', _openid: 'o-bTop', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'bM', _openid: 'o-bMy', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: MY },
    { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'bJ', _openid: 'o-bJ', name: '天津领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: TJ },
    { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sM', _openid: 'o-sMy', name: '贸易业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: MY },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: MY }
  ];
  S.orders = [
    Object.assign({ _id: 'oE', code: 'SJTH-E', salesOpenid: 'o-sE', orgUnit: E, party: '电商客户' }, base),
    Object.assign({ _id: 'oJ', code: 'SJTH-J', salesOpenid: 'o-sE', orgUnit: TJ, party: '天津客户' }, base),
    Object.assign({ _id: 'oM', code: 'SJTH-M', salesOpenid: 'o-sMy', orgUnit: MY, party: '贸易客户' }, base),
    Object.assign({ _id: 'oIn', code: 'RK-1', party: '建龙' }, base, { mode: 'in' })
  ];
  S.plans = [
    { _id: 'pE', schemeCode: 'SH-E', status: 'pending', salesOpenid: 'o-sE', orgUnit: E, customerName: '电商客户', rows: [], totalWeight: 1, createTime: new Date() },
    { _id: 'pJ', schemeCode: 'SH-J', status: 'pending', salesOpenid: 'o-sE', orgUnit: TJ, customerName: '天津客户', rows: [], totalWeight: 1, createTime: new Date() }
  ];
  S.requests = [
    { _id: 'qE', status: 'pending', kind: 'order', orderId: 'oE', orgUnit: E, _openid: 'o-sE', signers: [{ openid: 'o-bE' }, { openid: 'o-bTop' }], signed: [], createTime: new Date() },
    { _id: 'qJ', status: 'pending', kind: 'order', orderId: 'oJ', orgUnit: TJ, _openid: 'o-sE', signers: [{ openid: 'o-bJ' }, { openid: 'o-bTop' }], signed: [], createTime: new Date() }
  ];
  S.prices = []; S.counters = []; S.oplogs = []; S.exports = []; S.config = [{ _id: 'subscribe' }];
}

async function main() {
  const api = load('cloudfunctions/api/index.js');
  const ex = load('cloudfunctions/export/index.js');
  const aiData = load('cloudfunctions/ai/data.js');
  const PT = load('miniprogram/utils/permtable.js');
  const OU = load('miniprogram/utils/orgunits.js');
  const call = async (who, ev) => { as(who); return api.main(ev); };

  console.log('① isFullUnit / FULL_UNITS');
  ok('a1', OU.isFullUnit('') && OU.isFullUnit(undefined) && OU.isFullUnit('公司领导') && OU.isFullUnit(MY) && !OU.isFullUnit(E) && !OU.isFullUnit(TJ) && !OU.isFullUnit('贸易分公司二部'),
    '空、公司领导、贸易分公司＝全公司；电商、天津、名字相近的「贸易分公司二部」不是（FULL_UNITS=' + JSON.stringify(OU.FULL_UNITS) + '）');
  const mirrors = ['miniprogram/utils/orgunits.js', 'cloudfunctions/api/orgunits.js', 'cloudfunctions/ai/orgunits.js', 'cloudfunctions/export/orgunits.js', 'cloudfunctions/dailyExportMail/orgunits.js'];
  const h = mirrors.map(f => require('crypto').createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex'));
  const rt = fs.readFileSync(path.join(ROOT, 'cloudfunctions/aitrade/runtime/orgunits.js'), 'utf8');
  ok('a2', h.every(x => x === h[0]) && rt.indexOf("const FULL_UNITS = [TOP_UNIT, '贸易分公司'];") >= 0, '正本和 4 份镜像逐字节相同；aitrade 运行副本（生成件，带头注释）里 FULL_UNITS 同定义');

  console.log('\n② api：贸易领导与公司领导同视野');
  seed();
  const flow = async who => { const r = await call(who, { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 }); return r.ok ? r.data.map(o => o.code).sort().join() : r.msg; };
  const ft = await flow('o-bTop'), fm = await flow('o-bMy'), fe = await flow('o-bE');
  // 手算（问499 修补三＋orderUnitQ：非入库、orgUnit 或 stockOwner＝本单位）：贸易领导（无 bookAll）只得 oM＝SJTH-M，入库单 RK-1 不给；公司领导全看＝RK-1,SJTH-E,SJTH-J,SJTH-M；电商领导只得 oE＝SJTH-E
  ok('b1', ft === 'RK-1,SJTH-E,SJTH-J,SJTH-M' && fm === 'SJTH-M' && fe === '', '流水：贸易领导（无 bookAll）只得自营账 ' + fm + '（应 SJTH-M）；公司领导 ' + ft + '（应全 4 张）；电商领导 ' + fe + '（问1081-45-22：撤销单位的领导一律无数，应空）');
  let r = await call('o-bMy', { action: 'qOrderDoc', id: 'oJ' }), r2 = await call('o-bTop', { action: 'qOrderDoc', id: 'oJ' });
  ok('b2', r.ok && r2.ok && JSON.stringify(r.data) === JSON.stringify(r2.data), '贸易领导读天津的单详情：能，且与公司领导逐字相同');
  r = await call('o-bE', { action: 'qOrderDoc', id: 'oJ' });
  ok('b3', !r.ok, '电商领导读天津的单：仍拒（甲②不变）');
  r = await call('o-bMy', { action: 'qPlans', status: 'pending' }); r2 = await call('o-bTop', { action: 'qPlans', status: 'pending' });
  ok('b4', r.ok && r.data.length === 2 && JSON.stringify(r.data.map(p => p._id)) === JSON.stringify(r2.data.map(p => p._id)), '待审计划：贸易领导 ' + (r.data || []).length + ' 条＝公司领导');
  r = await call('o-bMy', { action: 'reviewPlan', id: 'pJ', pass: false, note: '贸易领导批天津计划' });
  ok('b5', r.ok, '贸易领导批别单位的计划：能' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-bE', { action: 'reviewPlan', id: 'pJ', pass: false, note: '越权' });
  ok('b7', !r.ok && r.msg === '无权限或不存在', '电商领导批天津计划：仍拒');

  console.log('\n   会签人名单（新申请）');
  seed();
  Object.assign(S.orders.find(o => o._id === 'oE'), { saleSettleStatus: 'none', date: '2026-09-22' });
  S.requests = [];
  r = await call('o-sE', { action: 'applyRequest', orderId: 'oE', type: 'void', reason: '演练作废' });
  const nq = S.requests.find(q => q._id === (r.data && r.data.id));
  const sg = nq ? nq.signers.map(x => x.openid).sort().join() : '';
  ok('c1', r.ok && sg === ['o-bE', 'o-bMy', 'o-bTop'].sort().join(), '电商单的改单申请会签＝电商领导＋公司领导＋贸易领导，不含天津领导：' + sg + (r.ok ? '' : r.msg));

  console.log('\n③ 权限表、AI、导出同口径');
  const meM = { role: 'boss', orgUnit: MY }, meT = { role: 'boss', orgUnit: '公司领导' }, meE = { role: 'boss', orgUnit: E };
  const docs = [{ mode: 'out', orgUnit: TJ }, { mode: 'in' }, { mode: 'out' }];
  ok('d1', ['top', 'unit'].every(sc => docs.every(d => PT.scopeOk(sc, meM, 'order', d) === PT.scopeOk(sc, meT, 'order', d) && PT.scopeOk(sc, meM, 'order', d) === true)) && PT.scopeOk('top', meE, 'order', {}) === false && PT.scopeOk('unit', meE, 'order', { mode: 'out', orgUnit: TJ }) === false,
    'scopeOk top／unit：贸易领导＝公司领导全真；电商领导 top 假、跨单位假');
  ok('d2', PT.fundEditOk(meM) === true && PT.fundEditOk(meT) === true && PT.fundEditOk(meE) === false, 'fundEditOk：贸易领导＝公司领导，电商领导不行');
  S.__sent = []; seed();
  const am = await aiData.scopedOrders({ role: 'boss', orgUnit: MY, _openid: 'o-bMy' });
  const at = await aiData.scopedOrders({ role: 'boss', orgUnit: '公司领导', _openid: 'o-bTop' });
  const ae = await aiData.scopedOrders({ role: 'boss', orgUnit: E, _openid: 'o-bE' });
  // 手算（ai/data.js inUnit：非入库单且货主空／内部公司归贸易自营账；入库单不给）：贸易领导 oE,oJ,oM 共 3 张（RK-1 入库单不给）；公司领导 4 张；电商领导只有 orgUnit＝电商的 oE
  ok('d3', am.map(o => o._id).sort().join() === 'oE,oJ,oM' && at.length === 4 && S.orders.length === 4 && ae.length === 0, 'AI 取数：贸易领导 ' + am.map(o => o._id).sort().join() + '（应 oE,oJ,oM，入库单不给）；公司领导 ' + at.length + ' 张（应 4）；电商领导 ' + ae.length + ' 张（问1081-45-22：撤销单位的领导一律无数，应 0）');
  // 手算（orgdoc.js docScopeOf：运维、公司领导单位、bookAll 才全公司；贸易领导无 bookAll 得 '贸易分公司'）
  ok('d4', aiData.unitScope({ role: 'boss', orgUnit: MY }) === MY && aiData.unitScope({ role: 'boss', orgUnit: MY, bookAll: true }) === null && aiData.unitScope({ role: 'boss', orgUnit: '公司领导' }) === null && aiData.unitScope({ role: 'boss', orgUnit: E }) === require('../cloudfunctions/ai/orgdoc.js').EMPTY_SCOPE, 'ai.unitScope：贸易领导无 bookAll＝贸易分公司、有 bookAll＝null（全）、公司领导 null、电商领导＝哨兵（问1081-45-22：撤销单位一律无数）');
  as('o-bMy'); let x = await ex.main({ type: 'salebill', orderId: 'oJ' });
  as('o-bTop'); let y = await ex.main({ type: 'salebill', orderId: 'oJ' });
  as('o-bE'); let z = await ex.main({ type: 'salebill', orderId: 'oJ' });
  ok('d5', x.ok === y.ok && x.ok === true && z.ok === false && z.msg === '无权限或不存在', '导别单位的销售结算单：贸易领导＝公司领导能导；电商领导拒（' + (x.ok ? '' : x.msg) + '）');

  console.log('\n④ 业务经理、库管不变');
  const sm = await flow('o-sMy'), kk = await flow('o-k');
  const se = await flow('o-sE');
  ok('e1', sm === 'RK-1,SJTH-M' && se === 'SJTH-E,SJTH-J' && kk.split(',').length === 4, '贸易业务经理看自己名下出库＋入库单（G1 10-10 入库采购价）（' + sm + '）；库管不隔（' + kk.split(',').length + ' 张）');
  r = await call('o-sMy', { action: 'reviewPlan', id: 'pE', pass: true });
  ok('e2', !r.ok, '贸易业务经理仍不能批计划（岗位权限不变）：' + r.msg);
}

const MUTS = [
  { id: 'M1', file: 'cloudfunctions/api/orgunits.js', from: "const FULL_UNITS = [TOP_UNIT, '贸易分公司'];", to: 'const FULL_UNITS = [TOP_UNIT];', want: ['b1', 'b2', 'c1'] },
  { id: 'M2', file: 'cloudfunctions/api/orgdoc.js', from: 'if (bookCanUser(me)) return null;', to: "if (bookCanUser(me) || String(me.orgUnit || '') === '贸易分公司') return null;", want: ['b1', 'b2'] },
  { id: 'M3', file: 'cloudfunctions/api/index.js', from: 'all.filter(u => OU.isFullUnit(u.orgUnit))', to: "all.filter(u => !u.orgUnit || u.orgUnit === '公司领导')", want: ['c1'] },
  { id: 'M4', file: 'cloudfunctions/ai/orgdoc.js', from: 'if (bookCanUser(me)) return null;', to: "if (bookCanUser(me) || String(me.orgUnit || '') === '贸易分公司') return null;", want: ['d3', 'd4'] },
  { id: 'M5', file: 'cloudfunctions/export/orgdoc.js', from: 'if (bookCanUser(me)) return null;', to: 'return null;', want: ['d5'] }
];
if (process.env.D514_CHILD) {
  main().then(() => { console.log('RES ' + JSON.stringify(R)); process.exit(0); }, e => { console.log('ERR ' + (e && e.stack)); process.exit(2); });
} else {
  main().then(() => {
    console.log('\n反证');
    for (const c of MUTS) {
      const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D514_CHILD: '1', D514_MUT: JSON.stringify(c) }), encoding: 'utf8' });
      const m = /RES (.*)/.exec(o.stdout || '');
      const res = m ? JSON.parse(m[1]) : null;
      const red = !!res && c.want.some(k => res[k] === false);
      console.log((red ? '  ✅ ' : '  ❌ ') + c.id + ' → ' + c.want.join('／') + ' 有红' + (res ? '' : '（子进程没跑完：' + String(o.stdout).slice(-200) + '）'));
      if (!red) bad++;
    }
    console.log(bad ? '\n❌ d514 有 ' + bad + ' 项不过' : '\n✅ d514 全部通过');
    process.exit(bad ? 1 : 0);
  }, e => { console.log('ERR ' + (e && e.stack)); process.exit(2); });
}
