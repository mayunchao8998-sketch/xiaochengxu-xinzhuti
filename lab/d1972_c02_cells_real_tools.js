// d1972 · 2026-10-16 C02「出处 ›」补做：库存、待出库、本周计划 三类数字格，用真实工具形状（assistant.answer 真跑）
//   1 库存：data.cells「在库（吨）」带还剩货的入库单；来源吨加总＝在库吨；cellSources 挂上、单号都在本范围
//   2 计划：data.cells「待出库（吨）」「本周计划（单）」带名下的计划；吨相加／个数＝格里的数；cellSources 挂上
//   3 别单位的单号塞进 src：该格整格不挂（不给残缺来源），塞进去的 id 不会出现在任何输出里
//   4 数在同一工具结果里找不到＝不挂；单号对不上数（sum 差 0.5 吨）＝不挂
//   5 分公司领导的库存不带单号层；客户（guest）的计划不出格；别人名下的计划不进名下集合、不被算
//   6 随答案下发的 cells（k/v）是工具给的，不含来源；服务端 index 用 ownPlanIds＋ownOrdersOf 做范围
// 撤修反证（每条贴两次末行）：去掉范围过滤、单号对数不核、数不必在结果里、库存不带单号、计划不限名下
const K = require('./d1900_common');
const { U, ok } = K;
const SS = require('./load').S;
const asstFn = async (rep, who, intent, args) => {
  const a = K.mkAsst(rep), dat = K.load('cloudfunctions/ai/data.js'), me = Object.assign({}, who);
  const env = { asOf: () => '', orders: () => dat.orders(), ownOrders: () => dat.scopedOrders(me), prices: () => dat.prices(), plans: () => dat.scopedPlans(me) };
  K.as(who._openid);
  const r = await a.answer(me, intent, args || {}, K.today, env);
  const vis = { order: new Set((await a.ownOrdersOf(env, me)).map(o => String(o._id))), plan: new Set(await a.ownPlanIds(env, me)) };
  return { a, r, vis, me };
};
const seedPlans = () => {
  const mk = (id, code, op, st, w, day) => ({ _id: id, schemeCode: code, _openid: op, status: st, totalWeight: w, planDate: day, byRole: 'boss', createTime: new Date() });
  SS.plans.push(mk('pl1', 'JH-1', U.b._openid, 'approved', 8, K.today), mk('pl2', 'JH-2', U.b._openid, 'locked', 2, K.today), mk('pl3', 'JH-3', U.b._openid, 'pending', 4, K.today),
    mk('plX', 'JH-X', 'o-other', 'approved', 5, K.today));
};
async function suite(tag, rep) {
  K.seed(); seedPlans();
  const st = await asstFn(rep && rep.n, U.b, 'stock'), sc = (st.r.data && st.r.data.cells) || [];
  const c1 = sc[0] || {};
  const sum = a => Math.round(a.reduce((n, x) => n + x.t, 0) * 1000) / 1000;
  ok('1a', c1.k === '在库（吨）' && c1.src && c1.src.length >= 1 && Math.abs(sum(c1.src) - Number(c1.v)) < 0.0015, tag + '1a 库存格「' + c1.k + ' ' + c1.v + '」带 ' + ((c1.src || []).length) + ' 张入库单、吨相加＝' + (c1.src ? sum(c1.src) : '—'));
  const g1 = st.a.cellSources(st.r.table, [{ tool: 'getStock', result: st.r }], st.vis);
  ok('1b', g1['在库（吨）'] && g1['在库（吨）'].length === c1.src.length && g1['在库（吨）'].every(x => st.vis.order.has(x.id) && x.kind === 'order'), tag + '1b 库存格挂上、每个单号都在本范围');
  const pl = await asstFn(rep && rep.n, U.b, 'myPlans'), pc = (pl.r.data && pl.r.data.cells) || [];
  ok('2a', pc.length === 2 && pc[0].k === '待出库（吨）' && pc[0].v === '10.000' && pc[0].src.map(x => x.id).sort().join() === 'pl1,pl2' && pc[1].k === '本周计划（单）' && pc[1].v === '3' && pc[1].src.length === 3 && pc.every(c => c.src.every(x => x.kind === 'plan')), tag + '2a 计划格：待出库 ' + pc[0].v + ' 吨（' + pc[0].src.length + ' 张）、本周计划 ' + pc[1].v + ' 单；别人名下的 plX 不在里面');
  const g2 = pl.a.cellSources(pl.r.table, [{ tool: 'getMyPlans', result: pl.r }], pl.vis);
  ok('2b', g2['待出库（吨）'] && g2['本周计划（单）'] && !JSON.stringify(g2).includes('plX'), tag + '2b 两个计划格都挂上、没有别人名下的计划');
  // 3 别单位单号塞进 src
  const hurt = (res, which, fake) => { const r = JSON.parse(JSON.stringify(res)); r.data.cells[which].src.push(fake); return r; };
  const gs = st.a.cellSources(st.r.table, [{ tool: 'getStock', result: hurt(st.r, 0, { code: 'RK-FOREIGN', id: 'oFOREIGN', t: 0, kind: 'order' }) }], st.vis);
  const gp = pl.a.cellSources(pl.r.table, [{ tool: 'getMyPlans', result: hurt(pl.r, 0, { code: 'JH-FOREIGN', id: 'plFOREIGN', t: 0, kind: 'plan' }) }], pl.vis);
  const gw = pl.a.cellSources(pl.r.table, [{ tool: 'getMyPlans', result: hurt(pl.r, 1, { code: 'JH-FOREIGN', id: 'plFOREIGN', t: 0, kind: 'plan' }) }], pl.vis);
  ok('3a', !('在库（吨）' in gs) && !JSON.stringify(gs).includes('FOREIGN'), tag + '3a 库存格塞进别单位的入库单：整格不挂、塞的 id 不出');
  ok('3b', !('待出库（吨）' in gp) && !JSON.stringify(gp).includes('FOREIGN') && ('本周计划（单）' in gp), tag + '3b 待出库格塞进别人的计划：该格不挂、塞的 id 不出，别的格不受牵连');
  ok('3c', !('本周计划（单）' in gw) && !JSON.stringify(gw).includes('FOREIGN') && ('待出库（吨）' in gw), tag + '3c 本周计划格塞进别人的计划：该格不挂、塞的 id 不出');
  const wrongKind = pl.a.cellSources(pl.r.table, [{ tool: 'getMyPlans', result: hurt(pl.r, 0, { code: 'x', id: 'o1', t: 0, kind: 'plan' }) }], pl.vis);
  ok('3d', !('待出库（吨）' in wrongKind), tag + '3d 拿订单 id 冒充计划 id 也不过（计划集合只认计划）');
  // 4 数核验
  const noNum = JSON.parse(JSON.stringify(st.r)); noNum.data.cells[0].v = '777.7'; noNum.data.cells[0].src[0].t += 777.7 - Number(c1.v);
  const g4 = st.a.cellSources(st.r.table, [{ tool: 'getStock', result: noNum }], st.vis);
  const off = JSON.parse(JSON.stringify(pl.r)); off.data.cells[0].src[0].t += 0.5;
  const g4b = pl.a.cellSources(pl.r.table, [{ tool: 'getMyPlans', result: off }], pl.vis);
  ok('4a', !('在库（吨）' in g4), tag + '4a 格里的数在这个工具结果里找不到（777.7）＝不挂');
  ok('4b', !('待出库（吨）' in g4b) && ('本周计划（单）' in g4b), tag + '4b 单号吨数相加对不上格里的数（差 0.5 吨）＝该格不挂');
  // 5 范围
  K.seed(); seedPlans();
  const ub = await asstFn(rep && rep.n, U.u, 'stock');
  ok('5a', !(ub.r.data && ub.r.data.cells), tag + '5a 分公司领导的库存不带单号层');
  K.seed(); seedPlans();
  const sales = await asstFn(rep && rep.n, U.s, 'myPlans');
  ok('5b', !JSON.stringify(sales.r.data || {}).includes('plX') && !JSON.stringify(sales.r.data || {}).includes('pl1'), tag + '5b 业务经理的计划格里没有别人名下的计划');
  ok('5c', !(await (async () => { const a = K.mkAsst(rep && rep.n); return (await a.ownPlanIds({ plans: async () => SS.plans }, U.b)).includes('plX'); })()), tag + '5c 名下计划集合不含别人的计划');
  const ai = require('fs').readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
  ok('6', /cellSources\(last \? last\.result\.table : \[\], outs, \{ order: new Set\(\(await asst\.ownOrdersOf\(penv, me\)\)\.map\(o => String\(o\._id\)\)\), plan: new Set\(planIds\) \}\)/.test(ai) && /cells: require\('\.\/lockslot\.js'\)\.cashCell\(me, asst, gcells\.concat\(judgeCells\)\),/.test(ai) && /map\(c => \(\{ k: String\(c\.k\), v: String\(c\.v\) \}\)\)/.test(ai), tag + '6 服务端（2026-10-24 问088 L363 a8dca758：cells 外包 lockslot.cashCell，仍只传 gcells 的 k/v）：范围＝ownOrdersOf＋ownPlanIds，随答案下发的 cells 只有 k/v、不含来源');
}
(async () => {
  console.log('\n【d1972】库存／待出库／本周计划 三类格');
  await suite('', null);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (name, rep) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { await suite('', rep); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条｜末行红：' + String(red[red.length - 1] || '').replace(/^\s*❌\s*/, '').slice(0, 70));
  };
  const F = (from, to) => ({ n: [{ from, to }] });
  await rev('去掉本范围过滤', F("(x.kind === 'plan' ? visible.plan : visible.order).has(String(x.id))", 'true'));
  await rev('单号对数不核', F("if (!(c.chk === 'count' ? rows.length === v : c.chk === 'sum' ? Math.abs(tot - v) <= 0.0015 : false)) return;", ''));
  await rev('数不必在结果里', F("!ns.every(n => pool(o).indexOf(n) >= 0)) return;\n      const rows = c.src", "false) return;\n      const rows = c.src"));
  await rev('被丢过单号也照挂', F('if (rows.length !== c.src.length) return;', ''));
  await rev('库存不带单号', F('rows.map(x => x.srcIns || [])', 'rows.map(x => [])'));
  await rev('计划不限名下', F("return (ps || []).filter(p => (p._openid === me._openid ||", "return (ps || []).filter(p => (true ||"));
  K.done('d1972');
})();
