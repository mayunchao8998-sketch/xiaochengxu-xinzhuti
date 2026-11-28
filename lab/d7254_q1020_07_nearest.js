// -*- coding: utf-8 -*-
// d7254 · 问1020-07：取数工具统一补 nearest（最近有数时段）。整条 ai.main，假模型按脚本调工具，不调真混元。
//  A 有数不带 nearest；B 无数带对（起止日＋那段的首句成品，模型看到的工具结果里有）；C 附近都没数不带、不编；
//  D 按人、按账隔离：集采、本部、自营各问各的，nearest 里不出别家账；E 被拒的不带 nearest。
// 反证：D7254_MUT=<k> 撤修必须有断言变红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path'), fs = require('fs');
const MUT = process.env.D7254_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const MUTS = {
  has_data: [path.join(AI, 'nearest.js'), 'if (bad(r) || !isEmpty(r) || !ymd(today)) return null;', 'if (bad(r) || !ymd(today)) return null;'],
  no_steps: [path.join(AI, 'nearest.js'), 'const STEPS = 12,', 'const STEPS = 0,'],
  future_ok: [path.join(AI, 'nearest.js'), 'if (!s || s.to > today) continue;', 'if (!s) continue;'],
  bad_gate: [path.join(AI, 'nearest.js'), 'const bad = r => !r || r.error || r.refused || r.ask || r.notFound || r.nameAsk || r.draft;', 'const bad = r => !r;'],
  probe_admin: [path.join(AI, 'index.js'), 'await require(\'./nearest.js\').find(x => asst.answer(me, def.intent,', 'await require(\'./nearest.js\').find(x => asst.answer(Object.assign({}, me, { role: \'admin\', orgUnit: \'贸易分公司\', ledgerUnit: undefined }), def.intent,'],
  not_returned: [path.join(AI, 'index.js'), "scope: r.scope, nearest: r.nearest || undefined, exported: r.file ? true : undefined, needSpec:", "scope: r.scope, exported: r.file ? true : undefined, needSpec:"]
};
if (MUT && !MUTS[MUT]) { console.log('没有这个反证 ' + MUT); process.exit(3); }
if (MUT) {
  const [f, a, b] = MUTS[MUT], rfs = fs.readFileSync;
  fs.readFileSync = function (p, enc) { const r = rfs.apply(this, arguments); if (typeof p === 'string' && p === f && typeof r === 'string') { if (r.indexOf(a) < 0) { console.log('反证锚点不在源码里'); process.exit(3); } return r.replace(a, b); } return r; };
  const Module = require('module'), old = Module._extensions['.js'];
  Module._extensions['.js'] = function (m, fn) { if (fn === f) { const src = rfs.call(fs, fn, 'utf8'); if (src.indexOf(a) < 0) { console.log('反证锚点不在源码里'); process.exit(3); } return m._compile(src.replace(a, b), fn); } return old(m, fn); };
}
const C = require('./d7150_q1004_common.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const d = C.dayStr;
// 观察口（问1081-38-5）：空表由程序直出后，模型不再被调用，final 回包看不出工具侧有没有把 nearest 交回模型层、探针按谁的身份探。
// 另开一口：包住 llm.chatTools，截取 index.js 交给模型层的每条工具结果（toolView 入参，即 runTool 的返回值），按其 nearest 判。
let TOOLRES = [];
{ const llm0 = C.llm, ct = llm0.chatTools; llm0.chatTools = function (p) { if (p && typeof p.toolView === 'function') { const tv = p.toolView; p = Object.assign({}, p, { toolView: function (r) { try { TOOLRES.push(r); } catch (e) {} return tv.apply(this, arguments); } }); } return ct.call(this, p); }; }
const seenNearest = () => { const h = TOOLRES.filter(r => r && r.nearest); return h.length ? h[h.length - 1].nearest : null; };
// 空表由程序直出、模型没再看到工具结果：nearest 读最终回包 data.text 的「最近有数的时段是 起 至 止」
const nearestOf = x => { const t = String((x.r && x.r.data && x.r.data.text) || ''); const m = t.match(/最近有数的时段是\s*(\d{4}-\d{2}-\d{2})\s*至\s*(\d{4}-\d{2}-\d{2})/); return m ? { from: m[1], to: m[2], text: t } : null; };
const replyOf = x => String((x.r && x.r.data && x.r.data.text) || '') + JSON.stringify((x.r && x.r.data && x.r.data.table) || []);
(async () => {
  C.reset(function (S) { const b = S.orders.find(o => o._id === 'o1ZZS'); S.orders.push(Object.assign({}, b, { _id: 'o9ZZS', code: 'SJTH-ZZS9', date: d(34) })); });   // 自营更早一笔出库：有数时若误探，会探到它
  const E = (t) => C.askTool('o-' + t.id, '查出库', 'getOutbound', { from: d(t.a), to: d(t.b) });
  // A 有数
  const a = await E({ id: 'bb', a: 4, b: 0 });
  ok(!nearestOf(a) && !/最近有数的时段/.test(replyOf(a)), 'A1 查询时段内有出库（更早还有一笔，误探会探到）：不带 nearest');
  // B 无数
  const b = await E({ id: 'bb', a: 15, b: 12 });
  const nb = nearestOf(b);
  ok(!!nb && nb.from === d(3) && nb.to === d(0), 'B1 时段内没数：带最近有数的一段（' + (nb && nb.from) + ' 至 ' + (nb && nb.to) + '，应为 ' + d(3) + ' 至 ' + d(0) + '）');
  ok(!!nb && /没查到符合条件的数据/.test(nb.text || '') && /最近有数的时段是 \d{4}-\d{2}-\d{2} 至 \d{4}-\d{2}-\d{2}/.test(nb.text || ''), 'B2 回包带「没查到」＋最近有数时段成句（' + (nb && nb.text) + '）');
  ok(!!nb && nb.to <= d(0), 'B3 窗口不越过今天');
  ok(!!b.r && /最近有数的时段是 /.test(replyOf(b)) && b.r.ok === true, 'B4 回包文字带 nearest 时段');
  // B5 窗口平移保持同长
  ok(!!nb && (Date.parse(nb.to) - Date.parse(nb.from)) === 3 * 86400000, 'B5 最近一段与查询时段同长（4 天）');
  { TOOLRES = []; await E({ id: 'bb', a: 15, b: 12 }); const sn = seenNearest();
    ok(!!sn && sn.from === d(3) && sn.to === d(0), 'B6 观察口：交给模型层的工具结果里带 nearest（' + (sn && sn.from) + ' 至 ' + (sn && sn.to) + '）'); }
  // C 附近都没数
  const c = await E({ id: 'bb', a: 300, b: 297 });
  ok(!nearestOf(c) && !/最近有数的时段/.test(replyOf(c)), 'C1 前后各 12 个窗口内都没数：不给 nearest，不编');
  // D 按账隔离
  for (const [id, own, others] of [['bj', '集采', ['ZZS', 'ZZH']], ['bh', '本部', ['ZZS', 'ZZJ']], ['bb', '自营', ['ZZJ', 'ZZH']]]) {
    const r = await E({ id, a: 15, b: 12 });
    const n = nearestOf(r), js = replyOf(r);
    ok(!!n && n.from === d(3) && n.to === d(0) && !others.some(t => js.indexOf(t) >= 0), 'D ' + own + ' 领导问：nearest 只出本账的数，回包不含别家账哨兵（' + js.slice(0, 80) + '）');
  }
  for (const [id, own, others, lab] of [['bj', '集采', ['ZZS', 'ZZH'], /^集采分公司（寄存账）/], ['bh', '本部', ['ZZS', 'ZZJ'], /^物资贸易总部（本部寄存账）/], ['bb', '自营', ['ZZJ', 'ZZH'], /^(?!集采分公司|物资贸易总部)/]]) {
    TOOLRES = []; await E({ id, a: 15, b: 12 }); const sn = seenNearest(), sj = JSON.stringify(sn || {});
    ok(!!sn && sn.from === d(3) && sn.to === d(0) && lab.test(String(sn.text || '')) && !others.some(t => sj.indexOf(t) >= 0), 'D6 观察口 ' + own + ' 领导问：交给模型层的 nearest 只含本账（' + sj.slice(0, 80) + '）');
  }
  for (const [id, own] of [['sj', '集采'], ['sh', '本部']]) {
    const r = await E({ id, a: 15, b: 12 }), n = nearestOf(r), js = replyOf(r);
    ok(!!n && !/ZZS/.test(js) && !(own === '集采' && /ZZH/.test(js)) && !(own === '本部' && /ZZJ/.test(js)), 'D ' + own + ' 业务经理问：nearest 不含别账（' + js.slice(0, 80) + '）');
  }
  // 业务经理只许看本人名下：nearest 的数 ≤ 本人名下的数，且不比同窗口直接查更宽
  {
    const direct = await C.toolCall('o-sb', 'getOutbound', { from: d(3), to: d(0) });
    const r = await E({ id: 'sb', a: 15, b: 12 }), n = nearestOf(r);
    const dl = String(direct.text || '').split('\n')[0];
    ok(!n || (!!dl && (direct.table || []).length > 0 && n.from === d(3) && n.to === d(0) && !/ZZS|ZZH|ZZJ/.test(replyOf(r))), 'D 自营业务经理：nearest 时段与同窗口直查有数一致、回包无别账哨兵（' + dl.slice(0, 40) + '）');
  }
  // E 被拒
  const e = await C.askTool('o-sx', '查本部出库', 'getOutbound', { unit: C.H, from: d(15), to: d(12) });
  ok(!nearestOf(e) && !/"nearest"/.test(e.all), 'E1 无权限问别账被拒：不带 nearest');
  const e2 = await C.askTool('o-kb', '查集采出库', 'getMargin', { unit: C.J, start: d(15), end: d(12) });
  ok(!nearestOf(e2) && !/"nearest"/.test(e2.all), 'E2 库管问集采金额类被拒：不带 nearest');
  // F 直接测取法（桩探针）：窗口不越过今天；被拒、追问、出错的结果不探
  {
    const NR = require(path.join(AI, 'nearest.js')), TD = d(0);
    const data = { text: '2026-09-18 至 2026-09-20发货 1 车、10.000 吨。\n明细', table: [], data: { cars: 1 } };
    const emp = { text: '没有出库。', table: [], data: { cars: 0 } };
    const isE = r => r === emp;
    const futureOnly = async a => (a.to > TD ? data : emp);
    const f0 = await NR.find(async () => data, isE, { from: d(5), to: d(2) }, TD, data);
    ok(f0 === null, 'F0 本次有数：不探、不带 nearest（有数不带）');
    const f1 = await NR.find(futureOnly, isE, { from: d(1), to: d(0) }, TD, emp);
    ok(f1 === null, 'F1 只有未来窗口有数：不给 nearest（不把未来单算成最近）');
    const f2 = await NR.find(async () => data, isE, { from: d(5), to: d(2) }, TD, { refused: true, text: '看不了', table: [] });
    ok(f2 === null, 'F2 本次被拒的结果：不探');
    const f3 = await NR.find(async () => data, isE, { from: d(5), to: d(2) }, TD, { ask: true, text: '请补充', table: [] });
    ok(f3 === null, 'F3 本次是追问：不探');
    const f4 = await NR.find(async a => (a.from < d(5) ? { refused: true, text: '看不了 1 吨' } : emp), isE, { from: d(5), to: d(2) }, TD, emp);
    ok(f4 === null, 'F4 探到的是被拒结果：不收');
    const f5 = await NR.find(async () => data, isE, { period: 'week' }, TD, emp);
    ok(f5 === null, 'F5 没有显式起止（period 类）：不探');
    const f6 = await NR.find(async () => { throw new Error('boom'); }, isE, { from: d(5), to: d(2) }, TD, emp);
    ok(f6 === null, 'F6 探针出错：不给、不抛');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
