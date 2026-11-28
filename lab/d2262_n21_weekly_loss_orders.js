// d2262 · 2026-10-16 N21 周报「上周」标与所选期间逐单亏损清单
//   手算见下 withLoss 注释。公司领导／贸易分公司领导有逐单清单；运维、分公司领导没有；封存周读现在的；封存快照不落此字段。
//   页面：本周／本月四个封存块头加灰玻璃「上周」标；新块在卡在哪之后；最大一单红玻璃；.lite 实底无模糊；0 张不出块。
//   反证：本文件不带环境变量跑完全过后，逐条撤掉修复再跑自己，必须全红（退出码非 0 且不是 3）。
// 用法：node lab/d2262_n21_weekly_loss_orders.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2262_MUT ? JSON.parse(process.env.D2262_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  const patch = (fp, t) => {
    const hit = MUT.list.filter(m => fp.endsWith(m.file));
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
    return t;
  };
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    if (!fp || !MUT.list.some(m => fp.endsWith(m.file))) return s;
    const t = patch(fp, String(s));
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const M = require('module'), js = M._extensions['.js'];
  M._extensions['.js'] = function (mod, filename) {
    const fp = filename.replace(/\\/g, '/');
    if (!MUT.list.some(m => fp.endsWith(m.file))) return js(mod, filename);
    mod._compile(patch(fp, orig.call(fs, filename, 'utf8')), filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const log0 = console.log; console.log = () => {};
const base = require('./d600_weeklyreport_math.js');
const { mkPage } = require('./mpload');
console.log = log0;
const W = require('../cloudfunctions/api/weeklyreport');
const clone = x => JSON.parse(JSON.stringify(x));
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ADMIN = { _id: 'a1', role: 'admin', status: 'active' };
const BOSS = { _id: 'u1', role: 'boss', status: 'active', orgUnit: '公司领导' };
const BTRADE = { _id: 'u3', role: 'boss', status: 'active', orgUnit: '贸易分公司' };
const BUNIT = { _id: 'u2', role: 'boss', status: 'active', orgUnit: '电商分公司' };
// 手算：IN-A 25 吨 3000、IN-B 15 吨 3200（单位：元/吨，本夹具 costAmount 合计）。OUT-A 10 吨、OUT-B 20 吨先吃 IN-A 余 15 吨再吃 IN-B 5 吨；
//   LOSS-C（9-29）5 吨卖 14000 元：吃 IN-B 5 吨成本 16000，亏 2000 元，每吨 −400.00；
//   LOSS-B（9-30）3 吨卖 8400 元：吃 IN-B 3 吨成本 9600，亏 1200 元，每吨 −400.00；LOSS-A（10-01）2 吨卖 6000 元：成本 6400，亏 400 元，每吨 −200.00。
//   待核交易整行移出不算；盈利单（OUT-B）不进清单。合计亏 3600 元、10.000 吨，三张，最大单 LOSS-C。
const withLoss = () => {
  const i = clone(base.input); i.approvalHours = 24; i.period = { kind: 'week' };
  const mk = (id, date, w, amt, party) => ({ _id: id, code: id, mode: 'out', wxStatus: 'done', date, orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', party, payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: w, saleAmount: amt }] });
  i.sources.orders.rows.push({ _id: 'i3', code: 'IN-C', mode: 'in', date: '2026-09-22', items: [{ spec: 'Φ16×9000', weight: 2, settled: true, costPrice: 3200, costAmount: 6400 }] });
  i.sources.orders.rows.push(mk('PEND-1', '2026-10-02', 4, 10000, 'FAKE_待核'));   // 库存只剩 2 吨：2 吨对得上（若算会亏 1400 元）、2 吨缺批次 → 整行待核，移出
  i.sources.orders.rows.push(mk('LOSS-C', '2026-09-29', 5, 14000, 'FAKE_北辰'), mk('LOSS-B', '2026-09-30', 3, 8400, 'FAKE_通达'), mk('LOSS-A', '2026-10-01', 2, 6000, 'FAKE_华澳'));
  return i;
};
const deps = i => ({ today: i.today, asOfMs: i.asOfMs, approvalHours: 24, loadSources: async () => i.sources, readSnapshot: async () => null, reportBad: async () => {} });

async function main() {
  const wl = withLoss();
  // ---------- 服务端 ----------
  const rb = await W.serve(BOSS, { period: { kind: 'week' } }, deps(wl));
  const L = rb.lossOrders || {};
  ok(rb.ready === true && L.count === 4 && L.totalFen === -500000 && L.tonsMilli === 12000, '公司领导：4 张（含待核单已计的 2 吨，问820）、合计 −5000.00 元、12.000 吨（实得 ' + [L.count, L.totalFen, L.tonsMilli].join('／') + '）');
  ok(JSON.stringify((L.rows || []).map(x => x.code)) === '["LOSS-C","PEND-1","LOSS-B","LOSS-A"]', '按亏损合计大小排，最大一张在前（实得 ' + (L.rows || []).map(x => x.code).join(',') + '）');
  const r1 = (L.rows || [])[0] || {};
  ok(r1.cust === 'FAKE_北辰' && r1.tonsMilli === 5000 && r1.grossFen === -200000 && r1.perTonFen === -40000, 'LOSS-C：FAKE_北辰、5.000 吨、合计 −2000.00 元、每吨 −400.00 元');
  ok(!(L.rows || []).some(x => x.code === 'OUT-B' || x.code === 'OUT-A'), '盈利单不进清单');
  ok(L.range && L.range.join('|') === rb.period.current.join('|'), '清单范围＝所选期间');
  const rt = await W.serve(BTRADE, { period: { kind: 'week' } }, deps(wl));
  ok(rt.lossOrders && rt.lossOrders.count === 4, '贸易分公司领导：同样有');
  const ra = await W.serve(ADMIN, { period: { kind: 'week' } }, deps(wl));
  ok(ra.ready === true && ra.lossOrders && ra.lossOrders.count === 4, '运维：有逐单亏损清单（问353：运维全部功能可用）');
  { const rs0 = await W.serve({ _id: 's1', role: 'sales', status: 'active' }, { period: { kind: 'week' } }, deps(wl)); ok(rs0.lossOrders === undefined && !/"lossOrders"/.test(JSON.stringify(rs0)), '业务经理：没有逐单亏损清单字段（只给公司领导、贸易分公司领导、运维）'); }
  const ru = await W.serve(BUNIT, { period: { kind: 'week' } }, deps(wl));
  ok(ru.lossOrders === undefined && !/"lossOrders"/.test(JSON.stringify(ru)), '分公司领导（单位路径，本周实时）：没有');
  const rm = await W.serve(BOSS, { period: { kind: 'custom', start: '2026-09-30', end: '2026-10-01' } }, deps(wl));
  ok(rm.lossOrders && rm.lossOrders.count === 2 && rm.lossOrders.tonsMilli === 5000, '自选 9-30～10-01：只数这两天的 2 张、5.000 吨');
  { const pe = (L.rows || []).find(x => x.code === 'PEND-1') || {}; ok(pe.tonsMilli === 2000 && pe.grossFen === -140000 && pe.perTonFen === -70000 && L.count === 4, '待核交易（PEND-1，2 吨缺批次）只算已计的 2 吨：2.000 吨、−1400.00 元、每吨 −700.00（问820：待核只算缺的那部分，不整行移出）'); }
  // 封存快照里不带
  { const doc = W.build({ sources: wl.sources, today: wl.today, asOfMs: wl.asOfMs, period: { kind: 'week' }, scopeKey: 'role:boss', approvalHours: 24 });
    ok(doc.lossOrders && doc.lossOrders.count === 4, '实时 build 带逐单亏损'); }
  { let saved = null;
    const db = { collection: () => ({ doc: () => ({ get: async () => ({ data: null }), set: async d => { saved = saved || d; } }), where: () => ({ get: async () => ({ data: [] }), limit: () => ({ get: async () => ({ data: [] }) }) }), add: async d => { saved = saved || d; } }) };
    const seg = rd('cloudfunctions/api/weeklyseal.js').match(/async function sealLastFullWeek[\s\S]*?\nmodule\.exports/)[0];
    ok((seg.match(/delete report\.lossOrders/g) || []).length === 3, '封存、补封、月封三处都在落库前删掉逐单亏损（本函数段内现有 3 处，原写 2 是月封加入后没跟）'); }
  // 上周封存份：公司领导读到现在的逐单亏损；封存快照本身没有
  { const today = '2026-10-05', s0 = clone(wl);
    const sealedR = W.build({ sources: s0.sources, today, asOfMs: base.input.asOfMs, period: { kind: 'lastWeek' }, scopeKey: 'role:boss', approvalHours: 24 });
    const doc = clone(sealedR); doc.snapshotStatus = 'sealed'; delete doc.badOrders; delete doc.badRows; delete doc.lossOrders;
    const rs = async actor => W.serve(actor, { period: { kind: 'lastWeek' } }, { today, asOfMs: base.input.asOfMs, approvalHours: 24, loadSources: async () => wl.sources, readSnapshot: async (scope, week) => (scope === 'role:boss' && week && week.join('|') === doc.period.current.join('|') ? clone(doc) : null) });
    const sb = await rs(BOSS), sa = await rs(ADMIN);
    ok(sb.lossOrders && sb.lossOrders.count === 4, '上周封存份：公司领导读到现在的逐单亏损 4 张（实得 ' + (sb.lossOrders && sb.lossOrders.count) + '）');
    ok(sa.lossOrders && sa.lossOrders.count === 4, '上周封存份：运维读到现在的逐单亏损 4 张');
    const su = await rs(BUNIT), ss = await rs({ _id: 's1', role: 'sales', status: 'active' });
    ok(su.lossOrders === undefined && ss.lossOrders === undefined, '上周封存份：分公司领导、业务经理读不到逐单亏损'); }
  // ---------- 页面 ----------
  const pageFor = (role, rep, kind) => {
    const me = { role, status: 'active', orgUnit: '公司领导' };
    const pg = mkPage('pages/report/index.js', { call: async a => (a === 'qWeeklyReport' ? rep : { ok: false }), alert: () => {}, askNotice: async () => true, me, fetchMe: async () => me });
    pg.data.kind = kind; return pg;
  };
  { const rmo = await W.serve(BOSS, { period: { kind: 'month' } }, deps(wl));
    const pg = pageFor('boss', clone(rmo), 'month'); pg.load(); await new Promise(r => setTimeout(r, 60));
    const A = pg.data.lossAll || {};
    ok(A.rows && A.rows.length === 2 && A.top[0].v === '2' && A.top[2].v === '4.000', '本月（10-01～10-03）LOSS-A、PEND-1 两张、4.000 吨');
    const pw = pageFor('boss', clone(rb), 'week'); pw.load(); await new Promise(r => setTimeout(r, 60));
    const A2 = pw.data.lossAll || {};
    ok(A.tag === '本月 ' + rmo.period.current[0].slice(5) + '～' + rmo.period.current[1].slice(5), '页面：块头标「本月 起～止」（实得 ' + A.tag + '）');
    ok(JSON.stringify((A2.top || []).map(x => x.k + ':' + x.v)) === '["亏损单（张）:4","合计（元）:−5,000.00","涉及（吨）:12.000"]', '页面：顶部三格 4 张／−5,000.00 元／12.000 吨（实得 ' + (A2.top || []).map(x => x.v).join('／') + '）');
    const a = (A2.rows || [])[0] || {};
    ok(a.code === 'LOSS-C' && a.cust === 'FAKE_北辰' && a.tons === '5.000' && a.per === '−400.00' && a.sum === '−2,000.00' && a.red === true && (A2.rows || []).filter(x => x.red).length === 1, '页面：第一行 LOSS-C／FAKE_北辰／5.000／−400.00／−2,000.00，只有最大一行标红'); }
  { const ram = await W.serve(ADMIN, { period: { kind: 'month' } }, deps(wl)); const pg = pageFor('admin', clone(ram), 'month'); pg.load(); await new Promise(r => setTimeout(r, 60)); ok(pg.data.lossAll && pg.data.lossAll.rows && pg.data.lossAll.rows.length === 2, '页面：运维有这一块（本月 2 张）'); }
  { const z = clone(rb); z.lossOrders = { range: rb.period.current, count: 0, totalFen: 0, tonsMilli: 0, rows: [] };
    const pg = pageFor('boss', z, 'week'); pg.load(); await new Promise(r => setTimeout(r, 60)); ok(pg.data.lossAll === null, '页面：0 张整块不出'); }
  // ---------- 模板与样式 ----------
  const wxml = rd('miniprogram/pages/report/index.wxml').replace(/<!--[\s\S]*?-->/g, ''), wxss = rd('miniprogram/pages/report/index.wxss');
  const chips = (wxml.match(/<text class="ch gy"[^>]*>上周<\/text>/g) || []);
  // 2026-11-21 问1169 分诊（问1093-09）：出账稿、亏损风险规格的角标改随所选期间（{{ld.per}}／{{rkPer}}），不再写死「上周」；写死「上周」的只剩待我确认、滞销规格两处，仍只在本周、本月出现
  const chipsDyn = (wxml.match(/<text class="ch gy">\{\{(?:ld\.per|rkPer)\}\}<\/text>/g) || []);
  ok(chips.length === 2 && chips.every(c => /kind === 'week' \|\| kind === 'month'/.test(c)) && chipsDyn.length === 2 && !/<text class="ch gy">上周<\/text>/.test(wxml), '角标共 4 处：写死「上周」2 处只在本周、本月出现，随期间 2 处（实得 ' + chips.length + '＋' + chipsDyn.length + '）');
  const blkAt = n => wxml.indexOf(n);
  ok(/出账稿<\/text>[\s\S]{0,120}?<text class="ch gy">\{\{ld\.per\}\}/.test(wxml) && /待我确认的亏损单<\/text><text class="ch gy"/.test(wxml) && /亏损风险规格　按最该处理排<\/text><text class="ch gy">\{\{rkPer\}\}/.test(wxml) && /滞销规格<\/text><text class="ch gy"/.test(wxml), '标挂在出账稿、待我确认、亏损风险规格、滞销规格四个块头上');
  ok(/<text class="lk">待我确认<\/text><text class="lnote">\{\{lossN\}\} 张 <text class="zf"><\/text>/.test(wxml), '待我确认一行：「待我确认 | N 张 ›」');
  ok(blkAt('所选期间逐单亏损清单') > blkAt('卡在哪') && blkAt('所选期间逐单亏损清单') < blkAt('出账稿</text>'), '新块在卡在哪之后、出账稿之前');
  const blk = (wxml.match(/<block wx:if="\{\{lossAll\}\}">[\s\S]*?<\/block>/) || [''])[0];
  ok(blk && blk.indexOf('·') < 0 && /出库/.test(blk) && /每吨/.test(blk) && /合计/.test(blk), '新块数格出库／每吨／合计，没有点号串');
  ok(/\.lod\.red\{[^}]*linear-gradient\(180deg,rgba\(176,84,76,\.20\)/.test(wxss) && /\.ch\{[^}]*backdrop-filter:blur\(12px\)/.test(wxss), '最大一行红玻璃、「上周」标灰玻璃模糊');
  ok(/\.lite \.ch\{[^}]*[; ]backdrop-filter:none[^}]*box-shadow:none/.test(wxss) && /\.lite \.lod\.red\{[^}]*box-shadow:none/.test(wxss), '.lite：实底、无模糊、无阴影');
  ok(!/lossOrders/.test((rd('cloudfunctions/api/weeklyreport.js').match(/function snapshotValid[\s\S]*?\n}\n/) || [''])[0]), '封存校验不认逐单亏损字段');
  console.log(bad ? '\n❌ d2262 ' + bad + ' 处不对' : '\n✅ d2262 全过');
  process.exitCode = bad ? 1 : 0;
}

const W_ = 'cloudfunctions/api/weeklyreport.js', P_ = 'miniprogram/pages/report/index.';
const MUTS = [
  ['运维不给逐单亏损（问353 反证）', W_, "|| actor.role === 'admin'))) delete r.lossOrders;", "))) delete r.lossOrders;"],
  ['不排序（按单号）', W_, 'sort((a, b) => a.grossFen - b.grossFen || (a.code < b.code ? -1 : 1));\n  let totalFen', 'sort((a, b) => (a.code < b.code ? -1 : 1));\n  let totalFen'],
  ['盈利单也列', W_, 'filter(e => e.grossFen < 0)', 'filter(e => e.grossFen !== 0)'],
  ['待核吨也进清单（回到整行吨）', W_, "Math.abs(Number(x.okMilli) || 0));\n    e.grossFen", "Math.abs(Number(x.okMilli) || 0) + Math.abs(Number(x.pendMilli) || 0));\n    e.grossFen"],
  ['范围不跟所选期间', W_, 'x.date >= range[0] && x.date <= range[1] && x.okMilli !== 0 && (!inScope', 'x.date <= range[1] && x.okMilli !== 0 && (!inScope'],
  ['封存周不读现在的', W_, "if (sw.lossOrders) out.lossOrders = sw.lossOrders;", ''],
  ['封存落库带逐单', 'cloudfunctions/api/weeklyseal.js', "    delete report.lossOrders;   // N21：逐单亏损清单只给实时页，不进封存快照\n", ''],
  ['补封落库带逐单', 'cloudfunctions/api/weeklyseal.js', 'takeBad(report); delete report.lossOrders;', 'takeBad(report);'],
  ['客户名不带', W_, 'cust: CN.custOf(x.src)', "cust: ''"],
  ['每吨不算', P_ + 'js', "per: num(x.perTonFen) ? yuan2(x.perTonFen) : '—'", "per: '—'"],
  ['最大一行不标红', P_ + 'js', 'red: i === 0', 'red: false'],
  ['0 张也出块', P_ + 'js', '!num(L.count) || L.count <= 0 || !Array.isArray(L.rows) || !L.rows.length ||', '!num(L.count) || !Array.isArray(L.rows) ||'],
  ['「上周」标不分期间', P_ + 'wxml', '<text>滞销规格</text><text class="ch gy" wx:if="{{kind === \'week\' || kind === \'month\'}}">上周</text></view>', '<text>滞销规格</text><text class="ch gy">上周</text></view>'],   // 问1093-09：出账稿块头改随期间，改钉仍写死「上周」的滞销规格块头
  ['.lite 标带模糊', P_ + 'wxss', '.lite .ch{background:#FAF8F4;backdrop-filter:none;', '.lite .ch{background:#FAF8F4;backdrop-filter:blur(12px);']
];

(async () => {
  await main();
  if (MUT || bad) return;
  let red = 0;
  for (const [name, file, from, to] of MUTS) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2262_MUT: JSON.stringify({ list: [{ file, from, to }] }) }), encoding: 'utf8' });
    const isRed = r.status !== 0 && r.status !== 3;
    if (isRed) red++;
    log0('  ' + (isRed ? '✅' : '❌') + ' 反证 ' + name + '：撤掉修复后' + (isRed ? '变红' : (r.status === 3 ? '锚点没找到' : '仍然通过')));
  }
  log0(red === MUTS.length ? '✅ d2262 反证 ' + red + '/' + MUTS.length + ' 全红' : '❌ d2262 反证只红了 ' + red + '/' + MUTS.length);
  if (red !== MUTS.length) process.exitCode = 1;
})();
