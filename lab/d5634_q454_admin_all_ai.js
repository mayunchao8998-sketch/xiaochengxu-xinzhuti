// d5634 · 问454（用户原话「运维需要要看到全部的」）AI 侧：运维对自营、集采、本部三家全看
//   ① 车辆趟次（ai/data.js vehicleTrips）：运维点名问某单位（_lv）也见三家的车
//   ② 取数环境（ai/index.js envLazy）：运维点名问也不在源头换成单位账，ordersAll 见三家
//   ③ 新版记忆（ai/memx.js block）：运维各本账下记的都注入
//   ④ 问 AI 逐单导出勾选单（ai/exportx.js）：运维同库管取 ordersAll，列三家的单
//   ⑤ aitrade 派单、提醒、盯库存（recipients.selfBookOff）：运维照收（挂了两单位的 orgUnit 也收）
//   反面：业务经理、物采、库管、两单位领导照问452 只见本单位（一条不松）。
//   反证（两边撤修都必须变红）：A 撤掉运维放开 → 运维侧红；B 把放开扩到人人 → 普通角色侧红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5634_q454_admin_all_ai.js
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const F = require('./q452_ai_fixture');
const { H, J, TRUCK, reset, meOf, books, fresh, as, S } = F;
const L = require('./load');
const db = L.stub.database();
const coll = n => db.collection(n);
const ALL3 = ['自营', '集采', '本部'];
const NORM = { sb: ['自营'], pb: ['自营'], sh: ['本部'], ph: ['本部'], kh: ['本部'], bh: ['本部'], sj: ['集采'], pj: ['集采'], kj: ['集采'], bj: ['集采'] };
const same = (a, b) => a.slice().sort().join() === b.slice().sort().join();
// 各处修后原文与两种反证换法
const FIX = {
  trips: { file: 'cloudfunctions/ai/data.js', from: "const lu = role === 'admin' ? '' : ledgerUnit(me), OUX", A: "const lu = ledgerUnit(me), OUX", B: "const lu = '', OUX" },
  env: { file: 'cloudfunctions/ai/index.js', from: "return data.ledgerUnit(me) && me.role !== 'admin' ? asst.ledgerEnv(me, E) : E;", A: 'return data.ledgerUnit(me) ? asst.ledgerEnv(me, E) : E;', B: 'return E;' },
  mem: { file: 'cloudfunctions/ai/memx.js', from: "if (me.role !== 'admin') rows = rows.filter(r => String((r && r.lu) || '') === lu);", A: "rows = rows.filter(r => String((r && r.lu) || '') === lu);", B: "if (false) rows = rows.filter(r => String((r && r.lu) || '') === lu);" },
  pick: { file: 'cloudfunctions/ai/exportx.js', from: "const os = (me.role === 'keeper' || me.role === 'admin') ? await", A: "const os = me.role === 'keeper' ? await", B: "const os = true ? await" },
  rc: { file: 'cloudfunctions/aitrade/recipients.js', from: "const selfBookOff = u => !!u && roleOf(u) !== 'admin' && roleOf(u) !== 'keeper' && isConsignUnit(u.orgUnit);", A: "const selfBookOff = u => !!u && roleOf(u) !== 'keeper' && isConsignUnit(u.orgUnit);", B: 'const selfBookOff = u => false;' }
};
const modOf = (k, mode) => mode ? { [FIX[k].file]: { replace: [{ from: FIX[k].from, to: FIX[k][mode] }] } } : undefined;
async function phase(title, mode) {
  console.log('\n══ ' + title + ' ══');
  let adminBad = 0, normBad = 0, n = 0;
  const ok = (c, m, side) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) { if (side === 'a') adminBad++; else normBad++; } };
  // ① 车辆趟次
  reset();
  const asst = fresh('cloudfunctions/ai/assistant.js', modOf('trips', mode));
  const trips = async me => { const seen = []; for (const ow of ['', J, H]) { as(me._openid); let r; try { r = await asst.answer(me, 'vehicleTrips', { truck: TRUCK[ow], from: '2026-10-01', to: '2026-10-31' }, '2026-11-02', {}); } catch (e) { r = {}; } books(r).forEach(b => { if (seen.indexOf(b) < 0) seen.push(b); }); } return seen; };
  // 点名集采时走集采「寄存货只记吨数」整拒（问199-己7，集采四岗同），不属问454 收窄，这里只考不点名和点名本部
  for (const lv of [null, H]) { const me = Object.assign({}, meOf('a'), lv ? { _lv: lv } : {}); const s = await trips(me); ok(same(s, ALL3), '① 运维' + (lv ? '点名' + lv : '不点名') + ' 车辆趟次见三家：' + s.join('、'), 'a'); }
  // 集采四岗车辆趟次整拒（问199-己7），只许空，不许见别家；自营、本部各岗必须见到本单位
  for (const id of Object.keys(NORM)) { const s = await trips(meOf(id)); const cj = NORM[id][0] === '集采'; ok(cj ? s.every(b => b === '集采') : same(s, NORM[id]), '① ' + id + ' 车辆趟次只见 ' + NORM[id].join('') + (cj ? '（或整拒）' : '') + '：' + (s.join('、') || '无'), 'n'); }
  // ② 取数环境
  reset();
  const ai = fresh('cloudfunctions/ai/index.js', modOf('env', mode));
  const view = async (me, v) => { as(me._openid); return books(await ai._t.envLazy(me)[v]()); };
  for (const lv of [H, J]) { const s = await view(Object.assign({}, meOf('a'), { _lv: lv }), 'ordersAll'); ok(same(s, ALL3), '② 运维点名' + lv + ' envLazy.ordersAll 见三家：' + s.join('、'), 'a'); }
  for (const id of ['sh', 'ph', 'kh', 'bh', 'sj', 'pj', 'kj', 'bj']) for (const v of ['orders', 'ordersAll', 'ownOrders']) { const s = await view(meOf(id), v); ok(s.length > 0 && s.every(b => b === NORM[id][0]), '② ' + id + ' envLazy.' + v + ' 只见 ' + NORM[id][0] + '：' + (s.join('、') || '无'), 'n'); }
  // ③ 记忆
  reset();
  const MX = fresh('cloudfunctions/ai/memx.js', modOf('mem', mode));
  const ST = { keepDays: 365 }, now = Date.now();
  const a = meOf('a'); as(a._openid);
  await MX.put(coll, Object.assign({}, a, { _lv: J }), '集采记号ZZJ 运维点名集采时记下', { zone: 'unit' });
  await MX.put(coll, Object.assign({}, a, { _lv: H }), '本部记号ZZH 运维点名本部时记下', { zone: 'unit' });
  await MX.put(coll, a, '自营记号ZZS 运维自己记下', { zone: 'unit' });
  for (const lv of [null, J, H]) { const t = await MX.block(coll, Object.assign({}, a, lv ? { _lv: lv } : {}), '记下', 'unit', ST, now); ok(/ZZJ/.test(t) && /ZZH/.test(t) && /ZZS/.test(t), '③ 运维' + (lv ? '点名' + lv : '不点名') + ' 三本账下记的都注入', 'a'); }
  const sh = meOf('sh'); as(sh._openid);
  await MX.put(coll, sh, '本部记号QQH 本部业务经理记下', { zone: 'main' });
  const moved = await MX.block(coll, Object.assign({}, sh, { orgUnit: '贸易分公司' }), '记下', 'main', ST, now);
  ok(!/QQH/.test(moved), '③ 本部业务经理调到自营后不注入本部记忆（问452 不松）', 'n');
  // ④ 逐单导出勾选单
  const X = fresh('cloudfunctions/ai/exportx.js', modOf('pick', mode));
  const CODE = { '': 'CKS001', [J]: 'CKJ001', [H]: 'CKH001' };
  const ords = ['', J, H].map((ow, i) => Object.assign({ _id: 'x' + i, code: CODE[ow], mode: 'out', date: '2026-10-20', voided: false, customerName: '客' + i, items: [{ spec: 'Φ20×9000', weight: 4 }] }, ow ? { stockOwner: ow } : {}));
  // ownOrders 按真环境口径造：两单位的人只有本单位单，自营的人只有自营单
  const envOf = me => { const u = require('./q452_ai_fixture') && String(me.orgUnit || ''); const mine = ords.filter(o => (u === J || u === H) ? o.stockOwner === u : !o.stockOwner); return { ordersAll: async () => ords.slice(), orders: async () => ords.filter(o => !o.stockOwner), ownOrders: async () => mine.slice(), exportCall: async () => ({ ok: true }), apiCall: async () => ({ ok: true }) }; };
  const pick = async me => { const r = await X.answer(me, { kind: 'outbill' }, '2026-10-31', envOf(me)); const c = ((r && r.pick && r.pick.items) || []).map(x => x.code).join(','); return ['', J, H].filter(ow => c.indexOf(CODE[ow]) >= 0).map(ow => ow || '自营'); };
  { const s = await pick({ role: 'admin', orgUnit: '' }); ok(s.length === 3, '④ 运维勾选单列三家：' + s.join('、'), 'a'); }
  for (const [me, want, nm] of [[{ role: 'keeper', orgUnit: H }, [H], '本部库管'], [{ role: 'keeper', orgUnit: J }, [J], '集采库管'], [{ role: 'sales', orgUnit: H }, [H], '本部业务经理'], [{ role: 'purchase', orgUnit: J }, [J], '集采物采'], [{ role: 'boss', orgUnit: H }, [H], '本部领导'], [{ role: 'sales', orgUnit: '贸易分公司' }, ['自营'], '山晋业务经理']]) {
    const s = await pick(me); ok(same(s, want), '④ ' + nm + ' 勾选单只列 ' + want.join('') + '：' + (s.join('、') || '无'), 'n');
  }
  // ⑤ aitrade 收件人
  const RC = L.load('cloudfunctions/aitrade/recipients.js', mode ? { replace: [{ from: FIX.rc.from, to: FIX.rc[mode] }] } : undefined);
  for (const u of [{ role: 'admin' }, { role: 'admin', orgUnit: J }, { role: 'admin', orgUnit: H }]) ok(RC.selfBookOff(u) === false, '⑤ 运维' + (u.orgUnit ? '（挂 ' + u.orgUnit + '）' : '') + ' 照收自营派单、提醒、能盯库存', 'a');
  for (const u of [{ role: 'purchase', orgUnit: H }, { role: 'sales', orgUnit: H }, { role: 'boss', orgUnit: H }, { role: 'purchase', orgUnit: J }, { role: 'boss', orgUnit: J }]) ok(RC.selfBookOff(u) === true, '⑤ ' + u.orgUnit + ' ' + u.role + ' 照旧不收自营派单（问452 不松）', 'n');
  console.log('  小计：' + n + ' 条，运维侧不过 ' + adminBad + '，普通角色侧不过 ' + normBad);
  return { adminBad, normBad };
}
(async () => {
  console.log('\n【d5634】问454 AI 侧：运维三家全看；普通角色照问452 隔离');
  const r0 = await phase('修后');
  const rA = await phase('反证 A：撤掉运维放开（回到问452）', 'A');
  const rB = await phase('反证 B：放开扩到人人', 'B');
  let bad = 0; const fin = (x, m) => { console.log((x ? '  ✅ ' : '  ❌ ') + m); if (!x) bad++; };
  console.log('\n══ 总判 ══');
  fin(r0.adminBad === 0 && r0.normBad === 0, '修后全过（运维侧 ' + r0.adminBad + '、普通侧 ' + r0.normBad + ' 不过）');
  fin(rA.adminBad >= 5, '反证 A 运维侧五处都变红（' + rA.adminBad + ' 条红）');
  fin(rB.normBad >= 5, '反证 B 普通角色侧变红（' + rB.normBad + ' 条红）');
  console.log('\n结果：' + (bad ? '❌ d5634 ' + bad + ' 项不过' : '✅ d5634 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5634 异常'); process.exit(2); });
