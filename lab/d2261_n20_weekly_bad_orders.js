// d2261 · 2026-10-16 N20 周报「有 N 张单没算进来」提示条（W2 坏单隔开的前台出口）
//   手算：三张坏单——BAD-DATE（业务日 oops、明细空 → 0.000 吨，业务日不对）、NOITEM（9-12、没有 items → 吨「—」，没有明细）、
//         RK-0912-3（9-12 入库 −4.200 吨、没指回原单 → 先进先出点名，负数未指回原单）。三张都隔开，周报其余照常。
//   运维（admin）：badN 3 ＋ 逐单明细 3 行（单号、日期 MM-DD、吨三位小数带减号、问题），点行进该单详情（?id=）；
//   公司领导（boss）：只有 badN 3，没有逐单、返回值里搜不到任何坏单号；分公司领导（单位路径）不带；没有坏单：没有 badN，条不出；
//   上周（封存份）同样带 badN（读现在的来源）。
//   页面：条在印记行后、琥珀玻璃；只有运维有「›」和点开半屏；.lite 无模糊；半屏标题「没算进来的 N 张单」；条里不用点号串。
//   反证：本文件不带环境变量跑完全过后，逐条把修复内存里撤掉再跑自己，必须全红（退出码非 0 且不是 3＝锚点没找到）。
// 用法：node lab/d2261_n20_weekly_bad_orders.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2261_MUT ? JSON.parse(process.env.D2261_MUT) : null;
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
const BUNIT = { _id: 'u2', role: 'boss', status: 'active', orgUnit: '电商分公司' };
const withBad = () => {
  const i = clone(base.input); i.approvalHours = 24; i.period = { kind: 'week' };
  i.sources.orders.rows.push({ _id: 'bad1', code: 'BAD-DATE', mode: 'out', date: 'oops', items: [] });
  i.sources.orders.rows.push({ _id: 'bad2', code: 'NOITEM', mode: 'out', date: '2026-09-12' });
  i.sources.orders.rows.push({ _id: 'bad3', code: 'RK-0912-3', mode: 'in', date: '2026-09-12', items: [{ spec: 'Φ16×9000', weight: -4.2, settled: true, costPrice: 3000, costAmount: -12600 }] });
  return i;
};
const clean = () => { const i = clone(base.input); i.approvalHours = 24; i.period = { kind: 'week' }; return i; };
const deps = i => ({ today: i.today, asOfMs: i.asOfMs, approvalHours: 24, loadSources: async () => i.sources, readSnapshot: async () => null, reportBad: async () => {} });
const CODES = /BAD-DATE|NOITEM|RK-0912-3/;

async function main() {
  const wb = withBad();
  // ---------- 服务端 ----------
  const ra = await W.serve(ADMIN, { period: { kind: 'week' } }, deps(wb));
  ok(ra.ready === true && ra.badN === 3 && Array.isArray(ra.badRows) && ra.badRows.length === 3, '运维：周报照出，badN 3、逐单 3 行（实得 ' + ra.badN + '／' + (ra.badRows || []).length + '）');
  const row = c => (ra.badRows || []).filter(x => x.code === c)[0] || {};
  ok(row('BAD-DATE').why === '业务日不对' && row('BAD-DATE').tons === 0 && row('BAD-DATE').id === 'bad1', 'BAD-DATE：业务日不对、0 吨、带单据 id');
  ok(row('NOITEM').why === '没有明细' && row('NOITEM').tons === null && row('NOITEM').date === '2026-09-12', 'NOITEM：没有明细、吨为空、日期 2026-09-12');
  ok(row('RK-0912-3').why === '负数未指回原单' && row('RK-0912-3').tons === -4.2, 'RK-0912-3：先进先出点名，负数未指回原单、−4.200 吨');
  const rb = await W.serve(BOSS, { period: { kind: 'week' } }, deps(wb));
  ok(rb.ready === true && rb.badN === 3 && rb.badRows === undefined && !CODES.test(JSON.stringify(rb)), '公司领导：只有 badN 3，没有逐单，返回值里搜不到任何坏单号');
  const ru = await W.serve(BUNIT, { period: { kind: 'lastWeek' } }, Object.assign(deps(wb), { readSnapshot: async () => null }));
  ok(ru.badN === undefined && !CODES.test(JSON.stringify(ru)), '分公司领导（单位路径）：不带张数、不带单号');
  const rc = await W.serve(ADMIN, { period: { kind: 'week' } }, deps(clean()));
  ok(rc.ready === true && rc.badN === undefined && rc.badRows === undefined, '没有坏单：不带 badN、不带逐单（页头不出条）');
  let got = null;
  await W.serve(ADMIN, { period: { kind: 'week' } }, Object.assign(deps(wb), { reportBad: async c => { got = c; } }));
  ok(JSON.stringify(got) === '["BAD-DATE","NOITEM","RK-0912-3"]', '运维通道 reportBad 仍照旧收到三个单号');
  // 上周封存份：用没有坏单的来源封一份，再用有坏单的来源取
  {
    const today = '2026-10-05', s0 = clone(clean());
    const sealedR = W.build({ sources: s0.sources, today, asOfMs: base.input.asOfMs, period: { kind: 'lastWeek' }, scopeKey: 'role:boss', approvalHours: 24 });
    const doc = clone(sealedR); doc.snapshotStatus = 'sealed'; delete doc.badOrders; delete doc.badRows;
    const rs = async (actor) => W.serve(actor, { period: { kind: 'lastWeek' } }, { today, asOfMs: base.input.asOfMs, approvalHours: 24, loadSources: async () => wb.sources, readSnapshot: async (scope, week) => (scope === 'role:boss' && week.join('|') === sealedR.period.current.join('|') ? clone(doc) : null), reportBad: async () => {} });
    const sa = await rs(ADMIN), sb = await rs(BOSS);
    ok(sa.ready === true && sa.badN === 3 && (sa.badRows || []).length === 3, '上周封存份：运维也看到现在的 3 张坏单');
    ok(sb.ready === true && sb.badN === 3 && sb.badRows === undefined && !CODES.test(JSON.stringify(sb)), '上周封存份：公司领导只见张数');
    ok(!/BAD-DATE|badN|badRows/.test(JSON.stringify(doc)), '封存快照里没有坏单字段');
  }
  // ---------- 页面 ----------
  const pageFor = (role, rep) => {
    const me = { role, status: 'active', orgUnit: '公司领导' };
    const nav = [];
    const pg = mkPage('pages/report/index.js', { call: async (a) => (a === 'qWeeklyReport' ? rep : { ok: false }), alert: () => {}, askNotice: async () => true, me, fetchMe: async () => me });
    globalThis.wx.navigateTo = o => { nav.push(o && o.url); };
    return { pg, nav };
  };
  for (const [role, rep, tag] of [['admin', ra, '运维'], ['boss', rb, '公司领导']]) {
    const { pg, nav } = pageFor(role, clone(rep));
    pg.data.kind = 'week'; pg.load(); await new Promise(r => setTimeout(r, 60));
    const d = pg.data;
    if (role === 'admin') {
      ok(d.badN === 3 && d.badOps === true && d.badRows.length === 3, tag + '页：条 3 张、可点开、半屏 3 行');
      const r3 = d.badRows.filter(x => x.code === 'RK-0912-3')[0] || {};
      ok(r3.date === '09-12' && r3.tons === '−4.200' && r3.why === '负数未指回原单', tag + '页：RK-0912-3 一行 09-12／−4.200／负数未指回原单（实得 ' + [r3.date, r3.tons, r3.why].join('／') + '）');
      ok((d.badRows.filter(x => x.code === 'NOITEM')[0] || {}).tons === '—' && (d.badRows.filter(x => x.code === 'BAD-DATE')[0] || {}).tons === '0.000', tag + '页：没有明细的吨显示「—」，0 吨显示 0.000');
      pg.badOpen(); ok(pg.data.badShow === true, tag + '页：点条打开半屏');
      pg.badGo({ currentTarget: { dataset: { id: 'bad3' } } });
      ok(nav.some(u => /pages\/detail\/index\?id=bad3/.test(u || '')) && pg.data.badShow === false, tag + '页：点行进该单详情（?id=bad3），半屏收起（实得 ' + nav.join('|') + '）');
    } else {
      ok(d.badN === 3 && d.badOps === false && d.badRows.length === 0, tag + '页：只有条与张数 3，没有逐单、不可点开');
      pg.badOpen(); ok(pg.data.badShow === false, tag + '页：点条不开半屏');
    }
  }
  { const { pg } = pageFor('admin', clone(rc)); pg.data.kind = 'week'; pg.load(); await new Promise(r => setTimeout(r, 60)); ok(pg.data.badN === 0 && pg.data.badOps === false, '没有坏单：页面 badN 0，条不出'); }
  // ---------- 模板与样式 ----------
  const wxml = rd('miniprogram/pages/report/index.wxml'), wxss = rd('miniprogram/pages/report/index.wxss');
  const noCm = wxml.replace(/<!--[\s\S]*?-->/g, '');
  const stampAt = noCm.indexOf('v.stamps.cmp'), barAt = noCm.indexOf('class="badbar'), conAt = noCm.indexOf('class="card con"');
  ok(stampAt > 0 && barAt > stampAt && barAt < conAt, '条在印记行之后、本期结论之前');
  ok(/class="badbar[^"]*"[^>]*wx:if="\{\{badN > 0\}\}"/.test(noCm) || /wx:if="\{\{badN > 0\}\}"[^>]*bindtap="badOpen"/.test(noCm), '条以 badN > 0 为前提');
  ok(/<text class="bgo" wx:if="\{\{badOps\}\}"><text class="zf"><\/text><\/text>/.test(noCm), '「›」只给运维');
  ok(/title="没算进来的 \{\{badRows\.length\}\} 张单"/.test(noCm) && /bindtap="badGo"/.test(noCm) && /<text class="bk1">\{\{item\.code\}\}/.test(noCm), '半屏标题「没算进来的 N 张单」，一单一行、点行 badGo');
  ok(['单号', '日期', '吨', '问题'].every(w => noCm.indexOf('>' + w + '<') > 0), '列头：单号／日期／吨／问题');
  const barBlock = (noCm.match(/<view class="badbar[\s\S]*?<\/view>\s*(?=\n)/) || [''])[0];
  ok(barBlock && barBlock.indexOf('·') < 0, '条里没有点号串');
  ok(/\.badbar::before\{[^}]*linear-gradient\(165deg,rgba\(214,170,84/.test(wxss) && /\.badbar::before\{[^}]*backdrop-filter:blur\(24px\)/.test(wxss), '琥珀玻璃：渐变染色＋模糊');
  ok(/\.lite \.badbar::before\{[^}]*backdrop-filter:none[^}]*box-shadow:none/.test(wxss) && /\.lite \.bdot\{[^}]*box-shadow:none/.test(wxss), '.lite：实底、无模糊、无阴影、点无光');
  const rowSrc = rd('cloudfunctions/api/weeklyseal.js');
  ok(!/badRows/.test((rowSrc.match(/async function sealLastFullWeek[\s\S]*?\nmodule\.exports/) || [''])[0]), '封存函数里不碰逐单字段');
  console.log(bad ? '\n❌ d2261 ' + bad + ' 处不对' : '\n✅ d2261 全过');
  process.exitCode = bad ? 1 : 0;
}

const MUTS = [
  ['服务端不给张数', 'cloudfunctions/api/weeklyreport.js', 'r.badN = bad.length;', ''],
  ['非运维也给逐单', 'cloudfunctions/api/weeklyreport.js', "if (actor && actor.role === 'admin') r.badRows = badRows;", 'r.badRows = badRows;'],
  ['封存周不带张数', 'cloudfunctions/api/weeklyreport.js', 'out.badOrders = sw.badRows.map(x => x.code); out.badRows = sw.badRows;', ''],
  ['负数问题文字', 'cloudfunctions/api/weeklyreport.js', "NEG_QTY: '负数未指回原单'", "NEG_QTY: '来源数据有误'"],
  ['先进先出点名的单不记原因', 'cloudfunctions/api/weeklyreport.js', "if (is) badWhy.set(o, BAD_WHY[is.code] || '来源数据有误');", ''],
  ['先进先出点名的坏单不隔开', 'cloudfunctions/api/weeklyreport.js', 'round < 3 && R.issues.length; round++', 'round < 3 && R.ready !== false && R.issues.length; round++'],
  ['页面非运维也可点开', 'miniprogram/pages/report/index.js', 'patch.badOps = bRows.length > 0;', 'patch.badOps = patch.badN > 0;'],
  ['点行不进详情', 'miniprogram/pages/report/index.js', "'/pages/detail/index?id=' + id + '&from=report'", "'/pages/report/index'"],
  ['吨不带减号', 'miniprogram/pages/report/index.js', "(x.tons < 0 ? MINUS : '')", "''"],
  ['›给所有人', 'miniprogram/pages/report/index.wxml', '<text class="bgo" wx:if="{{badOps}}">', '<text class="bgo">'],
  ['无坏单也出条', 'miniprogram/pages/report/index.wxml', 'wx:if="{{badN > 0}}"', 'wx:if="{{true}}"'],
  ['.lite 带模糊', 'miniprogram/pages/report/index.wxss', '.lite .badbar::before{left:-1rpx;right:-1rpx;top:7rpx;bottom:7rpx;background:#FAFAF8;-webkit-backdrop-filter:none;backdrop-filter:none;', '.lite .badbar::before{left:-1rpx;right:-1rpx;top:7rpx;bottom:7rpx;background:#FAFAF8;backdrop-filter:blur(24px);']
];

(async () => {
  await main();
  if (MUT || bad) return;
  let red = 0;
  for (const [name, file, from, to] of MUTS) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2261_MUT: JSON.stringify({ list: [{ file, from, to }] }) }), encoding: 'utf8' });
    const isRed = r.status !== 0 && r.status !== 3;
    if (isRed) red++;
    log0('  ' + (isRed ? '✅' : '❌') + ' 反证 ' + name + '：撤掉修复后' + (isRed ? '变红' : (r.status === 3 ? '锚点没找到' : '仍然通过')));
  }
  log0(red === MUTS.length ? '✅ d2261 反证 ' + red + '/' + MUTS.length + ' 全红' : '❌ d2261 反证只红了 ' + red + '/' + MUTS.length);
  if (red !== MUTS.length) process.exitCode = 1;
})();
