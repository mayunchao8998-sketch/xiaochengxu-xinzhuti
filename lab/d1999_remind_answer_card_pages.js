// d1999 · G15～G20 问 AI 回答卡与页面落点（assistant.profitRemind、aiask 提醒卡、report 滞销一节）
//   1 公司领导问：回答带 remind 对象、文字数得出件数；无触发时文字说没有，不编。
//   2 读失败：不当「没事」，remind.na 含 READ。
//   3 工具清单：boss/admin/purchase/sales 有 getProfitRemind，库管／客户／闻喜库没有。
//   4 G17 slowTop：未超门槛时也给最久没出货的规格（周报普通卡常显），超门槛才有 slow 条。
//   5 页面结构：aiask 欢迎区 .rem 卡、「眼下无事，有新的我盯着」、答案下 rmd；report 滞销规格一节与 lite 降级；按钮去 aiprio。
// 撤修反证见末尾。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const me = role => ({ _id: 'u-' + role, role, status: 'active', name: role });
const RM = { ver: 'g15-1', items: [{ id: 'G15', title: 'Φ20×12000 挂牌低于在库成本' }, { id: 'G19', title: '买贵了' }], na: [], slow: [{ spec: 'Φ25', idleDays: 20 }], slowTop: { spec: 'Φ25', idleDays: 20, tons: 12 } };
async function suite(asst, tag, R) {
  R = R || require('../cloudfunctions/ai/remind_stock.js');
  const a = await asst.answer(me('boss'), 'profitRemind', {}, '2026-10-15', { remind: async () => RM });
  ok(a.remind && a.remind.items.length === 2 && /眼下有 3 件/.test(a.text) && /进价偏高 1 批/.test(a.text) && !/；/.test(a.text) && !/买贵了|挂牌低于在库成本/.test(a.text), tag + '1 公司领导：回答带 remind，文字数出 3 件（实得 ' + a.text + '）');
  const e = await asst.answer(me('boss'), 'profitRemind', {}, '2026-10-15', { remind: async () => ({ items: [], na: ['G20'], slow: [] }) });
  ok(/没有触发/.test(e.text) && /G20 暂不可用/.test(e.text), tag + '1b 无触发：说没有，并说明不可用项');
  const f = await asst.answer(me('boss'), 'profitRemind', {}, '2026-10-15', { remind: async () => { throw new Error('x'); } });
  ok(f.remind && f.remind.na.indexOf('READ') >= 0 && /暂不可算/.test(f.text) && !/没有触发/.test(f.text), tag + '2 读失败：不当没事，na 含 READ');
  const names = r => asst.toolsFor(r).map(t => t.name);
  ok(['boss', 'admin', 'purchase', 'sales'].every(r => names(r).indexOf('getProfitRemind') >= 0) && ['keeper', 'guest', 'wenxi'].every(r => names(r).indexOf('getProfitRemind') < 0), tag + '3 工具清单按岗位');
  ok(R.build && JSON.stringify(R.build({ slowSpecs: [] }, 'boss', {}) || {}).length > 0, tag + '4a build 可调用');
}
(async () => {
  console.log('\n【d1999】问 AI 回答卡与页面落点');
  const asst = load('cloudfunctions/ai/assistant.js');
  await suite(asst, '');
  const ai = rd('miniprogram/pages/aiask/index.js'), aw = rd('miniprogram/pages/aiask/index.wxml'), rj = rd('miniprogram/pages/report/index.js'), rw = rd('miniprogram/pages/report/index.wxml'), rs = rd('miniprogram/pages/report/index.wxss'), as = rd('miniprogram/pages/aiask/index.wxss');
  const page = () => {
    ok(/qRemind/.test(ai) && /rmd: remCards\(d\.remind, 4\)/.test(ai) && /\/pages\/aiprio\/index/.test(ai), '5a aiask：欢迎区取 qRemind、答案带 rmd、按钮去 aiprio');
    // 2026-10-17 审核：a79504b3 N10-A 欢迎区三条提醒线合成一组 A 摘要条（deck 不再按 item.k 分 rem 卡），出处写在卡头；e1f22abc（d720）删了报告页琥珀卡 .slh 的死样式（N17 已把琥珀卡搬进 AI 建议）
    ok(/眼下无事，有新的我盯着/.test(aw) && /wx:for="\{\{deck\}\}"/.test(aw) && /出处 \{\{item\.v\.src\}\}/.test(aw) && /item\.rmd/.test(aw) && /出处 <text class="zf"><\/text> \{\{r\.src\}\}/.test(aw) && !/出处 › /.test(aw), '5b aiask wxml：无触发行、欢迎区卡（A 摘要条带出处）、答案下卡带出处');
    ok(/\.page\.v8\.lite[^{]*\.rem\b/.test(as) || /\.lite[^{]*\.rem\b/.test(as), '5c aiask wxss：lite 降级');
    ok(/slowLoad/.test(rj) && /sl: null/.test(rj) && /sl\.cells/.test(rw) && /滞销规格/.test(rw) && !/class="slh"/.test(rw) && !/\.slh\b/.test(rs) && /aiprio/.test(rj), '5d report：滞销规格一节（普通卡常显；琥珀提醒卡已搬进 AI 建议，样式清掉）、按钮去 aiprio');
  };
  const dw = rd('miniprogram/pages/detail/index.wxml'), dj = rd('miniprogram/pages/detail/index.js'), ds = rd('miniprogram/pages/detail/index.wxss');
  ok(/plan\.review\.g18/.test(dw) && /plan\.g18/.test(dw) && /g18Go/.test(dw) && /g18Go\(\)/.test(dj) && /\.lite \.g18c/.test(ds) && /出处 <text class="zf"><\/text> \{\{plan\.g18x\.source\}\}/.test(dw) && !/出处 ›/.test(dw), '5e detail：G18 条（领导 review.g18、业务经理 plan.g18、没触发不出、lite、按钮）');
  { const gi = dw.indexOf('class="g18c"'), ab = dw.indexOf('class="actbar {{kb ? \'kbhide\' : \'\'}} {{planPri && planSub', gi), cr = dw.indexOf('class="creditnote"'), sp = dw.indexOf('class="sp3"');
    ok(gi > sp && gi > cr && ab > gi && dw.slice(gi, ab).indexOf('class="card"') < 0, '5f detail：G18 琥珀条紧贴「驳回 / 通过」栏上方（在差异事项、操作记录之后、操作栏之前，中间不隔别的卡）'); }
  page();
  const R = require('../cloudfunctions/ai/remind_stock.js');
  ok(/slowTop/.test(fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/remind_stock.js'), 'utf8')), '4 remind_stock 导出 slowTop');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, from, to) => {
    let a2; try { a2 = load('cloudfunctions/ai/assistant.js', { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(a2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条');
  };
  await rev('读失败当没事', "na: ['READ']", "na: []");
  await rev('客户也有工具', "profitRemind:{ roles: ['boss', 'admin', 'purchase', 'sales'] }", "profitRemind:{ roles: ['boss', 'admin', 'purchase', 'sales', 'guest', 'keeper'] }");
  await rev('不带 remind 对象', "remind: rm, tools: ['价格库', '在库批次'], readAt: readAt };", "};");
  {
    const RS = load('cloudfunctions/ai/remind_stock.js'), H = require('./remind_h');
    const inp0 = { specs: H.specs(), todayNo: H.day('2026-10-15'), lastOutDay: {}, lastOutDate: {}, inquiries: [{ spec: 'Φ18×9000', n: 3, milli: 20000, availableMilli: 30000, avgMarginFenPerTon: 4000 }], inbound: [] };
    inp0.specs.forEach(sp => { sp.markFen = 200000; });
    const r0 = RS.build(inp0, 'boss'), c0 = r0.calm || [];
    ok(!r0.items.some(x => x.id === 'G15' || x.id === 'G20') && c0.some(x => x.id === 'G15' && x.grid.map(g => g.label).join() === '挂牌（元/吨）,在库成本（元/吨）,在库（吨）' && !/吨/.test(x.grid[2].v)), '6a 没触发：G15 给平静卡 挂牌/在库成本/在库（无按钮）');
    ok(c0.some(x => x.id === 'G20' && x.grid.map(g => g.label).join() === '询价（笔）,缺口（吨）,可用（吨）' && x.advice === ''), '6b 没触发：G20 平静卡 询价/缺口/可用');
    const cu = RS.build(inp0, 'unit');
    ok(!cu.items.length && !(cu.calm || []).length, '6c 分公司没触发：不出平静卡（回答只一句话）');
    ok(!(RS.build(inp0, 'sales').calm || []).length, '6d 业务无平静卡（岗位隔离）');
    const pr = await asst.answer(me('boss'), 'profitRemind', {}, '2026-10-15', { asOf: () => '2026-10-15 10:20', remind: async () => ({ items: [], na: [], slow: [] }) });
    ok(JSON.stringify(pr.tools) === JSON.stringify(['价格库', '在库批次']) && pr.readAt === '10:20', '6e 回答带 tools 与 readAt（HH:MM），「查了」行由 aiask 顶部统一画');
    const pr2 = await asst.answer(me('boss'), 'profitRemind', {}, '2026-10-15', { remind: async () => ({ items: [], na: [], slow: [] }) });
    ok(pr2.readAt === '', '6f 没有 asOf 就不带时间');
  }
  const strip = (src, from) => src.split(from).join('');
  const bads = [['去掉答案下卡', () => !/item\.rmd/.test(strip(aw, 'item.rmd'))], ['去掉周报一节', () => !/滞销规格/.test(strip(rw, '滞销规格'))], ['去掉 lite 降级', () => !/\.lite \.slh/.test(strip(rs, '.lite .slh'))]];
  bads.push(['G18 条放回审批卡中间', () => !(dw.indexOf('class="g18c"') > dw.indexOf('class="sp3"') && dw.indexOf('class="g18c"') < dw.indexOf('class="log"'))]);
  bads.push(['平静卡去掉', () => !/calm/.test(strip(aw, 'calm'))]);
  bads.push(['去掉 G18 条', () => !/g18Go/.test(strip(dw, 'g18Go'))]);
  bads.forEach(([t, f]) => ok(f(), '反证 ' + t + '：对应断言会落空'));
  console.log(bad ? ('\n❌ d1999 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1999 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
