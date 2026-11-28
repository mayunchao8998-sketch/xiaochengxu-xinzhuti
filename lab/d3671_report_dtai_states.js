// -*- coding: utf-8 -*-
// 问094-8-06：「为什么」头三态——ok（混元句＋问 AI）／fail（程序句＋重试）／quota（额度用尽三格，问 AI 灰掉）；问 AI 带上下文
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } else console.log('  ✅ ' + name); };
const js = rd('miniprogram/pages/report/index.js'), wxml = rd('miniprogram/pages/report/index.wxml'), wxss = rd('miniprogram/pages/report/index.wxss');
function load(askFull, mut) {
  let pg = null; const calls = { nav: [], ask: 0 };
  const src = mut ? mut(js) : js;
  const req = p => {
    if (p === '../../utils/ai.js') return { askFull: (a, d) => { calls.ask++; return askFull(a, d); }, ask: async () => null, onCached() {} };
    if (p === '../../utils/go.js') return { go: (...a) => calls.nav.push(a), goTab() {} };
    if (p === '../../utils/route.js') return { open() {}, saveCtx() {} };
    if (p === '../../utils/api.js') return { call: async () => ({}), modal() {} };
    try { return require(path.join(root, 'miniprogram/pages/report', p)); } catch (e) { return {}; }
  };
  new Function('Page', 'wx', 'require', 'getApp', src)(o => { pg = o; }, { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, cloud: {}, getSystemInfoSync: () => ({}) }, req, () => ({ globalData: {} }));
  pg.data = Object.assign({}, pg.data, { full: true, kind: 'week' });
  pg.setData = o => Object.assign(pg.data, o);
  pg.periodArg = () => ({ kind: 'week' });
  pg._seq = 1;
  return { pg, calls };
}
const tick = () => new Promise(r => setTimeout(r, 10));
(async () => {
  const A = load(async () => ({ ok: true, data: { ready: true, source: 'ai', ai: '价格是主因。' } }));
  A.pg.dtAiLoad(1); await tick();
  ok('ok：state=ok 且带混元句', A.pg.data.dtAi && A.pg.data.dtAi.state === 'ok' && A.pg.data.dtAi.ai === '价格是主因。');
  const B = load(async () => ({ ok: true, data: { ready: true, source: 'program' } }));
  B.pg.dtAiLoad(1); await tick();
  ok('混元没出句（source=program）＝fail 态，不假装 AI', B.pg.data.dtAi.state === 'fail' && !B.pg.data.dtAi.ai);
  const C = load(async () => ({ ok: false, fallback: true }));
  C.pg.dtAiLoad(1); await tick();
  ok('调用失败＝fail 态', C.pg.data.dtAi.state === 'fail');
  const D = load(async () => ({ ok: false, limit: true, msg: '用完', quota: { used: 20, cap: 20, resetText: '明天 0:00' } }));
  D.pg.dtAiLoad(1); await tick();
  const q = D.pg.data.dtAi;
  ok('quota：三格 今日已用（次）20｜今日上限（次）20｜恢复时刻', q.state === 'quota' && q.cells.map(c => c.k + c.v).join('|') === '今日已用（次）20|今日上限（次）20|恢复时刻明天 0:00');
  const E2 = load(async () => ({ ok: false, limit: true }));
  E2.pg.dtAiLoad(1); await tick();
  ok('quota 缺数时三格不丢（—）', E2.pg.data.dtAi.cells.length === 3 && E2.pg.data.dtAi.cells[0].v === '—');
  // 重试：fail 后再取一次
  let k = 0;
  const F = load(async () => (k++ === 0 ? { ok: false } : { ok: true, data: { ready: true, source: 'ai', ai: '好了。' } }));
  F.pg.data.dt = { title: '毛利', why: { main: '售价拉低', mainId: 'price' } };
  F.pg.dtAiLoad(1); await tick();
  F.pg.dtRetry(); await tick();
  ok('重试：第二次成功转 ok，共调用 2 次', F.pg.data.dtAi.state === 'ok' && F.calls.ask === 2);
  // 过期序号不落
  const G = load(async () => ({ ok: true, data: { ready: true, source: 'ai', ai: 'x' } }));
  G.pg._seq = 2; G.pg.dtAiLoad(1); await tick();
  ok('半屏已换（序号过期）结果不落', G.pg.data.dtAi === null || G.pg.data.dtAi === undefined);
  // 问 AI 带上下文
  const H = load(async () => ({}));
  H.pg.data.dt = { title: '毛利', why: { main: '售价拉低了毛利' } };
  H.pg.dtAsk();
  const u = H.calls.nav[0] && H.calls.nav[0][1];
  ok('问 AI 带期间＋半屏标题＋程序主因，skill=weekly', /^\/pages\/aiask\/index\?q=/.test(u) && decodeURIComponent(u).indexOf('本周「毛利」：售价拉低了毛利') >= 0 && /skill=weekly&byButton=1/.test(u));
  // 模板与样式
  ok('wxml 三态头：AI 角标＋问 AI｜暂不可用＋重试｜额度用尽＋问 AI 灰', /dtAi\.state === 'ok'[\s\S]*bindtap="dtAsk"/.test(wxml) && /AI 暂不可用，下为程序句[\s\S]*bindtap="dtRetry"/.test(wxml) && /今日额度用尽，下为程序句[\s\S]*dtq dis/.test(wxml));
  ok('额度用尽的问 AI 不绑点击', !/dtq dis"[^>]*bindtap/.test(wxml));
  ok('wxml 额度用尽三格用数格（cells／cl／cv）', /wx:if="\{\{dtAi\.state === 'quota'\}\}"><view class="cell" wx:for="\{\{dtAi\.cells\}\}"/.test(wxml));
  ok('问 AI 热区 ≥ 88rpx', /\.dtq\{[^}]*min-height:88rpx/.test(wxss));
  // 反证
  const m1 = load(async () => ({ ok: false, limit: true, quota: { used: 1, cap: 1 } }), s => s.replace("if (x && x.limit) {", "if (false) {"));
  m1.pg.dtAiLoad(1); await tick();
  ok('反证：撤掉 quota 分支 → quota 用例变红', m1.pg.data.dtAi.state !== 'quota');
  const m2 = load(async () => ({ ok: true, data: { ready: true, source: 'program' } }), s => s.replace("x.data.ready && x.data.source === 'ai' && x.data.ai ? x.data : null", "x.data.ready ? x.data : null"));
  m2.pg.dtAiLoad(1); await tick();
  ok('反证：放宽 source 判定 → fail 用例变红', m2.pg.data.dtAi.state !== 'fail');
  // 08-03：规格半屏带本规格量价成本三因素
  const S = load(async () => ({}));
  S.pg._r = { ready: true, period: { kind: 'week' }, summary: {}, specs: [{ specKey: 'A规格', quantityMilli: 1000, saleFen: 100000, cogsFen: 90000, grossFen: 10000, details: [] }],
    factors: { rows: [{ specKey: 'A规格', displayYuan: { volume: 10, price: -5, cost: 3 } }, { specKey: 'B', displayYuan: { volume: 1, price: 1, cost: 1 } }] } };
  const fx = S.pg.dtSpec(0);
  ok('规格半屏：销量＋10.00｜售价−5.00｜成本＋3.00（元）', fx.note && fx.note.map(c => c.k + c.v).join('|') === '销量因素（元）+10.00|售价因素（元）−5.00|成本因素（元）+3.00');
  S.pg._r.factors = null;
  ok('没有因素拆分（比较期缺）就不出', S.pg.dtSpec(0).note === null);
  const SS = load(async () => ({}));
  SS.pg._r = { ready: true, period: { kind: 'week' }, summary: {}, specs: [{ specKey: 'A规格', quantityMilli: 1000, saleFen: 1, cogsFen: 1, grossFen: 0, details: [] }], factors: { rows: [{ specKey: 'A规格', displayYuan: { volume: 1, price: 1 } }] } };
  ok('反证：因素缺一格不凑数', SS.pg.dtSpec(0).note === null);
  console.log(bad ? 'd3671 失败 ' + bad : 'd3671 为什么头三态：通过 ' + n);
  process.exit(bad ? 1 : 0);
})();

// 问094-8-02：原先点不开的几处现在都进统一半屏
(function () {
  const fs = require('fs'), path = require('path'), assert = require('assert');
  const wx = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/index.wxml'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/index.js'), 'utf8');
  assert(/v\.chg\.cells[^>]*data-k="\{\{item\.dk\}\}"[^>]*bindtap="dtOpen"/.test(wx), '02a 这周变了什么三格可点');
  assert(/dk: 'gross'[\s\S]*dk: 'tons'[\s\S]*dk: 'val'/.test(js), '02b 三格各有去处');
  assert(/class="tr tot"[^>]*data-k="gross" bindtap="dtOpen"/.test(wx), '02c 合计可点');
  assert(/name: '其他', tap: true/.test(js) && /Number\(d\.i\) === -1/.test(js), '02d 其他行可点');
  assert(/v\.trend\.cells[^>]*data-k="gross" bindtap="dtOpen"/.test(wx) && !/noMoney/.test(wx), '02e 走势数格可点（带钱形态，wxml 不含 noMoney）');
  assert(/wx:for="\{\{who\}\}"[^>]*data-k="who" data-key="\{\{item\.name\}\}" bindtap="dtOpen"/.test(wx) && !/wx:for="\{\{who\}\}"[^>]*data-k="pend"/.test(wx), '02f 卡在谁手里可点，进按人半屏（问159：不许再借待核吨）');
  console.log('d3671 08-02 通过');
})();

(function () {
  const fs = require('fs'), path = require('path'), assert = require('assert');
  const wx = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/index.wxml'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/index.js'), 'utf8');
  assert(/class="alert"[^>]*data-k="rt" bindtap="\{\{v\.alertEx\[index\] \? 'dtOpen' : ''\}\}"/.test(wx), '08a 实时提醒仅在拆得出原因（问842 explain）时可点');
  assert(/kind === 'rt'\) dt = this\.dtAlerts\(\)/.test(js) && /kind: 'rt', title: '实时提醒'/.test(js), '08b 实时提醒半屏');
  assert(!/dtAlerts[\s\S]{0,400}不点开/.test(js.replace(/\/\/[^\n]*/g, '')), '08c 注释不进断言');
  console.log('d3671 08-08 实时提醒通过');
})();
