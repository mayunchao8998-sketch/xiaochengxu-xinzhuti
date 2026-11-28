// d2705 · 2026-10-18 问089-6-04：工具说明按需展开（toolsel.js ＋ index.js 的 runTool 闸 ＋ llm.js 的目录位置）
// 正例：
//   常驻：各岗位只带 3 个高频工具（加 queryMetric 若开着），其余只在目录里（每个工具一行）；开关默认关时 queryMetric 不出现，打开才进
//   展开：问句按 route.js 的类别、点名词展开该类完整说明；分不出类只给常驻＋目录；目录不重复已展开的工具
//   字数：各岗位 × 599 句（d2702 的基线句）每轮送模型的工具说明（function 外包后的 JSON）＋目录 ≤ 3000；guest 全给也 ≤ 2000
//   闸（问1053-03 改）：模型调了本岗位有、本轮没展开的工具 → 当轮补进展开名单并真执行（不再先回 retry 白耗一轮），下一步 tools 里就有它的完整说明；本岗位没有的仍「没有权限」
//   白名单不放宽：本岗位没有的工具照旧「没有权限」；程序自己查（快路径）不受闸限制
//   位置：目录在问句后、身份日期段前（身份段仍是最末）
// 反证：D2705_MUT=<k> 重跑本文件（child），撤掉对应实现，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2705_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', SEL = 'cloudfunctions/ai/toolsel.js', AS = 'cloudfunctions/ai/assistant.js';
const MUTS = {
  gate_off: [SRV, 'if (!progDepth && !TS.vis.has(name)) { TS.expand(name); return { retry: true,', 'if (false) { TS.expand(name); return { retry: true,'],
  no_cat_expand: [SEL, 'if (vis.has(n)) return;\n      vis.add(n); used += size(by[n]);', 'return;\n      vis.add(n); used += size(by[n]);'],
  cap_huge: [SEL, 'const CAP = 3000;', 'const CAP = 300000;'],
  index_off: [SEL, "list.index = rest.length && plan.mode !== 'all' ? catalogOf(rest) : '';", "list.index = '';"],
  expand_noop: [SEL, 'if (!by[name] || vis.has(name)) return false; vis.add(name); return true;', 'return false;'],
  resident_all: [SEL, "(RESIDENT[role] || []).concat(['queryMetric'])", "names.concat(['queryMetric'])"],
  index_dup: [SEL, 'const rest = names.filter(n => !vis.has(n) && !(plan.narrowed && plan.narrowed.indexOf(n) >= 0));   // 收窄掉的工具连目录也不列（目录里留着，模型照样会点它）\n    list.index', 'const rest = names.slice();\n    list.index'],
  flag_on: [AS, 'FLAGS.mergeStock = false;', 'FLAGS.mergeStock = false; FLAGS.queryMetric = true;']   // 开关改成 defineProperty 访问器后，原锚点 FLAGS = { queryMetric: false } 已不存在，换成等价的「把开关打开」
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
    require('./load');   // 先装 wx-server-sdk 桩的解析钩子
    const Module = require('module'), p = path.join(root, m[0]);
    const src = fs.readFileSync(p, 'utf8'); const mod = new Module(p, module); mod.filename = p; mod.paths = Module._nodeModulePaths(path.dirname(p)); mod._compile(src, p); mod.loaded = true; require.cache[p] = mod;
  }
}
const { ai, llm, asst, S, as, seed, fake } = require('./d2050_common');
const SELM = require('../cloudfunctions/ai/toolsel.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ROLES = ['boss', 'admin', 'sales', 'purchase', 'keeper'];
const RES = { boss: ['getStock', 'getPrices', 'getBizSummary'], admin: ['getStock', 'getPrices', 'getBizSummary'], sales: ['getStock', 'getMyPlans', 'getPrices'], purchase: ['getStock', 'getPrices', 'getArrivals'], keeper: ['getStock', 'getArrivals', 'getApprovals'] };
const wrap = list => list.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
const make = (role, q, h) => { const tl = asst.toolsFor(role); const s = SELM.create(role, tl, q, h || []); const v = s.view(); return { s, v, tl, names: v.map(t => t.name), idx: v.index || '' }; };
const payload = (v) => JSON.stringify(wrap(v)).length + (v.index ? v.index.length + 2 : 0);
(async () => {
  console.log('\n【d2705】工具说明按需展开' + (MUT ? '（撤修：' + MUT + '）' : ''));
  // ① 常驻与目录
  for (const r of ROLES) {
    const o = make(r, '你好');
    const idxNames = o.idx.split('\n').slice(1).map(l => l.split('：')[0]);
    ok(JSON.stringify(o.names.slice().sort()) === JSON.stringify(RES[r].filter(n => o.tl.some(t => t.name === n)).sort()), 'a1 ' + r + '：「你好」只带常驻 ' + RES[r].join('、') + '（实际 ' + o.names.join('、') + '）');
    ok(idxNames.length === o.tl.length - o.names.length && o.tl.every(t => o.names.indexOf(t.name) >= 0 || idxNames.indexOf(t.name) >= 0) && idxNames.every(n => o.names.indexOf(n) < 0), 'a2 ' + r + '：其余 ' + idxNames.length + ' 个工具各占目录一行，已展开的不再进目录');
  }
  const g = make('guest', '你好');
  ok(g.names.length === g.tl.length && !g.idx, 'a3 guest 工具少，全给、无目录');
  // 开关
  ok(asst.FLAGS.queryMetric === false && ROLES.every(r => make(r, '各规格库存').names.indexOf('queryMetric') < 0 && make(r, '各规格库存').idx.indexOf('queryMetric') < 0), 'a4 开关默认关：各岗位说明和目录里都没有 queryMetric');
  asst.FLAGS.queryMetric = true;
  const on = make('boss', '你好');
  ok(on.names.indexOf('queryMetric') >= 0 && on.idx.indexOf('queryMetric') < 0, 'a5 开关打开：boss 常驻带上 queryMetric（说明在、目录里不重复）');
  asst.FLAGS.queryMetric = false;
  // ② 分类展开
  const CASES = [
    ['boss', '这月毛利多少', ['getMargin'], ['getHolding', 'getPriceHistory']],
    ['boss', '哪些货库龄压得久', ['getHolding'], ['getMargin']],
    ['boss', '最近几天价格涨跌', ['getPriceHistory'], ['getMargin', 'getReceivables']],
    ['boss', '咱们这个客户欠款多少', ['getReceivables', 'getCustomer'], ['getMargin', 'getHolding']],
    ['boss', '运到太原的运费怎么算', ['getQuoteRoom'], ['getReceivables', 'getHolding']],
    ['admin', '这月毛利多少', ['getMargin'], ['getHolding']],
    ['sales', '我的计划到哪一步了', ['getMyPlans', 'getPlanProgress'], ['getMargin', 'draftPlan']],   // 问1000-1：只读问句必须展开只读查询工具、不得展开写工具 draftPlan
    ['sales', '帮我提个计划', ['draftPlan'], ['getMargin']],   // 反例：明确要提计划，仍须展开 draftPlan
    ['sales', '帮我拟个提货计划', ['draftPlan'], ['getMargin']],
    ['purchase', '采购价多少', ['getPurchasePrice'], ['getHolding']],
    ['keeper', '哪些货库龄压得久', ['getHolding'], ['getMargin', 'getPriceHistory']]
  ];
  for (const [r, q, must, not] of CASES) {
    const o = make(r, q);
    const miss = must.filter(n => o.tl.some(t => t.name === n) && o.names.indexOf(n) < 0), extra = not.filter(n => o.names.indexOf(n) >= 0);
    ok(!miss.length && !extra.length, 'b1 ' + r + '「' + q + '」展开 ' + must.join('、') + '，没连带 ' + not.join('、') + (miss.length || extra.length ? '（缺 ' + miss + ' 多 ' + extra + '）' : ''));
  }
  const chat = make('boss', '你好');
  ok(chat.names.length === 3 && chat.s.plan.mode === 'catalog', 'b2 闲聊：只常驻，没有别的展开');
  for (const q of ['今天天气', '随便问点什么']) {
    const o = make('boss', q);
    ok(o.s.plan.mode === 'catalog' && o.names.length === 3 && o.idx.length > 0, 'b3 分不出类「' + q + '」：只给常驻＋目录');
  }
  // 上一句的类别也算（接着问）
  const h = make('boss', '那它呢', [{ role: 'user', content: '这月毛利多少' }, { role: 'assistant', content: '见上' }]);
  ok(h.names.indexOf('getMargin') >= 0, 'b4 接着上一句问：上一句的类别也展开');
  // ③ 字数
  const base = require('./d2702_baseline.json'), qs = Object.keys(base.data);
  const worst = {};
  for (const r of ROLES.concat(['guest'])) {
    const tl = asst.toolsFor(r); worst[r] = 0;
    for (const q of qs) { const v = SELM.create(r, tl, q, []).view(); worst[r] = Math.max(worst[r], payload(v)); }
  }
  console.log('  各岗位 ' + qs.length + ' 句里送模型的工具说明＋目录最大字数：' + JSON.stringify(worst));
  ok(ROLES.every(r => worst[r] <= 3000), 'c1 领导、运维、业务、物采、库管：每轮工具说明＋目录 ≤ 3000（' + ROLES.map(r => r + ' ' + worst[r]).join('，') + '）');
  ok(worst.guest <= 2000, 'c2 guest ≤ 2000（' + worst.guest + '）');
  const full = r => JSON.stringify(wrap(asst.toolsFor(r))).length;
  ok(full('boss') > 10000 && full('admin') > 10000, 'c3 改前整套 boss ' + full('boss') + '、admin ' + full('admin') + ' 字（都在一万以上），现在最坏 ' + worst.boss + '、' + worst.admin);
  ok(ROLES.every(r => SELM.create(r, asst.toolsFor(r), '随便问点什么', []).view().length <= 5), 'c4 常驻不超过 5 个');
  // ④ 闸（走 assistant 全流程，桩掉模型）
  seed();
  const rec = {}; const toolsAt = [];
  const snap = p => { toolsAt.push((p.tools || []).map(t => (t.function || t).name)); };
  fake([{ fn: p => { snap(p); return { call: 'getMargin', args: {} }; } }, { fn: p => { snap(p); return { call: 'getMargin', args: {} }; } }, { fn: p => { snap(p); return { say: '好的。' }; } }], rec);
  as('o-bT');
  const r1 = await ai.main({ action: 'assistant', question: '这几天情况怎么样', history: [] });
  ok(toolsAt[0] && toolsAt[0].indexOf('getMargin') < 0, 'd1 第一步 tools 里没有 getMargin（本轮没展开）');
  const s0 = (rec.seen[0] || '').split('\n【篇幅】')[0];   // 只看工具回包本身；其后程序追加的篇幅／口径库两行不属工具回包
  ok(/本轮还没展开/.test(s0) && /请重新调用 getMargin/.test(s0) && !/毛利/.test(s0.replace(/getMargin|本轮还没展开这个工具的说明/g, '')), 'd2 模型调了没展开的 getMargin：不执行，回「请重新调用」，不带数据（' + s0.slice(0, 80) + '）');
  ok(toolsAt[1] && toolsAt[1].indexOf('getMargin') >= 0, 'd3 补说明：下一步 tools 里有 getMargin 的完整说明');
  const s1 = rec.seen[2] || '';   // seen 逐步累计：[第 1 步的工具回, 第 2 步看到的第 1 个回, 第 2 个回]
  ok(s1 && !/本轮还没展开/.test(s1), 'd4 再调一次才真正执行（第二次回的不是「没展开」：' + s1.slice(0, 60) + '）');
  const stp = ((r1.data && r1.data.steps) || []).filter(e => e.tool === 'getMargin');
  ok(stp.length === 1 && !(stp[0].result && stp[0].result.retry), 'd5 getMargin 进调用记录 steps 一次且是真结果（' + stp.length + ' 次）');
  // 目录位置：问句后、身份日期段前
  const lus = ((rec.last && rec.last.messages) || []).filter(m => m.role === 'user'), lu = lus.length ? String(lus[lus.length - 1].content || '') : '';
  const ip = lu.indexOf('本轮没展开说明的工具'), cp0 = lu.lastIndexOf('（系统给出的当前用户信息');
  ok(ip > 0 && cp0 > ip && lu.trimEnd().endsWith('）'), 'd6 目录在问句之后、身份日期段之前，身份段仍是最末');
  // 本岗位没有的工具：照旧没有权限
  fake([{ call: 'getMargin', args: {} }, { say: '这一项库管看不了。' }], rec);
  as('o-k');
  await ai.main({ action: 'assistant', question: '这个月整体情况怎么样', history: [] });   // 问276-2：「毛利多少」库管现在在进模型前就被程序拦下，这里要测的是工具层的闸，换个不触发前置拦截的问法
  const sd = rec.seen[0] || '';
  ok(/没有权限/.test(sd) && !/本轮还没展开/.test(sd), 'e1 库管调自己没有的 getMargin：仍是「没有权限」，不被当成「没展开」补上（' + sd.slice(0, 40) + '）');
  // 程序自己查（快路径）不受闸限制：把展开名单清空，「全部库存」仍由程序直查作答
  const real = SELM.create;
  SELM.create = (...a) => { const s = real(...a); s.vis.clear(); const v0 = s.view; s.view = () => { const v = v0(); return v; }; return s; };
  seed(); as('o-bT');
  const rec2 = {}; fake([{ say: '（模型）' }], rec2);
  const fr = await ai.main({ action: 'assistant', question: '全部库存', history: [] });
  SELM.create = real;
  ok(rec2.n === 0 && fr.ok && /吨/.test(String((fr.data || {}).text)), 'e2 展开名单为空时，快路径照常直查作答（程序自己调用不受闸，模型 ' + rec2.n + ' 次）');
  // 反证
  if (!MUT) {
    const reds = Object.keys(MUTS).map(k => {
      const o = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2705_MUT: k }), encoding: 'utf8', timeout: 120000 });
      const red = o.status !== 0 && /❌/.test(o.stdout) && !/撤修锚点没找到/.test(o.stdout);
      console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后' + (red ? '变红' : '没变红'));
      if (!red) bad++;
      return red;
    });
    console.log(bad ? '\n❌ d2705 有 ' + bad + ' 处不过' : '\n✅ d2705 正例全过，反证 ' + reds.filter(Boolean).length + '/' + reds.length + ' 全红');
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
