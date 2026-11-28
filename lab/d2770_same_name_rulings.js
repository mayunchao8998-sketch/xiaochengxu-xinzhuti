// -*- coding: utf-8 -*-
// d2770 · 2026-10-19 问089-6-07：同名不同数裁定（审核 10-18 定）
// 正例：
//   ① 业务经理在库货值＝与「在库压款」同范围（此前只剩自己名下出库单，在库恒为 0）：全部规格、单规格都等于压款，且是 FIFO 成本合计（不是均价）；公司领导、运维、物采的结果钉死不变
//   ② 毛利三入口（biz_gross_wan／margin_gross_wan／margin_cmp_diff_wan）各有独立 id，查询结果各带自己实际用的窗口；回答里没写窗口起止日，出口由程序补「统计窗口」句，已写了不重复
//   ③ 保本价、采购价、在库吨／现货吨：各自独立 id、名字不同、叫法不串
// 反证：D2770_MUT=<k> 重跑本文件（child），撤掉对应实现，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2770_MUT || '';
const root = path.join(__dirname, '..');
const FIN = 'cloudfunctions/ai/finnum.js', MET = 'cloudfunctions/ai/metrics.js', SRV = 'cloudfunctions/ai/index.js';
const MUTS = {
  stock_own_scope: [FIN, "me.role === 'sales' ? await env.orders() : await H.ownOrdersOf(env, me)", "await H.ownOrdersOf(env, me)"],
  hold_own_scope: [FIN, "const st = core.stockBySpec(me.role === 'sales' ? await env.orders() : await H.ownOrdersOf(env, me), await env.prices(), today)[specKey(s)];", "const st = core.stockBySpec(await H.ownOrdersOf(env, me), await env.prices(), today)[specKey(s)];"],
  stock_avg: [FIN, "const value = rows.reduce((t, x) => t + num(x.cost), 0)", "const value = rows.reduce((t, x) => t + num(x.bal) * (num(x.cost) / num(x.bal) + 37), 0)"],
  biz_args: [MET, "{ period: 'custom', start: A.start, end: A.end }", "{ start: A.start, end: A.end }"],
  win_ids_off: [MET, "const WIN_IDS = ['biz_gross_wan', 'margin_gross_wan', 'margin_cmp_diff_wan'];", "const WIN_IDS = [];"],
  win_no_prev: [MET, "return pf ? { from: f, to: t, prevFrom: pf, prevTo: pt } : { from: f, to: t };", "return { from: f, to: t };"],
  win_text_off: [MET, "return parts.length ? '（统计窗口：'", "return false ? '（统计窗口：'"],
  win_dup: [MET, "if ((tx.indexOf(dayCN(w.from, yr)) >= 0 || tx.indexOf(w.from) >= 0) && (tx.indexOf(dayCN(w.to, yr)) >= 0 || tx.indexOf(w.to) >= 0)) return;", ""],
  srv_win_off: [SRV, "if (winTx) text = text.replace(/\\s+$/, '') + '\\n' + winTx;", ""],
  id_merge: [MET, "{ id: 'stock_spot_guest',", "{ id: 'stock_tons',"],
  id_merge_be: [MET, "{ id: 'breakeven_fifo',", "{ id: 'breakeven_avg',"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
  if (m[0] !== SRV) {
    require('./load');
    const Module = require('module'), p = path.join(root, m[0]);
    const src = fs.readFileSync(p, 'utf8'); const mod = new Module(p, module); mod.filename = p; mod.paths = Module._nodeModulePaths(path.dirname(p)); mod._compile(src, p); mod.loaded = true; require.cache[p] = mod;
  }
}
const { ai, as, fake, asst, S } = require('./d2050_common');
const seedE = require('./aieval/seed').seed;
const seed = () => seedE(S);   // 与 d2700 同一份 aieval 种子（在库 218.000 吨，Φ18×9000 压款 29.400 万元）
const core = require('../cloudfunctions/ai/core.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const meOf = w => S.users.find(u => u._openid === w);
const A = async (w, intent, args) => { const me = meOf(w); return asst.answer(me, intent, args || {}, today(), ai._t.envLazy(me)); };
const SPEC = 'Φ18×9000';
(async () => {
  console.log('\n【d2770】同名不同数裁定' + (MUT ? '（撤修：' + MUT + '）' : ''));
  seed();
  asst.FLAGS.queryMetric = true;
  const M = require('../cloudfunctions/ai/metrics.js');
  // ① 在库货值
  const hold = await A('o-sA', 'holding', {}), holdS = await A('o-sA', 'holding', { spec: SPEC });
  const sv = await A('o-sA', 'fnStockValue', {}), svS = await A('o-sA', 'fnStockValue', { spec: SPEC });
  const holdTot = s => { const m = String(s.text).match(/压款合计 ([\d.]+) 万元/); return m ? Number(m[1]) : NaN; };
  ok(sv.data && sv.data.value > 0, 'a1 业务经理在库货值非零（' + (sv.data && sv.data.value) + ' 元）');
  ok(sv.data && Math.abs(sv.data.value / 10000 - holdTot(hold)) < 0.0005, 'a2 业务经理在库货值＝在库压款合计 ' + holdTot(hold) + ' 万元（' + (sv.data && sv.data.value / 10000) + '）');
  ok(svS.data && Math.abs(svS.data.value / 10000 - holdTot(holdS)) < 0.0005 && svS.data.value > 0, 'a3 单规格也与压款一致（' + (svS.data && svS.data.value / 10000) + ' 对 ' + holdTot(holdS) + '）');
  const fifoAll = core.stockBySpec(await ai._t.envLazy(meOf('o-sA')).orders(), await ai._t.envLazy(meOf('o-sA')).prices(), today());
  const fifoSum = Object.keys(fifoAll).map(k => fifoAll[k]).filter(x => x.bal > 0).reduce((t, x) => t + Number(x.cost || 0), 0);
  ok(sv.data && sv.data.method === 'FIFO' && Math.abs(sv.data.value - core.r2(fifoSum)) < 0.01, 'a4 货值是 FIFO 在库成本合计 ' + core.r2(fifoSum) + ' 元（不是均价）');
  const q = await A('o-sA', 'queryMetric', { metric: 'stock_value_wan' }), qh = await A('o-sA', 'queryMetric', { metric: 'hold_amount_wan' });
  ok(q.value > 0 && q.value === qh.value, 'a5 指标表：stock_value_wan＝hold_amount_wan＝' + qh.display + ' 万元（业务经理）');
  const hi = await A('o-sA', 'fnHoldInterest', { spec: SPEC, days: 10 });   // 审核加：只给规格算压款利息，业务经理也用公司在库吨
  ok(!/库里没有货/.test(String(hi.text)) && /在库吨数/.test(String(hi.text)), 'a5b 业务经理只给规格算压款利息：取到在库吨（' + String(hi.text).slice(0, 40) + '）');
  // 其余岗位钉死（改前改后相同）
  const PIN = { 'o-bT': 660000, 'o-a': 660000, 'o-p': 660000 };
  for (const w of Object.keys(PIN)) { const r = await A(w, 'fnStockValue', {}); ok(r.data && r.data.value === PIN[w] && r.data.method === 'FIFO', 'a6 ' + meOf(w).role + ' 在库货值钉死 ' + PIN[w] + ' 元（' + (r.data && r.data.value) + '）'); }
  const kp = await A('o-k', 'fnStockValue', {});
  ok(kp.refused === true, 'a7 库管仍看不了在库货值');
  // ② 毛利三入口
  const ids = ['biz_gross_wan', 'margin_gross_wan', 'margin_cmp_diff_wan'];
  ok(ids.every(i => M.BY_ID[i]) && new Set(ids).size === 3, 'b1 毛利三个入口各有独立 id');
  const rg = { from: '2026-09-01', to: '2026-09-20' };
  const w1 = await A('o-bT', 'queryMetric', { metric: 'biz_gross_wan' });
  const w2 = await A('o-bT', 'queryMetric', { metric: 'margin_gross_wan' });
  const w3 = await A('o-bT', 'queryMetric', { metric: 'margin_cmp_diff_wan', range: rg });
  const w2b = await A('o-bT', 'queryMetric', { metric: 'margin_gross_wan', range: { from: '2026-09-10', to: '2026-09-18' } });
  const w1b = await A('o-bT', 'queryMetric', { metric: 'biz_gross_wan', range: { from: '2026-09-10', to: '2026-09-18' } });
  ok(w1.window && w1.window.from === '2026-09-14' && w1.window.to === '2026-09-20', 'b2 经营汇总毛利不给日期：窗口＝本周 9-14 至 9-20（' + JSON.stringify(w1.window) + '）');
  ok(w2.window && w2.window.from === '2026-09-01' && w2.window.to === '2026-09-20', 'b3 毛利工具不给日期：窗口＝本月 1 日到今天（' + JSON.stringify(w2.window) + '）');
  ok(w3.window && w3.window.from === '2026-09-01' && w3.window.to === '2026-09-20' && w3.window.prevFrom && w3.window.prevTo < '2026-09-01', 'b4 两段对比：带本段与前一段窗口（' + JSON.stringify(w3.window) + '）');
  ok(w2b.window && w2b.window.from === '2026-09-10' && w2b.window.to === '2026-09-18' && w1b.window && w1b.window.from === '2026-09-10' && w1b.window.to === '2026-09-18', 'b5 给了日期：窗口就是给的日期（毛利工具、经营汇总各自）');
  const sm = await A('o-sA', 'queryMetric', { metric: 'margin_gross_wan' });
  ok(sm.window && sm.window.to === '2026-09-20', 'b6 业务经理的毛利也带窗口');
  const nb = await A('o-bT', 'queryMetric', { metric: 'hold_amount_wan' });
  ok(nb.window === undefined, 'b7 非毛利指标不加窗口');
  // 出口句
  const me = meOf('o-bT');
  const mk = (r, tool) => [{ tool: tool || 'queryMetric', result: r }];
  const n1 = M.windowNote(me, mk(w2), today(), '毛利 -1.176 万元。');
  ok(n1.indexOf('9月1日至9月20日') >= 0 && n1.indexOf('毛利（FIFO）') >= 0, 'b8 出口句写明窗口（' + n1 + '）');
  ok(M.windowNote(me, mk(w2), today(), '9月1日至9月20日毛利 -1.176 万元。') === '', 'b9 回答里已写明起止日：不重复补');
  ok(M.windowNote(me, mk(w2).concat(mk(w1)), today(), '').split('；').length === 2, 'b10 同一句里用了两个入口：各列各的窗口');
  ok(M.windowNote({ role: 'guest' }, mk(w2), today(), '') === '' && M.windowNote(me, mk(Object.assign({}, w2, { noData: true, value: null })), today(), '') === '', 'b11 客户岗、取不到数：不补');
  ok(M.windowNote(me, mk(w2, 'getMargin'), today(), '') === '', 'b12 不是指标表的调用：不补');
  // 端到端：模型回答没写窗口，程序补
  const rec = {};
  fake([{ fn: p => ({ call: 'queryMetric', args: { metric: 'margin_gross_wan' } }) }, { say: '毛利 -1.176 万元。' }], rec);
  as('o-bT');
  const r = await ai.main({ action: 'assistant', question: '这个指标查一下', history: [] });
  const tx = String((r.data && r.data.text) || '');
  ok(/统计窗口：毛利（FIFO） 9月1日至9月20日/.test(tx), 'b13 端到端：回答末尾由程序补统计窗口（' + tx.replace(/\n/g, '/') + '）');
  // b14：空表直出时模型的话不被采用，端到端测不到去重；直接测出口句函数：回答自己写了窗口起止日就不重复
  const role0 = M.BY_ID.margin_gross_wan.roles[0], outs0 = [{ tool: 'queryMetric', result: { metric: 'margin_gross_wan', name: '毛利（FIFO）', value: -1.176, window: { from: '2026-09-01', to: '2026-09-20' } } }];
  const wn1 = M.windowNote({ role: role0 }, outs0, '2026-09-25', '9月1日至9月20日毛利 -1.176 万元。'), wn2 = M.windowNote({ role: role0 }, outs0, '2026-09-25', '毛利 -1.176 万元。');
  ok(wn1 === '' && /统计窗口：毛利（FIFO） 9月1日至9月20日/.test(wn2), 'b14 回答自己写了窗口就不重复、没写才补（' + wn1 + '／' + wn2 + '）');
  // ③ 保本价、采购价、在库吨／现货吨
  const PAIRS = [['stock_tons', 'stock_spot_guest']];   // 问770：两条均价指标（breakeven_avg、inbound_avg_cost）已删，保本价、采购价各只剩一个口径
  const allIds = M.ROWS.map(x => x.id);
  ok(new Set(allIds).size === allIds.length, 'c1 指标表 id 全部唯一（' + allIds.length + ' 个）');
  ok(!M.BY_ID.breakeven_avg && !M.BY_ID.inbound_avg_cost && M.BY_ID.breakeven_fifo && M.BY_ID.purchase_price, 'c1b 问770：均价类指标不存在，保本价只剩先进先出一个口径、采购价一个口径');
  PAIRS.forEach(p => {
    ok(M.BY_ID[p[0]] && M.BY_ID[p[1]] && M.BY_ID[p[0]].name !== M.BY_ID[p[1]].name && M.BY_ID[p[0]] !== M.BY_ID[p[1]], 'c2 ' + p.join('／') + ' 各自独立、名字不同');
  });
  ok(M.SAME_NAME.filter(x => x.ids.length === new Set(x.ids).size && x.ids.every(i => M.BY_ID[i])).length === M.SAME_NAME.length, 'c3 同名登记里的 id 都真实存在且不重复');
  const bk = await A('o-bT', 'queryMetric', { metric: 'breakeven_fifo', spec: SPEC }), ba = await A('o-bT', 'queryMetric', { metric: 'breakeven_avg', spec: SPEC });
  ok(bk.metric === 'breakeven_fifo' && !ba.metric && !ba.value, 'c4 保本价只答先进先出；已删的均价 id 查不到数（' + bk.metric + '／' + ba.metric + '）');
  const pp = await A('o-sA', 'queryMetric', { metric: 'purchase_price', spec: SPEC }), ic = await A('o-bT', 'queryMetric', { metric: 'inbound_avg_cost', spec: SPEC });
  ok(pp.metric === 'purchase_price' && pp.value > 0 && !ic.metric && !ic.value, 'c5 采购价两个 id 各自答自己：业务经理看得到采购价 ' + pp.display + '，入库成本均价另一个 id（公司领导 ' + ic.display + '）');
  const st = await A('o-bT', 'queryMetric', { metric: 'stock_tons' }), sg = await A('o-g', 'queryMetric', { metric: 'stock_spot_guest' });
  ok(st.metric === 'stock_tons' && sg.metric === 'stock_spot_guest', 'c6 在库吨、现货吨各自答自己；客户只看现货吨');
  const gs = await A('o-g', 'queryMetric', { metric: 'stock_tons' });
  ok(gs.refused === true, 'c7 客户看不了内部在库吨');
  const cr = await A('o-sA', 'queryMetric', { metric: 'credit_limit' });
  ok(cr.refused !== true && !!cr.metric, 'c8 问737：额度业务经理按本单位账可看（金额全开）');
  const crg = await A('o-g', 'queryMetric', { metric: 'credit_limit' });
  ok(crg.refused === true, 'c8b 额度客户仍看不了');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2770_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status === 1 && /❌/.test(r.stdout || '');
    const n = ((r.stdout || '').match(/❌/g) || []).length;
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红 ' + n + ' 条' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2770 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
