// -*- coding: utf-8 -*-
// d6065 · 问666 程序层四项（来自 gap-da80ca7d3.json）
//   ① G08 校对没过但工具成品句＋数据行在手 → 出骨架答，不出「没有通过校对，我先不报」；policy/pnl 硬失败不放宽
//   ② G02/G17 归因闸不误伤「没取到数，原因是查询步数到限／系统未配置」；真猜原因仍换成「原因没法确定」
//   ③ 另见 d6066
//   ④ G24 没有行情工具成功返回时，「这是我的了解…偏强运行」这类不带数的行情判断也算编数，硬拦（并入问607-硬拦）
// 反证：D6065_MUT=noskel / noattr / nomj 各撤一处必红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const MUTS = {
  noskel2: ['index.js', "text = lastT ? (skAll.n >= 2 ? skAll.text : FG.skeleton(lastT.result.text, kept, viewTable(lastT))) : kept;", "text = kept;"],   // 问1081-38：现行 ① 走「两次核数对不上只用程序骨架」这条路；原 noskel 锚点（校对没过的骨架）在现行代码下这条用例不经过，补这一条撤修
  noskel: ['index.js', "const skelOut = rv.some(x => x.kind === 'policy' || x.kind === 'pnl') ? null :", "const skelOut = true ? null :"],
  noattr: ['attrib.js', "if (GAPSAY.test(", "if (false && GAPSAY.test("],
    nomj: ['nocall.js', "const noMktSrc = !(", "const noMktSrc = false && !("],
  nok: ['nocall.js', " && okOut(o) && o.result.ok !== false);", " && okOut(o));"]
};
const MUT = process.env.D6065_MUT || '';
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('未知撤修 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r); if (path.resolve(String(f)) !== path.resolve(AI, m[0]) || typeof t !== 'string') return t; if (t.indexOf(m[1]) < 0) return t; hit = true; global.__hit6065 = true; return t.replace(m[1], m[2]); };
  process.on('exit', () => { if (!hit) { console.log('撤修没生效：没读到 ' + m[1]); process.exitCode = 3; } });
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S } = require('./load');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const core = require(path.join(AI, 'core.js'));
const AT = require(path.join(AI, 'attrib.js'));
const NC = require(path.join(AI, 'nocall.js'));
const HOL = require('../miniprogram/utils/holiday.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const wd = n => { let x = today(), k = 0; while (HOL.isWorkday(x) === false) x = core.ymdAdd(x, -1); while (k < n) { x = core.ymdAdd(x, -1); if (HOL.isWorkday(x) !== false) k++; } return x; };
let AGENT = [];
llm._setModel(async p => {
  if (/当前用户岗位/.test(String(p.messages[0].content))) {
    const step = AGENT.shift() || { say: '（没脚本）' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] } : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } };
  }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});
(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'ub', _openid: 'o-b', name: '人b', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
  const P = (n, v) => ({ _id: 'p' + n, date: wd(n), spread: 100, items: [{ diameter: 25, category: '螺纹钢', mill: v }] });
  S.prices = [P(29, 3500), P(14, 3550), P(7, 3580), P(2, 3560)]; S.orders = []; S.plans = [];
  const { as } = require('./load'); as('o-b');
  const hist = AGENT;
  // ① 工具成品句＋数据行在手，模型三次都编数 → 骨架答
  const price = { call: 'getPriceHistory', args: { spec: '25×9', from: wd(29), to: wd(2) } }, bad = { say: '差价 7120 元，涨了 60。' };
  AGENT = [price, bad, price, bad, bad];
  let a = await ai.main({ action: 'assistant', question: '25×9 最近涨了多少' });
  ok(a.ok && !/没有通过校对，我先不报/.test(a.data.text) && /3,560\.00/.test(a.data.text) && !/7120/.test(a.data.text) && a.data.verified === false, '① 校对没过、工具表行在手：出骨架答（含 3,560.00），不出失败一行，编的 7120 不进正文，仍标未核');
  // ② 归因闸
  const outs = [{ tool: 'getDaily', args: {}, result: { text: '昨日销售 102 吨。' } }];
  const honest = '行情没取到，原因是查询步数到限，没法确认。', guess = '销量降了，因为客户不付款。';
  ok(AT.fix(honest, outs).n === 0, '② 说明「没取到数，原因是查询步数到限」：不被换成固定句');
  ok(AT.fix('外部行情没取到，原因是系统未配置行情接口。', outs).n === 0, '② 「原因是系统未配置」同样放过');
  // 问953 起归因固定句只在用户问了原因时才留（attrib.js ASKWHY）：问了原因才出 NOTE；没问原因，猜测句整句删、不留 NOTE
  ok(AT.fix(guess, outs, '销量为什么降了').text.indexOf(AT.NOTE) >= 0, '② 问了原因（销量为什么降了）：真猜业务原因（客户不付款）仍换成「原因没法确定，不乱猜。」');
  { const r0 = AT.fix(guess, outs); ok(r0.text.indexOf(AT.NOTE) < 0 && r0.text.indexOf('客户不付款') < 0, '② 没问原因：猜测句被整句删掉，不留 NOTE，客户不付款也不进正文'); }
  // ④ 无行情来源的行情判断
  const cx = { asst: {}, market: /行情区间/, oursPart: () => '', today: today(), srcText: '' };
  const MJ = '这是我的了解，不是实时数据：近期山西、华北螺纹热卷偏强运行。';
  const k0 = NC.fab(MJ, '螺纹最近行情怎么样', [], cx).map(x => x.kind);
  ok(k0.indexOf('marketjudge') >= 0, '④ 没取任何行情工具：不带数的行情判断被拦（拦 ' + k0.join('+') + '）');
  const k1 = NC.fab(MJ, '螺纹最近行情怎么样', [{ tool: 'getPrices', result: { text: '建龙挂牌价…', table: [1] } }], cx).map(x => x.kind);
  ok(k1.indexOf('marketjudge') < 0, '④ 行情工具成功返回过：放行（拦 ' + (k1.join('+') || '无') + '）');
  const k1f = NC.fab(MJ, '螺纹最近行情怎么样', [{ tool: 'getPrices', result: { ok: false, msg: '今天还没导入指导价' } }], cx).map(x => x.kind);
  ok(k1f.indexOf('marketjudge') >= 0, '④ 问698-6：行情工具返回 ok:false（没取到）不算有来源，行情判断照拦（拦 ' + (k1f.join('+') || '无') + '）');
  const k1t = NC.fab(MJ, '螺纹最近行情怎么样', [{ tool: 'getPrices', result: { ok: true, text: '建龙挂牌价…' } }], cx).map(x => x.kind);
  ok(k1t.indexOf('marketjudge') < 0, '④ 问698-6：行情工具 ok:true 放行');
  const k2 = NC.fab('今天库存在库 218 吨。', '库存多少', [], cx).map(x => x.kind);
  ok(k2.indexOf('marketjudge') < 0, '④ 无关句不误伤');
  AGENT = [{ say: MJ }, { say: MJ }, { say: MJ }];
  // 整轮：问句带「库存」→ marketRef 补调兜底（问197 71141ed8d）按 skip 不触发，本轮没有任何行情工具来源，模型编的行情判断必须被拦
  a = await ai.main({ action: 'assistant', question: '螺纹钢库存和最近行情怎么样' });
  ok(a.ok && !/偏强运行/.test(a.data.text), '④ 整轮（补调不触发的问法）：模型两次都编行情判断，最终回答不含「偏强运行」（实得 ' + String(a.data.text).slice(0, 60) + '）');
  // 有 getMarketRef 成功返回时，同一句行情判断放行（补调兜底带来的来源算数）
  const k1m = NC.fab(MJ, '螺纹最近行情怎么样', [{ tool: 'getMarketRef', result: { ok: true, text: '外网参考价…' } }], cx).map(x => x.kind);
  ok(k1m.indexOf('marketjudge') < 0, '④ getMarketRef 成功返回：同句行情判断放行（拦 ' + (k1m.join('+') || '无') + '）');
  const k1mf = NC.fab(MJ, '螺纹最近行情怎么样', [{ tool: 'getMarketRef', result: { ok: false, msg: '没取到' } }], cx).map(x => x.kind);
  ok(k1mf.indexOf('marketjudge') >= 0, '④ getMarketRef 返回 ok:false：不算来源，同句照拦');
  // 原问法整轮：补调兜底自动取 getMarketRef，有来源了，模型原话按口径放行
  AGENT = [{ say: MJ }, { say: MJ }, { say: MJ }];
  a = await ai.main({ action: 'assistant', question: '螺纹钢最近行情怎么样' });
  ok(a.ok && (a.data.steps || []).some(x => x.tool === 'getMarketRef') && /偏强运行/.test(a.data.text), '④ 原问法整轮：补调后有来源，不被当无来源判断拦（实得 ' + String(a.data.text).slice(0, 60) + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : (MUT && !global.__hit6065 ? 3 : 0));
})().catch(e => { console.log('异常', e && e.stack); process.exit(2); });
