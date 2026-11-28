// d2296 · 2026-10-17 Q09：工具说明与报错带下一步（不整段重写 33 条说明，额度扛不住；只改共用参数、补重叠工具的边界、截断与没权限的返回带下一步）
// 正例：DATE、SPEC 说明与入口归一一致；getMySales、getDocStatus、getCustomer 写明边界；截断结果带 note；没权限的返回带 note、模型看得到；
//       各岗位工具说明总字数比改前多不过 120 字；d2160 锁的原词还在
// 089-6-04 起另加 t7b：每轮真正送模型的工具说明（function 外包后的 JSON）＋工具目录，领导、运维、业务、物采、库管最坏 ≤ 3000 字（改前整套一万以上）
// 反证：用 D2296_MUT=<k> 重跑本文件（child），撤掉对应修复，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2296_MUT || '';
const root = path.join(__dirname, '..');
const SEL = 'cloudfunctions/ai/toolsel.js', AS = 'cloudfunctions/ai/assistant.js', LLM = 'cloudfunctions/ai/llm.js', SRV = 'cloudfunctions/ai/index.js';
const MUTS = {
  old_date: [AS, "description: '必须是 YYYY-MM-DD，不写「本周」「本月」' }", "description: '日期 YYYY-MM-DD，或「上月」「本周」' }"],   // 问415 二轮（审核 11-02）：日期参数改成只收 YYYY-MM-DD，撤修＝回到旧写法
  old_spec: [AS, "description: '规格，用户写法原样传，不填=全部' }", "description: '规格，不填=全部' }"],
  plan_date_raw: [AS, "planDate: { type: 'string', description: '提货日期 YYYY-MM-DD（这里不经入口归一，要换算好再填）' }", 'planDate: DATE'],
  no_bound: [AS, '；某客户、某规格的成交明细用 getSales', ''],
  no_trunc_arr: [LLM, 'shown: n, note: TRUNC_NOTE });', 'shown: n });'],
  no_trunc_text: [LLM, 'shown: Math.max(0, MAXC - 400), note: TRUNC_NOTE, text:', 'shown: Math.max(0, MAXC - 400), text:'],
  bloat_desc: [AS, "getStock:      { intent: 'stock', description: '按规格查本公司在库吨数", "getStock:      { intent: 'stock', description: '" + '这是一段被无故加长的说明'.repeat(30) + "按规格查本公司在库吨数"],   // 问1276：往已有工具里塞字，t7 必须变红
  cap_huge: [SEL, 'const CAP = 3000;', 'const CAP = 300000;'],   // 089-6-04：撤掉 3000 字上限，t7b 必须变红
  no_denied_note: [SRV, "return { error: '没有权限', note: '这个岗位查不了这一项；直接告诉用户看不了，不要换别的工具凑数' }; }", "return { error: '没有权限' }; }"]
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
  // assistant.js、llm.js 走 require（不经 load.js 的读源码），在模块缓存里换
  if (m[0] !== SRV) {
    require('./load');   // 先装 wx-server-sdk 桩的解析钩子，assistant.js、llm.js 的依赖才找得到
    const Module = require('module'), p = path.join(root, m[0]);
    const src = fs.readFileSync(p, 'utf8'); const mod = new Module(p, module); mod.filename = p; mod.paths = Module._nodeModulePaths(path.dirname(p)); mod._compile(src, p); mod.loaded = true; require.cache[p] = mod;
  }
}
const { ai, llm, asst, S, as, seed, fake } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d2296】Q09 工具说明与报错带下一步' + (MUT ? '（撤修：' + MUT + '）' : ''));
  const T = asst.TOOLS, dsc = n => String((T[n] || {}).description || '');
  const P = (n, k) => String((((T[n] || {}).parameters || {}).properties || {})[k] && T[n].parameters.properties[k].description || '');
  ok(/必须是 YYYY-MM-DD/.test(P('getStock', 'date')) && /必须是 YYYY-MM-DD/.test(P('getSales', 'from')) && /不写「本周」「本月」/.test(P('getSales', 'from')) && !/原样传/.test(P('getStock', 'date')), 't1 日期说明写明必须是 YYYY-MM-DD、不写「本周」「本月」（问415 二轮；入口 normDate 仍兜底人话日期）');
  ok(/用户写法原样传/.test(P('getStock', 'spec')) && /不填=全部/.test(P('getStock', 'spec')), 't2 规格说明写明可原样传用户写法、不填=全部');
  ok(/YYYY-MM-DD/.test(P('draftPlan', 'planDate')) && !/原样传|上月|本周/.test(P('draftPlan', 'planDate')), 't2b 提计划日期不经入口归一，说明不叫模型传「上月」「本周」');
  ok(/getSales/.test(dsc('getMySales')), 't3 getMySales 指到 getSales（业务经理两个都有）');
  ok(/docNo/.test(dsc('getDocStatus')) && !!((T.getDocStatus.parameters.properties || {}).docNo), 't4 getDocStatus 说明指到 docNo 且参数里真有 docNo（问350：给单号查状态由本工具接，原来指到 getApprovals 作废）');
  ok(/getCustOverview/.test(dsc('getCustomer')), 't5 getCustomer 指到 getCustOverview');
  // 边界只指本岗位拿得到的工具
  const pairs = [['getMySales', 'getSales'], ['getDocStatus', 'getApprovals'], ['getCustomer', 'getCustOverview']];
  const roles = ['boss', 'admin', 'sales', 'purchase', 'keeper', 'guest'];
  const lost = [];
  roles.forEach(r => { const names = asst.toolsFor(r).map(t => t.name); pairs.forEach(([a, b]) => { if (names.indexOf(a) >= 0 && names.indexOf(b) < 0) lost.push(r + ':' + a + '→' + b); }); });
  ok(lost.length === 0, 't6 新补的边界指向的工具，本岗位都拿得到' + (lost.length ? '：' + lost.join('、') : ''));
  // 字数：改前 boss 2554、admin 2616、sales 2173、purchase 1691、keeper 1277、guest 268（说明正文，不含参数）
  const BASE = { boss: 2554, admin: 2616, sales: 2173, purchase: 1691, keeper: 1277, guest: 268 };
  // 问1276：BASE 是 10-17 的「改前」数。此后用户令新增的 22 个工具（问1004 盈利／漏斗／行情等批，各自说明在 t7b 每轮 ≤ 3000 字里把关）不算进「改前已有说明」的增量；
  // 已有工具说明变长照旧 120 字封顶（新增清单是写死的名单，往已有工具里塞字、或把新工具说明写长再冒充新增都过不了：前者超 120，后者被 t7b 的每轮上限逮住）
  const NEWER = ['findDoc', 'getBilled', 'getPurchasePrice', 'getQuoteRoom', 'getBreakevenFifo', 'getHoldInterest', 'getLossJudge', 'getCashEnough', 'getWeekDiff', 'getMarginCompare', 'getSummaryReport', 'getMonthTrial', 'getStockValue', 'getShipTrend', 'getCustChange', 'getLowSales', 'getPriceSim', 'getReconEx', 'getApprovalStats', 'getFunnel', 'getShipShift', 'getMarketRef'];
  const oldTotal = r => asst.toolsFor(r).filter(t => NEWER.indexOf(t.name) < 0).reduce((s, t) => s + t.description.length, 0);
  const over = roles.filter(r => oldTotal(r) - BASE[r] > 120);
  ok(over.length === 0, 't7 各岗位工具说明总字数比改前多不过 120 字' + (over.length ? '：超的 ' + over.join('、') : ''));
  // 089-6-04 t7b：按需展开后每轮送模型的工具说明＋目录（599 句基线句里最坏的一句），不许再回到整套
  const SELM = require('../cloudfunctions/ai/toolsel.js'), qsAll = Object.keys(require('./d2702_baseline.json').data), worst = {};
  ['boss', 'admin', 'sales', 'purchase', 'keeper'].forEach(r => {
    const tl = asst.toolsFor(r); worst[r] = 0;
    qsAll.forEach(q => { const v = SELM.create(r, tl, q, []).view(); const n = JSON.stringify(v.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }))).length + (v.index ? v.index.length + 2 : 0); worst[r] = Math.max(worst[r], n); });
  });
  const over2 = Object.keys(worst).filter(r => worst[r] > 3000);
  ok(over2.length === 0, 't7b 每轮送模型的工具说明＋目录最坏 ≤ 3000 字（' + Object.keys(worst).map(r => r + ' ' + worst[r]).join('，') + '）' + (over2.length ? '：超的 ' + over2.join('、') : ''));
  ok(/getMillStock/.test(dsc('getStock')) && /只给今天[\s\S]*getPriceHistory/.test(dsc('getPrices')) && /只管我自己的单[\s\S]*getMargin/.test(dsc('getMyProfit')), 't8 d2160 锁的原词还在');
  // 截断
  const big = { ok: true, rows: Array.from({ length: 800 }, (_, i) => ({ i, name: '规格' + i, w: 12.5 })) };
  const toolContent = llm.toolContent;
  ok(typeof toolContent === 'function', 't9 拿得到 toolContent');
  if (typeof toolContent === 'function') {
    const a = JSON.parse(toolContent(big));
    ok(a.truncated === true && /只给了一部分/.test(a.note || '') && /缩小/.test(a.note || '') && a.rows.length === a.shown, 't10 数组截断带 note（说明只列了一部分、怎么缩小）且条数一致');
    const b = JSON.parse(toolContent('字'.repeat(9000)));
    ok(b.truncated === true && /只给了一部分/.test(b.note || ''), 't11 大段文字截断也带 note');
    const c = JSON.parse(toolContent({ ok: true, rows: [{ a: 1 }] }));
    ok(!('note' in c) && !('truncated' in c), 't12 不截断时原样，不加 note');
  }
  // 没权限：库管调 getMargin（库管没有这个工具），模型看得到带下一步的报错
  seed();
  const rec = {};
  fake([{ call: 'getMargin', args: {} }, { say: '这一项库管看不了。' }], rec);
  as('o-k');
  await ai.main({ action: 'assistant', question: '这个月整体情况怎么样' });   // 问276-2：「毛利多少」库管现在进模型前就被程序拦下；这里测工具层的闸，换不触发前置拦截的问法
  const seenDenied = rec.seen.find(t => /没有权限/.test(t)) || '';
  ok(rec.n >= 2 && !!seenDenied, 't13 库管调没给的工具被拒，模型收到「没有权限」（调用 ' + rec.n + ' 次）');
  ok(/直接告诉用户看不了/.test(seenDenied) && /不要换别的工具凑数/.test(seenDenied), 't14 拒的返回带下一步');
  ok(!/\d/.test(seenDenied.replace(/"[a-z]+"/g, '')), 't15 拒的返回不带数');
  // 反证
  if (!MUT) {
    const reds = Object.keys(MUTS).map(k => {
      const o = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2296_MUT: k }), encoding: 'utf8', timeout: 120000 });
      const red = o.status !== 0 && /❌/.test(o.stdout) && !/撤修锚点没找到/.test(o.stdout);
      console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后' + (red ? '变红' : '没变红'));
      if (!red) bad++;
      return red;
    });
    console.log(bad ? '\n❌ d2296 有 ' + bad + ' 处不过' : '\n✅ d2296 正例全过，反证 ' + reds.filter(Boolean).length + '/' + reds.length + ' 全红');
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
