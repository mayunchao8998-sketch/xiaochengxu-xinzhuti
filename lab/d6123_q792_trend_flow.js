// -*- coding: utf-8 -*-
// d6123 · 问792／问798：规格已点明的价格走势——不反问、固定流程取 getPriceHistory、模型只成文一轮，并留痕每轮耗时。
//   1 「盘螺 Φ6 的价格走势怎么看」：不反问；预取 getPriceHistory（规格盘螺Φ6），模型 1 次且不带工具；留痕 calls[].segs 有「模型」段
//   2 askfirst 认规格写法：盘螺 Φ6／盘螺φ6／盘螺6／盘螺8mm／高线 Φ8 都不反问；只说「盘螺」或表里没有的 Φ7 照旧反问
//   3 preroute：带对比、预测、并且的走势问法不走固定流程；选完规格重发的整句（…（盘螺Φ6））走固定流程
// 反证 D6123_MUT=notrend（撤走势固定流程）→ 1、3 红；D6123_MUT=nospec（撤规格写法归一）→ 2 红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
function hook(MUT, table) {
  if (!MUT) return;
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r); const m = table[MUT];
    if (!m) { console.log('未知撤修 ' + MUT); process.exit(3); }
    if (String(f) !== path.join(AI, m[0]) || typeof t !== 'string') return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return t.replace(m[1], m[2]);
  };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 ' + table[MUT][0]); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const fin = () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0); };
const tc = (id, name, a) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(a || {}) } });
const say = (msgs, t) => ({ text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } });
const call = (msgs, list, tag) => ({ text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: list.map((a, i) => tc(tag + i, a[0], a[1])) }]), usage: { total_tokens: 1 } });
const strip = lt => lt.replace(/【[^】]*】[^\n]*\n?/g, '').slice(0, 200) || '好的。';
hook(process.env.D6123_MUT || '', {
  notrend: ['preroute.js', "if (tf && Array.isArray(o.allowed)", "if (false && tf && Array.isArray(o.allowed)"],
  nospec: ['askfirst.js', '!specNamed(q) && !ALIAS_ALL', '!SPECS.some(s => q.indexOf(s.name) >= 0) && !ALIAS_ALL'] });
const H = require('./aieval/harness.js');
const A = require(path.join(AI, 'assistant.js'));
const PR = require(path.join(AI, 'preroute.js'));
const AF = require(path.join(AI, 'askfirst.js'));
let ML = [];
const model = async p => { const msgs = p.messages, last = msgs[msgs.length - 1], lt = last && last.role === 'tool' ? String(last.content || '') : '';
  ML.push((p.tools || []).length); return say(msgs, last && last.role === 'tool' ? strip(lt) : '好的。'); };
const run = async (id, who, q) => { ML = []; H.S.ailogs = []; const r = await H.runOnce({ id, who, q, history: [], seed: [] }, model); const lg = [].concat(H.S.ailogs || []).filter(x => x && x.action === 'assistant').pop(); return { ml: ML.slice(), calls: (lg && lg.calls) || [], r }; };
(async () => {
  const a = await run('d6123a', 'o-bT', '盘螺 Φ6 的价格走势怎么看');
  const pf = a.calls.filter(c => c.source === 'prefetch');
  const asked = JSON.stringify(a.r || '').indexOf('查哪个规格') >= 0;
  ok(!asked && pf.length === 1 && pf[0].tool === 'getPriceHistory' && a.ml.length === 1 && a.ml[0] === 0, '1a 不反问；预取 getPriceHistory，模型 1 次且不带工具（预取 ' + pf.map(c => c.tool).join('+') + '，模型 ' + a.ml.join(',') + '，反问 ' + asked + '）');
  const mc = a.calls.filter(c => c.model);
  ok(mc.length === 1 && Array.isArray(mc[0].segs) && mc[0].segs.some(x => x.k === '模型' && typeof x.ms === 'number'), '1b 留痕 calls[].segs 带每轮模型耗时');
  const ctx = { allowed: ['getPriceHistory', 'getInboundBatches'], today: '2026-11-08', history: [] }, ask = q => { const r = AF.detect(q, { role: 'admin' }, ctx); return !!(r && r.pick && /查哪个规格/.test(r.pick.lead)); };
  ok(['盘螺 Φ6 的价格走势怎么看', '盘螺φ6价格走势', '盘螺6的走势', '盘螺8mm走势', '高线 Φ8 走势', '盘螺 Φ6 的批次明细'].every(q => !ask(q)), '2a 盘螺 Φ6／盘螺φ6／盘螺6／盘螺8mm／高线 Φ8 不反问');
  ok(ask('盘螺的价格走势怎么看') && ask('盘螺Φ7走势') && ask('螺纹钢走势'), '2b 只说品类、规格表里没有的仍反问');
  const o = { role: 'admin', allowed: ['getPriceHistory'], today: '2026-11-08', asst: A, staff: [] };
  ok(!PR.pick('盘螺Φ6走势和Φ8对比', o) && !PR.pick('盘螺Φ6走势会涨吗预测', o) && !PR.pick('盘螺Φ6走势并且库存', o) && !PR.pick('盘螺的走势', o), '3a 对比、预测、并且、没点规格的走势不走固定流程');
  const t = PR.pick('盘螺 Φ6 的价格走势怎么看（盘螺Φ6）', o);
  ok(t && t.id === 'trendFlow' && t.calls[0].args.spec === '盘螺Φ6', '3b 选完规格重发的整句走固定流程');
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
