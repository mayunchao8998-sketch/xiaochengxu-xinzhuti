// -*- coding: utf-8 -*-
// 问094-11：领导周报页元金额一律两位小数加千分位；「按规格」六列不粘连不折行；「谁卖的」名字不折行。
// 渲染取真实排版：数字右界<下一列左界且列间距≥16rpx，名字单行；并带撤修反证（旧样式、旧格式下同一检查必须红）。
const assert = require('assert'), fs = require('fs'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.resolve(__dirname, '..');
process.chdir(__dirname);
const log = console.log; console.log = () => {};
const base = require('./d600_weeklyreport_math.js');
const { mkPage } = require('./mpload.js');
const W = require(ROOT + '/cloudfunctions/api/weeklyreport');
const { pageHtml } = require('./e5b_expand.js');
const { prep } = require('./d2433_render_lib.js');
const { launch } = require('./cdp_lib');
console.log = log;
let n = 0; const ok = (c, m) => { assert(c, m); n++; log('  ✅ ' + m); };
const MONEY2 = /^[−+]?\d{1,3}(,\d{3})*\.\d{2}$/;
const mkSources = () => {
  const s = JSON.parse(JSON.stringify(base.input.sources));
  // 问1081-26：夹具换现行单位（问1085 只剩集采、本部、贸易分公司）。这是公司级自营周报，只数自营单（无 stockOwner），所以两单都记贸易分公司；
  //   现行取数还要 wxStatus:'done' 才算数（同 d600 底稿），原先缺这一项，两单被丢，结论句金额对不上。
  s.orders.rows.push({ _id: 'oe', code: 'OUT-E', mode: 'out', wxStatus: 'done', date: '2026-10-02', orgUnit: '贸易分公司', items: [{ spec: 'Φ16×9000', weight: 3, saleAmount: 10000 }] });
  s.orders.rows.push({ _id: 'oh', code: 'OUT-H', mode: 'out', wxStatus: 'done', date: '2026-10-02', orgUnit: '贸易分公司', items: [{ spec: 'Φ16×9000', weight: 7, saleAmount: 77777 }] });
  return s;
};
const deps = { today: '2026-10-03', asOfMs: Date.parse('2026-10-03T08:00:00Z'), readSnapshot: async () => null, loadSources: async () => mkSources() };
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 10; i++) await tick(); };
async function open(me, reply) {
  wx._store = { user_role: me.role };
  wx.getDeviceInfo = () => ({ benchmarkLevel: 50 });
  const P = mkPage('pages/report/index.js', { me, fetchMe: async () => me, call: (a) => {
    if (a === 'qWeeklyReport') return Promise.resolve(JSON.parse(JSON.stringify(reply)));
    if (a === 'qTrace') return Promise.resolve({ people: [], pending: [] });
    return Promise.resolve(null);
  } });
  P.onLoad({}); await settle(); return P;
}
// 问1081-26：问965 E 起「谁卖的」并进同一套 .tbl／.tr 三列表（原 .mr .mn 已不存在），名字取最后一张表每行首格（含表头「业务经理」）
// 排版检查：取「按规格」每行各格与「谁卖的」每行名字的真实位置
const MEASURE = `JSON.stringify((function(){
  var rows=[].slice.call(document.querySelectorAll('.tbl .tr')).map(function(tr){
    var cs=[].slice.call(tr.children).map(function(c){var r=c.getBoundingClientRect();return {t:c.textContent.trim(),l:r.left,r:r.right,h:r.height,sw:c.scrollWidth,cw:c.clientWidth};});
    var tb=tr.getBoundingClientRect(); return {cs:cs,left:tb.left,right:tb.right};});
  var mg=[].slice.call((function(){var t=document.querySelectorAll('.tbl');return t.length?t[t.length-1].querySelectorAll('.tr .c0'):[];})()).map(function(e){var r=e.getBoundingClientRect();var lh=parseFloat(getComputedStyle(e).lineHeight)||parseFloat(getComputedStyle(e).fontSize)*1.5;return {t:e.textContent.trim(),h:r.height,lh:lh,sw:e.scrollWidth,cw:e.clientWidth};});
  var tx=function(sel){var e=document.querySelector(sel);return e?e.textContent.trim():null;};
  return {rows:rows,mg:mg,after:tx('.lr .lv'),con:tx('.con')};})())`;
function judge(m, gapMin) {
  const bad = [];
  m.rows.forEach((row, i) => {
    row.cs.forEach((c, j) => {
      if (c.sw > c.cw + 1) bad.push('行' + i + '格' + j + ' 内容溢出 ' + c.t);
      if (c.r > row.right + 0.5 || c.l < row.left - 0.5) bad.push('行' + i + '格' + j + ' 出了表格');
      if (j > 0 && row.cs[j - 1].r + gapMin > c.l + 0.01) bad.push('行' + i + ' 第' + (j - 1) + '、' + j + '列间距不足 ' + (c.l - row.cs[j - 1].r).toFixed(1) + ' ' + row.cs[j - 1].t + '|' + c.t);
    });
    if (i > 0) { const c0 = row.cs[0]; if (c0.h > 44) bad.push('规格名折行 ' + c0.t); }
  });
  m.mg.forEach(x => { if (x.h > x.lh * 1.3 || x.sw > x.cw + 1) bad.push('谁卖的名字折行 ' + x.t); });
  return bad;
}
(async () => {
  const BOSS = { _id: 'u1', role: 'boss', status: 'active', orgUnit: '公司领导' };
  const rB = await W.serve({ role: 'boss', status: 'active', orgUnit: '公司领导' }, { period: { kind: 'week' } }, deps);
  const pB = await open(BOSS, rB);
  const d = pB.data, v = d.v;
  // 一、数据层格式
  const sp = v.specs;
  ok(sp && sp.rows.length >= 1, '取到按规格行');
  [sp.rows[0], sp.tot].forEach((r, i) => ['price', 'cost', 'gpt', 'gross'].forEach(k => ok(MONEY2.test(r[k]), (i ? '合计' : '规格') + '行 ' + k + ' = ' + r[k] + ' 为两位小数加千分位')));
  ok(MONEY2.test(v.after.v), '扣资金成本后收益 = ' + v.after.v + ' 两位小数加千分位');
  const con = d.con || (v.con) || null;
  const sayTxt = JSON.stringify(d);
  // 问1081-26：问810 起结论句改两行「比上周同期」＋「多 X 万元」，差额按万元三位小数（口径：万元 3 位）；62,777 元＝6.278 万元，旧的「比上周多 62,777.00 元」写法已不存在，期望值改成现行写法并钉死三位
  ok(/多 6\.278 万元/.test(sayTxt), '结论句金额「多 6.278 万元」万元三位小数');
  ok(!/比上周多 [\d,]+\.\d{2} 元/.test(sayTxt), '结论句不再是旧的「比上周多 X.XX 元」写法');
  ok(!/[多少] [\d,]+ 元/.test(sayTxt), '结论句里不残留整元写法');
  v.managers.forEach(m => ok(MONEY2.test(m.gross), '谁卖的毛利 ' + m.gross + ' 两位小数'));
  // 二、渲染排版
  const SAY = require(ROOT + '/miniprogram/pages/report/weeklysay.js');
  const sRep = JSON.parse(JSON.stringify(rB));
  const sc = SAY.conclusion(sRep, m => (m / 1000).toFixed(3));
  ok(sc && sc.amt === '6.278 万元', '服务端回包经 weeklysay 的 amt = ' + (sc && sc.amt) + '（万元三位小数）');
  const html0 = prep(pageHtml('pages/report/index', JSON.parse(JSON.stringify(d)), true).replace(/<div class="alert"[^>]*><div class="adot"[^>]*><\/div><span[^>]*>示例文字<\/span><\/div>/g, ''), 750);
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'd3707-'));
  const b = await launch();
  const run = async (html, tag) => {
    const f = path.join(tmp, tag + '.html'); fs.writeFileSync(f, html);
    const pg = await b.page(750, 3000); await pg.load(f); const m = JSON.parse(await pg.eval(MEASURE)); await pg.close(); return m;
  };
  try {
    const m = await run(html0, 'new');
    const bad = judge(m, 16);
    ok(bad.length === 0, '新样式：五列不粘连（列间距≥16rpx）、不溢出、规格名与业务经理不折行' + (bad.length ? ' ' + bad.join(' ; ') : ''));
    // 问583：问567（用户原话「不要均价」，391ae26ce 删均售价列、cb2df527a 五列重排）后为五列；每一行（表头、规格行、合计行）都须恰好五列（原只看第二行，现逐行钉）
    ok(m.rows.length >= 3 && m.rows.every(r => r.cs.length === 4), '检查确实覆盖了表头、规格行、合计行的四格（问965 E 起三列加末列›）（各行列数 ' + m.rows.map(r => r.cs.length).join('／') + '）');
    ok(m.mg.length >= 2 && m.mg.some(x => x.t === '业务经理'), '检查覆盖了「业务经理」一行');
    // 问584-①5：问567「五列一屏放下」——每一行都在 750 画布减页边 32×2 的屏内（左 ≥ 32、右 ≤ 718），不靠横滑
    const outScr = mm => mm.rows.filter(r => r.left < 32 - 0.5 || r.right > 718 + 0.5).map(r => r.left.toFixed(0) + '～' + r.right.toFixed(0));
    ok(outScr(m).length === 0, '五列整行落在一屏内（32～718）' + (outScr(m).length ? '：出屏 ' + outScr(m).join('，') : ''));
    // 问584-①5：长数也放得下——最长规格名 Φ28×12米、百万以内负毛利、四位每吨成本、三位吨数（更长的上限交审核裁，见问584 回信）
    const dx = JSON.parse(JSON.stringify(d));
    dx.v.specs.rows.concat([dx.v.specs.tot]).forEach(r => { r.tons = '999.999'; r.cost = '9,999.99'; r.gpt = '-999.99'; r.gross = '-999,999.99'; });
    dx.v.specs.rows[0].name = 'Φ28×12米';
    const mx = await run(prep(pageHtml('pages/report/index', dx, true).replace(/<div class="alert"[^>]*><div class="adot"[^>]*><\/div><span[^>]*>示例文字<\/span><\/div>/g, ''), 750), 'max');
    const bx = judge(mx, 16).concat(outScr(mx).map(x => '出屏 ' + x));
    ok(bx.length === 0 && mx.rows.length >= 3, '长数（Φ28×12米、999.999、9,999.99、-999.99、-999,999.99）五列不溢出、不粘连、不出屏' + (bx.length ? ' ' + bx.join(' ; ') : ''));
    // 撤修反证：旧样式必须红
    let old = html0;
    const rep = (a, b2) => { assert(old.includes(a), '反证替换点不在：' + a); old = old.replace(a, b2); };
    // 2026-10-25 合入问112/113：字号地板 24rpx 落地后，规格表名列去 min-width／margin-right、行内边距 0 才放得下六列，反证替换点跟着改（判定不变）
    // 2026-10-25 周报排版修（规格表固定六列网格、谁卖的固定列网格）：反证改回旧式弹性布局，替换点跟着改（判定不变，旧式仍须报红）
    // 问583：问567 五列重排（cb2df527a）＋行宽更正 856，反证替换点跟着改（判定不变，旧式仍须报红）
    // 问584-①5：一屏放下改宽（136／104／104／104／152＋行内边 8＝680），反证替换点跟着改（判定不变，旧式仍须报红）
    // 问1081-26：问965 E 起表头＋三列＋末列›（.tr 网格 minmax(0,1fr) 176／200／32、行距 16），反证替换点跟着改（判定不变，旧式仍须报红）：
    //   改回弹性布局、列间距 0、名列定宽 40 可折行、数列靠左不右对齐
    rep('display:grid;grid-template-columns:minmax(0,1fr) 176px 200px 32px;column-gap:16px;align-items:center;', 'display:flex;column-gap:0;align-items:center;');
    rep('.c0{min-width:0;margin-right:0;text-align:left;box-sizing:border-box;white-space:nowrap;', '.c0{width:40px;white-space:normal;');
    rep('.c{min-width:0;margin-left:0;padding-left:0;box-sizing:border-box;text-align:right;white-space:nowrap;', '.c{flex:1;min-width:0;text-align:left;');
    const mo = await run(old.replace(/>(\d{1,3}(,\d{3})*)\.00</g, '>$1<'), 'old');
    const bo = judge(mo, 16);
    ok(bo.length > 0, '撤修反证：旧样式（104rpx 名列、无列间距、17% 名列）同一检查报红，共 ' + bo.length + ' 条，如「' + bo[0] + '」');
    ok(bo.some(x => /间距不足|溢出/.test(x)) && bo.some(x => /折行/.test(x)), '撤修反证：旧样式既有数字粘连又有折行');
    // 问584-①5 反证：退回问583 的 856 宽（要横滑，现以 .tr 宽 856 复现）必须报出屏
    const o856 = html0.replace('column-gap:16px;align-items:center;padding:24px 32px;width:100%;', 'column-gap:16px;align-items:center;padding:24px 32px;width:856px;');
    ok(o856 !== html0 && outScr(await run(o856, 'w856')).length > 0, '撤修反证：退回 856 宽，同一检查报出屏');
  } finally { await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  // 反证：旧整元格式在 MONEY2 下必红
  ok(!MONEY2.test('2,093') && !MONEY2.test('62,530') && !MONEY2.test('+55,777'), '撤修反证：旧整元写法（2,093／62,530）不满足两位小数检查');
  log('d3707 通过 ' + n + ' 项');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
