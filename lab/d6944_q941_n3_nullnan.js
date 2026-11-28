// -*- coding: utf-8 -*-
// d6944 · 问941 遗留：n3 遇 null／NaN／空出 0
// 通则：显示格（表里的行值、合计行）没数空着；参与运算（加减乘、reduce、Math.min、.toFixed）的点改用 n3v（没数按 0），空串不进运算。
// 覆盖文件：export/index.js、dailyExportMail 的 exportCore／arrivalList／pickupList（n3 显示格）、kpi（n3 统计数值，保持数值）。
// 反证：脚本内用文本替换把新写法改回旧写法（或把运算点改回 n3），同一组断言必须变红。
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
const { stub, ROOT } = require('./load');
let bad = 0, N = 0;
const ok = (c, m) => { N++; console.log((c ? '  通过 ' : '  失败 ') + m); if (!c) bad++; };
const CF = f => path.join(ROOT, 'cloudfunctions', f);
const FILES = { 'export/index.js': CF('export/index.js'), 'exportCore.js': CF('dailyExportMail/exportCore.js'), 'arrivalList.js': CF('dailyExportMail/arrivalList.js'), 'pickupList.js': CF('dailyExportMail/pickupList.js'), 'kpi.js': CF('dailyExportMail/kpi.js') };

function loadT(file, names, xform) {
  let text = fs.readFileSync(file, 'utf8');
  if (xform) text = xform(text);
  const src = text + '\n;module.exports.__T = {' + names.map(n => n + ': (typeof ' + n + " !== 'undefined' ? " + n + ' : null)').join(', ') + '};';
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
  const req = id => (id === 'wx-server-sdk' ? stub : (id === 'jszip' || id === 'nodemailer') ? {} : m.require(id));
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports.__T;
}
const OLD_DISP = "function n3(v) { return Number(Number(v || 0).toFixed(3)); }";
// 显示格 n3 的全部判据：没数 → ''，有数 → 三位
function dispOK(n3) {
  return [null, undefined, '', NaN, 'abc'].every(v => n3(v) === '') && n3(1.23456) === 1.235 && n3(0) === 0 && n3('2.5') === 2.5 && n3(Infinity) === '';
}
// 运算用 n3v 的判据：没数按 0、数值照三位
function calcOK(f) {
  return [null, undefined, '', NaN, 'abc'].every(v => f(v) === 0) && f(1.23456) === 1.235 && f(-2.0004) === -2;
}
// 运算点判据（finReconSplit 直发行 + 空吨数）：得到数值、没有字符串拼接和 NaN
function splitOK(T) {
  const order = { _id: 'o1', code: 'XS-1', mode: 'direct', date: '2026-11-01', items: [{ spec: 'Φ20×12000', weight: null, salePrice: 3000 }] };
  const rows = [{ weight: null, base: 3000 }];
  let out;
  try { out = T.finReconSplit(order, rows, [], []); } catch (e) { return false; }
  return out.length === 1 && out.every(r => typeof r.weight === 'number' && isFinite(r.weight) && typeof r.amtTax === 'number' && isFinite(r.amtTax) && typeof r.tax === 'number' && isFinite(r.tax));
}
// 销售结算单头：合计吨为数值不是 NaN／拼串
function billOK(T) {
  const order = { _id: 'o2', code: 'XS-2', mode: 'out', date: '2026-11-01', items: [{ spec: 'Φ20×12000', weight: null, salePrice: 3000 }, { spec: 'Φ25×12000', weight: 'abc', salePrice: 3000 }, { spec: 'Φ25×12000', weight: 2.5, salePrice: 3000 }] };
  let h;
  try { h = T.saleBillHead(order); } catch (e) { return false; }
  return h.rows.every(r => typeof r.weight === 'number' && isFinite(r.weight) && typeof r.amtTax === 'number' && isFinite(r.amtTax)) && h.totW === 2.5 && typeof h.totTax === 'number' && isFinite(h.totTax);
}
// 提货／到货单合计行：全 null 不出 0.000（合计格为 ''）——走各自 build 太重，直接钉合计逻辑：n3 全空和 → 见下面静态断言

const NAMES = ['n3', 'n3v', 'finReconSplit', 'saleBillHead', 'sheetSaleBill', 'sheetJtOutbill'];
const T = {};
for (const k of Object.keys(FILES)) T[k] = loadT(FILES[k], NAMES);

console.log('\n【d6944】问941 n3 遇 null／NaN／空');
console.log('① 显示格 n3：没数空着（各文件）');
for (const k of ['export/index.js', 'exportCore.js', 'arrivalList.js', 'pickupList.js']) {
  ok(dispOK(T[k].n3), k + ' n3(null/undefined/\'\'/NaN/\'abc\')＝空串、n3(1.23456)=1.235、n3(0)=0');
}
console.log('\n② 运算用 n3v：没数按 0');
for (const k of ['export/index.js', 'exportCore.js']) ok(calcOK(T[k].n3v), k + ' n3v 没数=0、有数三位');
const K = loadT(FILES['kpi.js'], ['n3']);
ok(K.n3 && [null, undefined, '', NaN, 'abc', Infinity].every(v => K.n3(v) === 0) && K.n3(1.23456) === 1.235, 'kpi.js n3 保持数值：null/undefined/\'\'/NaN/\'abc\'/Infinity 一律 0（不出空串、不出 NaN），1.23456=1.235');

console.log('\n③ 运算点用空值输入仍得到数值');
for (const k of ['export/index.js', 'exportCore.js']) {
  ok(splitOK(T[k]), k + ' finReconSplit 吨数为 null：weight／amtTax／tax 全是有限数值');
  ok(billOK(T[k]), k + ' saleBillHead 吨数含 null／\'abc\'：行与合计吨为数值，合计 2.5');
}
// sheetSaleBill 合计公式缓存值是数
for (const k of ['export/index.js', 'exportCore.js']) {
  let ws = null; try { ws = T[k].sheetSaleBill({ _id: 'o3', code: 'XS-3', mode: 'out', date: '2026-11-01', items: [{ spec: 'Φ20×12000', weight: null, salePrice: 3000 }] }); } catch (e) { ws = null; }
  const vs = ws ? Object.keys(ws).filter(a => /^[FMNP]\d+$/.test(a) && ws[a] && ws[a].f).map(a => ws[a].v) : [];
  ok(!!ws && vs.length > 0 && vs.every(v => typeof v === 'number' && isFinite(v)), k + ' sheetSaleBill 吨数 null：合计公式格缓存值都是有限数值');
}

console.log('\n④ 合计行遇全 null 不出 0.000（显示格走 n3）');
for (const k of ['export/index.js', 'exportCore.js', 'arrivalList.js', 'pickupList.js']) {
  const f = T[k].n3;
  const tot = [null, undefined, '', NaN].reduce((a, v) => a + (f(v) === '' ? 0 : 1), 0);
  ok(tot === 0 && f(null) !== 0 && f(null) !== '0.000', k + ' 全空合计格为空串，不是 0／0.000');
}

console.log('\n⑤ 静态：运算点不再用 n3、旧写法清零');
const txt = k => fs.readFileSync(FILES[k], 'utf8');
for (const k of ['exportCore.js', 'arrivalList.js', 'pickupList.js']) ok(txt(k).indexOf(OLD_DISP) < 0, k + ' 不再有旧写法 Number(Number(v || 0).toFixed(3))');
ok(txt('kpi.js').indexOf('Math.round(Number(x || 0) * 1000)') < 0, 'kpi.js 不再有 Number(x || 0) 旧写法');
for (const k of ['export/index.js', 'exportCore.js']) {
  const s = txt(k);
  ok(/n3\(Math\.min\(/.test(s) === false && /n3\(\s*s\.w\s*-/.test(s) === false && /n3\(need\s*-/.test(s) === false, k + ' Math.min／减法运算点不再用 n3');
  ok(/n3\(it\.weight\), p = n2\(it\.salePrice\)/.test(s) === false && /w: n3\(it\.weight\), p:/.test(s) === false && /const wt = n3\(w\)/.test(s) === false, k + ' 销售单行 w／wt 不再用 n3');
}
ok(txt('export/index.js').indexOf('n3(salePendMilli / 1000).toFixed(3)') < 0, 'export/index.js 待核旁注 .toFixed 不再对 n3 结果调用');
ok(/over\[X\.key\] = n3v\(/.test(txt('export/index.js')) && /pend\[X\.key\] = n3v\(/.test(txt('export/index.js')), 'export/index.js over／pend 累加用 n3v');

console.log('\n⑥ 变异反证（文本替换改回旧写法，同一断言必须变红）');
const mutDisp = t => t.replace(/function n3\(v\) \{[^\n]*\n/, OLD_DISP + '\n');
for (const k of ['export/index.js', 'exportCore.js', 'arrivalList.js', 'pickupList.js']) {
  const M = loadT(FILES[k], ['n3'], mutDisp);
  ok(!dispOK(M.n3), '反证 ' + k + '：n3 改回旧写法 → 显示格断言变红');
}
const mutKpi = t => t.replace(/function n3\(x\) \{[^\n]*\n/, 'function n3(x) { return Math.round(Number(x || 0) * 1000) / 1000; }\n');
const MK = loadT(FILES['kpi.js'], ['n3'], mutKpi);
ok(!([ 'abc', Infinity ].every(v => MK.n3(v) === 0)), '反证 kpi.js：改回旧写法 → \'abc\'／Infinity 不再得 0');
for (const k of ['export/index.js', 'exportCore.js']) {
  // 运算点改回 n3：n3v 的定义换成 n3 的语义（没数→空串）
  const M = loadT(FILES[k], NAMES, t => t.replace(/function n3v\(v\) \{[^\n]*\n/, "function n3v(v) { const x = Number(v); return (v === null || v === undefined || v === '' || !isFinite(x)) ? '' : Number(x.toFixed(3)); }\n"));
  ok(!(calcOK(M.n3v) && splitOK(M) && billOK(M)), '反证 ' + k + '：运算点改回空串口径 → 运算断言变红');
}
console.log('\n⑦ 销售结算单行没数：显示格空着，合计照旧按 0 算（只加显示字段 weightShow／showW，不改合计口径）');
const NULLROW_ORDER = () => ({ _id: 'o7', code: 'XS-7', mode: 'out', date: '2026-11-01', items: [{ spec: 'Φ20×12000', weight: null, salePrice: 3000 }, { spec: 'Φ25×12000', weight: 1.5, salePrice: 3000 }] });
// 返回各出口的判据：行数据（PDF 同源）、Excel 销售结算单、建投出库单
function nullRowChecks(M) {
  const r = {};
  try {
    const h = M.saleBillHead(NULLROW_ORDER());
    r.rowShow = h.rows[0].weightShow === '' && h.rows[1].weightShow === 1.5;
    r.rowCalc = h.rows[0].weight === 0 && h.rows[1].weight === 1.5 && h.totW === 1.5 && h.totTax === 4500 && h.rows[0].amtTax === 0;
  } catch (e) { r.rowShow = r.rowCalc = false; }
  try {
    const ws = M.sheetSaleBill(NULLROW_ORDER());
    r.xlsShow = ws.F6 && ws.F6.v === '' && ws.F7 && ws.F7.v === 1.5;
    r.xlsTot = ws.F11 && ws.F11.f && ws.F11.v === 1.5 && ws.M11 && ws.M11.v === 4500;
  } catch (e) { r.xlsShow = r.xlsTot = false; }
  try {
    const ws = M.sheetJtOutbill(NULLROW_ORDER(), '测试');
    const g = Object.keys(ws).filter(a => /^G\d+$/.test(a));
    const first = ws.G6, second = ws.G7;
    r.jtShow = !!first && first.v === '' && !!second && second.v === 1.5;
    r.jtTot = g.some(a => ws[a] && ws[a].f && ws[a].v === 1.5) && !g.some(a => ws[a] && ws[a].f && ws[a].v !== 1.5);
  } catch (e) { r.jtShow = r.jtTot = false; }
  return r;
}
for (const k of ['export/index.js', 'exportCore.js']) {
  const r = nullRowChecks(T[k]);
  ok(r.rowShow, k + ' saleBillHead 行：没数行 weightShow＝空串，有数行 1.5');
  ok(r.rowCalc, k + ' saleBillHead 运算：没数行 weight 仍是 0、合计吨 1.5、含税金额合计 4500 不变');
  ok(r.xlsShow, k + ' Excel 销售结算单「数量」格：没数行空串、有数行 1.5');
  ok(r.xlsTot, k + ' Excel 销售结算单合计：吨数合计 1.5、金额合计 4500 不变');
  ok(r.jtShow, k + ' 建投格式出库单「数量」格：没数行空串、有数行 1.5');
  ok(r.jtTot, k + ' 建投格式出库单合计吨数 1.5');
  const s = txt(k);
  ok(/weightShow: n3\(it\.weight\)/.test(s) && /showW: n3\(it\.weight\)/.test(s) && /w: n3v\(it\.weight\)/.test(s), k + ' 静态：显示字段用 n3，运算字段 w／weight 仍用 n3v');
}
// 变异反证：显示字段改回运算口径，同一组断言必须变红
const mutShow = t => t.replace('weightShow: n3(it.weight)', 'weightShow: w').replace('showW: n3(it.weight)', 'showW: n3v(it.weight)');
for (const k of ['export/index.js', 'exportCore.js']) {
  const M = loadT(FILES[k], NAMES, mutShow);
  const r = nullRowChecks(M);
  ok(!r.rowShow && !r.xlsShow && !r.jtShow, '反证 ' + k + '：显示字段改回 weight／n3v → 行、Excel、建投出库单三处显示断言全变红');
}

console.log('\n共 ' + N + ' 项，失败 ' + bad);
process.exit(bad ? 1 : 0);
