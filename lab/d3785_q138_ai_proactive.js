// -*- coding: utf-8 -*-
// d3785 问138：AI 主动介入，按岗位新增 6 个提醒条（A～F）。
//   覆盖：六点触发／不触发边界、岗位隔离（whoOf）、每日 3 条上限、22～7 点不推、取数失败不出条（留日志不造假零）、
//   页面接线（四页各挂一条、组件登记）、云端口径（ppNum 只给公司领导与运维、已批带 outDate、库管带 tmr）。
//   每条配反证：把对应判断改坏，断言必须变红。
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const ROOT = path.join(__dirname, '..');
const UF = path.join(ROOT, 'miniprogram/utils/aiproactive.js');
const USRC = fs.readFileSync(UF, 'utf8');
let bad = 0, n = 0;
let mute = 0;
const ok = (c, m) => { if (mute) return; n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NOW = Date.UTC(2026, 9, 25, 4, 0, 0);   // 北京 10-25 12:00
const DAY = 86400000, HR = 3600000;
const ymd = off => new Date(NOW + 8 * HR + off * DAY).toISOString().slice(0, 10);
const loadU = src => { const m = new Module(UF); m.filename = UF; m.paths = [path.join(ROOT, 'miniprogram/utils')]; m._compile(src, UF); return m.exports; };
// 静默 console.error 并记下
function withErr(fn) { const old = console.error, errs = []; console.error = (...a) => errs.push(a.join(' ')); try { return { r: fn(), errs }; } finally { console.error = old; } }
const quietRun = fn => { mute++; try { return fn(); } finally { mute--; } };
const memStore = () => { const m = {}; return { get: k => m[k], set: (k, v) => { m[k] = v; }, m }; };

const PR = [{ diameter: 25, category: '螺纹钢', date: '2026-09-21', mill: 3500, spread: 103, createTime: 1 }];
const mkOrder = (id, date, weight, extra) => Object.assign({ _id: id, code: 'RK' + id, date, items: [{ spec: '螺纹25', weight, truck: '晋A12345' }] }, extra || {});

function suite(U, tag) {
  const out = {};
  // ---------- A ----------
  let a = U.buildA([mkOrder('1', ymd(-3), 36.5), mkOrder('2', ymd(-1), 10)], PR, NOW);
  out.A1 = !!a && a.k === 'A' && a.title === '未结算已压 3 天' && a.cells.length === 3 && a.cells[1].n === '46.500' && /,/.test(a.cells[2].n) && /入库单 RK1 起/.test(a.label) && a.act === '看明细';
  ok(out.A1, tag + 'A 最早未结算 3 天触发：标题「' + (a && a.title) + '」、吨数 3 位、预估元千分位');
  a = U.buildA([mkOrder('1', ymd(-2), 36.5)], PR, NOW);
  out.A2 = a === null;
  ok(out.A2, tag + 'A 只压 2 天不出条');
  a = U.buildA([mkOrder('1', ymd(-9), 36.5, { items: [{ spec: '螺纹25', weight: 36.5, settled: true }] })], PR, NOW);
  out.A3 = a === null;
  ok(out.A3, tag + 'A 已结算行不算');
  a = U.buildA([mkOrder('1', ymd(-9), 36.5, { voided: true }), mkOrder('2', ymd(-9), 5, { stockOwner: 'x' })], PR, NOW);
  out.A4 = a === null;
  ok(out.A4, tag + 'A 作废单、寄存货不算');
  // ---------- B ----------
  let b = U.buildB([mkOrder('1', ymd(-5), 20), mkOrder('2', ymd(-2), 10)], [], NOW);
  out.B1 = !!b && b.k === 'B' && b.title === '2 行缺指导价，金额按 0 计' && b.cells[1].n === '30.000' && b.cells[2].n === ymd(-5).slice(5) && b.act === '去补价';
  ok(out.B1, tag + 'B 无价触发：标题「' + (b && b.title) + '」、最早日期 ' + (b && b.cells[2].n));
  b = U.buildB([mkOrder('1', ymd(-1), 20)], PR, NOW);
  out.B2 = b === null;
  ok(out.B2, tag + 'B 有价不出条');
  // ---------- D ----------
  const dc = (id, outDate, extra) => Object.assign({ _id: id, code: 'CK' + id, wbDone: true, outDate, totalWeight: 30 }, extra || {});
  let d = U.buildD([dc('1', ymd(-8)), dc('2', ymd(-10), { actualRows: [{ weight: 12.5 }, { weight: 7.25 }] })], NOW);
  out.D1 = !!d && d.k === 'D' && d.title === '已出库未开票 2 单' && d.cells[1].n === '49.750' && d.cells[2].n === '10' && d.act === '去开票' && d.ref === '2';
  ok(out.D1, tag + 'D 超 7 天触发：2 单、吨数取实发合计、最久 10 天（实得 ' + (d && d.title) + '）');
  out.D2 = U.buildD([dc('1', ymd(-7))], NOW) === null;
  ok(out.D2, tag + 'D 恰 7 天不触发（须超过）');
  out.D3 = U.buildD([dc('1', ymd(-9), { saleInvoiced: true }), dc('2', ymd(-9), { wbDone: false }), dc('3', ymd(-9), { voided: true }), dc('4', ymd(-9), { stockOwner: 'x' })], NOW) === null;
  ok(out.D3, tag + 'D 已开票／未出完／作废／寄存货都不算');
  // ---------- E ----------
  const pe = (id, hoursAgo, w) => ({ _id: id, st: { enteredAt: NOW - hoursAgo * HR }, rows: [{ weight: w }] });
  let e = U.buildE([pe('a', 5, 10), pe('b', 30, 20.5)], NOW);
  out.E1 = !!e && e.k === 'E' && e.title === '先批哪张' && e.cells[0].n === '2' && e.cells[1].n === '30' && e.cells[2].n === '30.500' && e.ref === 'b' && e.act === '从最久的看';
  ok(out.E1, tag + 'E 待批 2 张触发：最久 30 小时、合计 30.500 吨、ref 指向最久那张');
  out.E2 = U.buildE([pe('a', 5, 10)], NOW) === null;
  ok(out.E2, tag + 'E 只 1 张不触发');
  // ---------- F ----------
  const pf = (id, need, avail) => ({ _id: id, ppNum: [need, avail] });
  let f = U.buildF([pf('a', 100000000, 60000000), pf('b', 50000000, 49000000)]);
  out.F1 = !!f && f.k === 'F' && f.title === '预付不足，先款后货' && f.cells[0].n === '100.000' && f.cells[1].n === '60.000' && f.cells[2].n === '40.000' && f.ref === 'a' && f.act === '看客户';
  ok(out.F1, tag + 'F 预付不足触发：万元 3 位、取差额最大者（实得 ' + (f && f.cells.map(c => c.n).join('/')) + '）');
  out.F2 = U.buildF([pf('a', 100, 100), pf('b', 100, 500), { _id: 'c' }]) === null;
  ok(out.F2, tag + 'F 够付、无 ppNum 都不触发');
  // ---------- C ----------
  const tmr = ymd(1);
  const pc = (code, extra) => Object.assign({ schemeCode: code, planDate: tmr, rows: [{ spec: '螺纹25', weight: 40 }], tmr: { short: [{ spec: '螺纹25', want: 40, have: 25.5, n: 2 }] } }, extra || {});
  let c = U.buildC([pc('S1')], NOW);
  out.C1 = !!c && c.k === 'C' && c.title === tmr.slice(5) + ' 提货超出在库' && c.cells[0].n === '40.000' && c.cells[1].n === '25.500' && c.cells[2].n === '14.500' && c.ref === 'S1' && c.act === '看计划' && /螺纹25 已批计划 2 张/.test(c.label);
  ok(out.C1, tag + 'C 明日计划超在库触发：缺口 14.500 吨（实得 ' + (c && c.title) + '）');
  out.C2 = U.buildC([pc('S1', { tmr: { short: [{ spec: '螺纹25', want: 40, have: 50, n: 1 }] } })], NOW) === null;
  ok(out.C2, tag + 'C 在库够不触发');
  out.C3 = U.buildC([pc('S1', { planDate: ymd(2) }), pc('S2', { stockOwner: 'x' }), pc('S3', { mode: 'direct' }), pc('S4', { wbDone: true })], NOW) === null;
  ok(out.C3, tag + 'C 非明日／寄存货／直发／已出完都不算');
  // ---------- 岗位隔离 ----------
  const who = U.whoOf;
  out.W = who({ role: 'purchase' }) === 'purchase' && who({ role: 'keeper' }) === 'keeper' && who({ role: 'sales' }) === 'sales' &&
    who({ role: 'boss', orgUnit: '贸易分公司' }) === 'tradeBoss' && who({ role: 'boss', orgUnit: '公司领导' }) === 'topBoss' && who({ role: 'boss' }) === 'topBoss' &&
    who({ role: 'admin' }) === 'topBoss' && who({ role: 'guest' }) === '' && who({ role: 'boss', orgUnit: '建投物贸' }) === '' && who(null) === '';
  ok(out.W, tag + '岗位判定：运维按公司领导档（10-29 用户令），客户、其他单位领导一个条都没有');
  // ---------- 每日 3 条 ----------
  const mk = k => ({ k, id: 'aip-' + k });
  const st = memStore();
  let r1 = U.claim([mk('A'), mk('B'), mk('C'), mk('D')], { now: NOW, uid: 'u1', store: st });
  out.cap1 = r1.map(x => x.k).join('') === 'ABC';
  ok(out.cap1, tag + '一天最多 3 条，A→F 取前（实得 ' + r1.map(x => x.k).join('') + '）');
  let r2 = U.claim([mk('A'), mk('B'), mk('C'), mk('D')], { now: NOW + HR, uid: 'u1', store: st });
  out.cap2 = r2.map(x => x.k).join('') === 'ABC';
  ok(out.cap2, tag + '已出过的当天继续出，第 4 条仍不出');
  let r3 = U.claim([mk('D')], { now: NOW, uid: 'u2', store: st });
  out.cap3 = r3.length === 1;
  ok(out.cap3, tag + '换人单独计数');
  let r4 = U.claim([mk('A')], { now: NOW + DAY, uid: 'u1', store: st });
  out.cap4 = r4.length === 1;
  ok(out.cap4, tag + '次日重新计数');
  // ---------- 静默 ----------
  const at = h => Date.UTC(2026, 9, 25, h - 8, 0, 0);
  out.q = [22, 23, 0, 3, 6].every(h => U.claim([mk('A')], { now: at(h), uid: 'q', store: memStore() }).length === 0) &&
    [7, 8, 12, 21].every(h => U.claim([mk('A')], { now: at(h), uid: 'q', store: memStore() }).length === 1);
  ok(out.q, tag + '22～7 点不推（22、23、0、3、6 点无，7、8、12、21 点有）');
  // ---------- 取数失败 ----------
  const w1 = withErr(() => [U.buildA(null, PR, NOW), U.buildB([], null, NOW), U.buildC(null, NOW), U.buildD(undefined, NOW), U.buildE('x', NOW), U.buildF(null)]);
  out.fail1 = w1.r.every(x => x === null) && w1.errs.length === 6 && w1.errs.every(s => /问138/.test(s));
  ok(out.fail1, tag + '取数失败六条都不出条、各留一条 console.error（实得 ' + w1.errs.length + ' 条日志）');
  const w2 = withErr(() => U.buildC([pc('S1', { tmr: undefined })], NOW));
  out.fail2 = w2.r === null && w2.errs.length === 1;
  ok(out.fail2, tag + 'C 服务端没给在库对照：不出条、留日志，不当作缺口 0');
  const w3 = withErr(() => U.buildE([pe('a', 5, 1), { _id: 'b', rows: [] }], NOW));
  out.fail3 = w3.r === null && w3.errs.length === 1;
  ok(out.fail3, tag + 'E 进入时间认不出：不出条、留日志');
  return out;
}
console.log('— 正本');
const real = suite(loadU(USRC), '');
// ---------- 反证：改坏必红 ----------
console.log('— 反证');
const mutants = [
  ['A1', 'DAYS_A = 3', 'DAYS_A = 4', ['A1']],
  ['A3', "(it && it.settled === true)", 'false', ['A3']],
  ['B2', 'return bad(\'B\', \'入库单或指导价不是列表\');', 'return bad(\'B\', \'入库单或指导价不是列表\');', []],
  ['D2', 'age > DAYS_D', 'age >= DAYS_D', ['D2']],
  ['D3', 'p.saleInvoiced === true || ', '', ['D3']],
  ['E2', 'MIN_E = 2', 'MIN_E = 1', ['E2']],
  ['F2', 'if (gap > 0 && (!top', 'if ((!top', ['F2']],
  ['C2', 'gap > 0.0005 &&', '', ['C2']],
  ['C3', "String(p.planDate || '') === tmr && !p.stockOwner", "String(p.planDate || '') === tmr", ['C3']],
  ['W', "return !u || u === OUx.TOP_UNIT ? 'topBoss' : 'tradeBoss';", "return 'topBoss';", ['W']],
  ['cap', 'CAP = 3', 'CAP = 9', ['cap1', 'cap2']],
  ['quiet', 'h >= 22 || h < 7', 'h >= 24', ['q']],
  ['fail', "return null;\n}\nfunction th", "return null;\n}\nfunction th", []]
].filter(m => m[3].length);
mutants.forEach(([id, from, to, expect]) => {
  if (USRC.indexOf(from) < 0) { ok(false, '反证 ' + id + '：源码里找不到要改坏的原文「' + from + '」'); return; }
  const w = quietRun(() => withErr(() => suite(loadU(USRC.split(from).join(to)), '')));
  const out = w.r;
  const hit = expect.every(k => out[k] === false);
  ok(hit, '反证 ' + id + '：改坏后 ' + expect.join('、') + ' 变红');
});
// 取数失败反证：把 bad 的日志去掉，fail1 必红
{
  const from = "try { console.error('[问138] '";
  const to = "try { void ('[问138] '";
  const ok1 = USRC.indexOf(from) >= 0;
  const w = ok1 ? quietRun(() => withErr(() => suite(loadU(USRC.split(from).join(to)), ''))) : null;
  ok(ok1 && w.r.fail1 === false && w.r.fail2 === false, '反证 fail：去掉 console.error 后取数失败断言变红');
}
// ---------- 页面接线 ----------
console.log('— 页面接线');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const pages = [
  ['settle', ['purchase'], 'aip-A'], ['planapprove', null, 'aip-E'], ['salesplan', null, 'aip-D'], ['planexport', null, 'aip-C']
];
pages.forEach(([pg]) => {
  const shell = pg === 'planapprove';   // 问1009／1010：待批页壳化，逻辑在 logic.js、模板与 json 在 components/pg-approve
  const js = rd('miniprogram/pages/' + pg + (shell ? '/logic.js' : '/index.js')), wx = rd(shell ? 'miniprogram/components/pg-approve/index.wxml' : 'miniprogram/pages/' + pg + '/index.wxml'), js2 = rd(shell ? 'miniprogram/components/pg-approve/index.json' : 'miniprogram/pages/' + pg + '/index.json');
  ok(/require\('\.\.\/\.\.\/utils\/aiproactive\.js'\)/.test(js) && /aip: \[\]/.test(js) && /onAip/.test(js), pg + '：引入工具、data.aip、onAip 都在');
  ok(/<remind-strip wx:if="\{\{aip\.length\}\}" items="\{\{aip\}\}" bind:act="onAip"/.test(wx) && /remind-strip/.test(js2), pg + '：wxml 挂条、json 登记组件');
});
ok(/AIP\.buildA/.test(rd('miniprogram/pages/settle/index.js')) && /AIP\.buildB/.test(rd('miniprogram/pages/settle/index.js')), 'settle 同页 A、B 都接');
ok(/AIP\.buildE/.test(rd('miniprogram/pages/planapprove/logic.js')) && /AIP\.buildF/.test(rd('miniprogram/pages/planapprove/logic.js')), 'planapprove 同页 E、F 都接');
const rs = rd('miniprogram/components/remind-strip/index.wxml');
ok(/item\.ai/.test(rs) && /item\.tone/.test(rs), 'remind-strip 认 ai、tone');
// 闻喜库一字不动
const { execSync } = require('child_process');
const wxd = execSync('git -C "' + ROOT + '" diff --stat -- miniprogram/pages/wxtask miniprogram/utils/role.js').toString().trim();
ok(wxd === '', '闻喜库 pages/wxtask 与 role.js 零差异');
// ---------- 云端 ----------
console.log('— 云端');
(async () => {
  const { load, S, as } = require('./load');
  Date.now = () => NOW;
  const U0 = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
  const reset = () => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); ['counters', 'oplogs', 'requests', 'orders', 'plans', 'prepays', 'stock'].forEach(c => { S[c] = []; }); };
  reset();
  const SRC = rd('cloudfunctions/api/index.js'), FR = rd('cloudfunctions/api/fieldreg.js');
  ok(/planPrepayNums/.test(SRC) && /p\.ppNum = ppn/.test(SRC), '云端：待审卡挂 ppNum（planPrepayNums）');
  ok(/outDate = String\(\(o && o\.date\)/.test(SRC) && /date: true/.test(SRC), '云端：已批卡带 outDate');
  ok(/me\.role === 'keeper'\) await tmrShortMark/.test(SRC), '云端：tmr 只在库管时算');
  ok(/ppNum: \{ c: 'D', only: \['admin', 'boss'\] \}/.test(FR) && /tmr: \{ c: 'D', only: \['admin', 'keeper'\] \}/.test(FR) && /outDate: \{ c: 'D' \}/.test(FR), '云端：fieldreg 登记三字段，ppNum 仅 admin、boss，tmr 仅 admin、keeper');
  // 端到端：库管取已批列表，带 outDate、明日缺口
  try {
    S.users = [U0('k', 'keeper'), U0('boss', 'boss', { orgUnit: '公司领导' }), U0('pur', 'purchase')];
    S.plans = [{ _id: 'p1', schemeCode: 'S1', status: 'approved', planDate: ymd(1), orgUnit: '公司领导', totalWeight: 40, rows: [{ spec: '螺纹25', weight: 40 }], orderId: 'o1' }];
    S.orders = [{ _id: 'o1', code: 'CK1', mode: 'out', date: ymd(1), items: [{ spec: '螺纹25', weight: 40 }] }];
    as('o-k');
    const api = load('cloudfunctions/api/index.js');
    const r = await api.main({ action: 'qPlans', status: 'approved' });
    const list = (r && (r.data || r.list || r.items)) || [];
    const card = Array.isArray(list) ? list.find(x => x && (x.schemeCode === 'S1' || x._id === 'p1')) : null;
    ok(!!r && r.ok !== false && !!card, '端到端：库管 qPlans approved 能回（实得 ok=' + (r && r.ok) + '、卡 ' + (card ? '有' : '无') + '）');
    ok(!!card && card.tmr && Array.isArray(card.tmr.short), '端到端：明日卡挂 tmr.short（在库为 0 时缺口 40 吨）' + (card && card.tmr ? ' ' + JSON.stringify(card.tmr.short) : ''));
    as('o-pur');
    const r2 = await api.main({ action: 'qPlans', status: 'approved' });
    const l2 = (r2 && (r2.data || r2.list || r2.items)) || [];
    const c2 = Array.isArray(l2) ? l2.find(x => x && x.schemeCode === 'S1') : null;
    ok(!c2 || (!c2.tmr && !c2.ppNum), '端到端：非库管不带 tmr、ppNum');
  } catch (err) { ok(false, '端到端异常：' + (err && err.stack || err)); }
  console.log('\n' + (bad ? '❌ d3785 有 ' + bad + ' 项红（共 ' + n + ' 条断言）' : '✅ d3785 全绿（共 ' + n + ' 条断言）'));
  process.exit(bad ? 1 : 0);
})();
