// -*- coding: utf-8 -*-
// d7402 · 问1004-86 余项：d7354 没覆盖的 dailyExportMail 里 finReconRows 镜像（cloudfunctions/dailyExportMail/exportCore.js:1202 finReconRows、:1647 finrecon 分支、:1545 exports.main）
//   性质：exportCore.exports.main 是 export 的镜像，但 dailyExportMail 的云函数入口是 index.js（定时触发、拒 OPENID），exportCore.main 没有对外入口，线上走不到；本演练钉三件事：
//   A 镜像本体：finReconRows～sheetJtOutbill 前一段与 export 逐字一致（比 d39 多一道：两份都要有 finReconSplit 且长度够）；
//   B 行为一致：运维身份导三张单，镜像与 export 产出的 xlsx 内容逐格相同、各只含本单所属账本哨兵（自营／集采／本部各一）；客户、未登录在镜像里也全拒（与 export 同）；
//   C 入口不通：index.js 对外导出的函数里没有 exportCore.main（镜像不能被接成入口）；index.js 只按名取 exportCore 的三个 build 函数。
//   问1004-127（选「补同源隔离」的取严做法）：镜像 main 加一道收窄闸，只放运维和 orgUnit 恰为「公司领导」的 boss，比 export 更窄，闻喜库岗等十个身份在镜像里全拒；原「疑似」项改为硬断言 B（放行数必须 0）
//   反证（D7402_MUT，只在 lab 内改读入的源码文本，不落盘）：M1＝镜像 finReconRows 少取出库批（A、B 转红）；M2＝镜像去掉客户账号拒（连同收窄闸一起去，B 客户转红）；M3＝index.js 把 exportCore.main 对外导出（C 转红）；M4＝镜像 finReconSplit 里「待核」改字（A 转红）；M5＝去掉镜像的收窄闸（B 硬断言转红）
//   现状＝现绿（12 项）；反证结果：M1 转红 1（A）、M2 转红 1（B 客户）、M3 转红 1（C 静态）、M4 转红 3（A＋B 两单）；疑似 21 项（镜像无 export 的隔离四道，打印不计）
//   没验到：镜像上线后真实调用（线上走不到）；xlsx 冻结窗格（归 d7374）
'use strict';
const MUT = Number(process.env.D7402_MUT || 0);
const MC = 'cloudfunctions/dailyExportMail/exportCore.js', MI = 'cloudfunctions/dailyExportMail/index.js';
const M1 = [MC, ".concat(await fetchByMode('2000-01-01', end, 'out'))", ""];
const M2 = [MC, "if (_u.data[0].role === 'guest') {", "if (false) {"];
const M3 = [MI, "exports._t = Object.assign(exports._t || {}, { cutoffOf: cutoffOf });", "exports._t = Object.assign(exports._t || {}, { cutoffOf: cutoffOf });\nexports.exportMain = require('./exportCore.js').main;"];
const M4 = [MC, "待核", "待查"];
const M5 = [MC, "if (!(_u.data[0].role === 'admin' || (_u.data[0].role === 'boss' && _u.data[0].orgUnit === require('./orgunits.js').TOP_UNIT))) return { ok: false, msg: '无权限或不存在' };", ""];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [M1], 2: [M2, M5], 3: [M3], 4: [M4], 5: [M5] }, MUT);   // M2 要同时去掉收窄闸（闸也拒客户），否则客户拒被闸兜住、反证失去牙齿
const fs = require('fs'), path = require('path'), Module = require('module');
const _load = Module._load;
Module._load = function (req) { if (req === 'nodemailer') return { createTransport: () => ({ sendMail: async () => ({}) }) }; if (req === 'jszip') return function () {}; return _load.apply(this, arguments); };
const { L, S, as, J, H, NM, seed, seen, xlsxStr, ok, finish } = C;
const SDK = require('wx-server-sdk');
const api = L.load('cloudfunctions/api/index.js'), ex = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean) });
const mi = L.load(MC), idx = L.load(MI);
SDK.__interCall({ api, export: ex });
const rd = p => { const f = path.join(__dirname, '..', p); return fs.readFileSync(f, 'utf8'); };   // 走钩子，反证生效
const ORD = [['oZZS', ''], ['oZZJ', J], ['oZZH', H]];
async function go(fn, oid, orderId) { as(oid); try { return await fn.main({ type: 'finrecon', orderId }); } catch (e) { return { ok: false, thrown: String(e.message) }; } }
(async () => {
  console.log('\n【d7402】问1004-86 余项：dailyExportMail finReconRows 镜像' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed();
  S.users.push({ _id: 'u-wx', _openid: 'o-wx', name: '人wx', role: 'wenxi', status: 'active', phoneVerified: true });
  // A 镜像逐字一致
  const src = rd('cloudfunctions/export/index.js'), mir = rd(MC);
  const cut = t => t.slice(t.indexOf('async function finReconRows'), t.indexOf('function sheetJtOutbill'));
  const a = cut(src), b = cut(mir);
  ok(a.length > 500 && /function finReconSplit/.test(a) && /function finReconSplit/.test(b), 'A 两份都含 finReconRows＋finReconSplit 且长度够（' + a.length + '／' + b.length + '）');
  ok(a === b, 'A export 与 dailyExportMail 的 finReconRows～sheetJtOutbill 前一段逐字一致');
  // B 行为一致
  for (const [id, fam] of ORD) {
    const r1 = await go(ex, 'o-a', id), r2 = await go(mi, 'o-a', id);
    const t1 = xlsxStr(r1), t2 = xlsxStr(r2);
    ok(r1.ok && r2.ok && t1 && t1 === t2, 'B 运维导 ' + id + '：镜像与 export 的 xlsx 逐格相同（' + (r1.ok ? '' : 'export 拒 ') + (r2.ok ? '' : '镜像拒 ') + (t1 === t2 ? '' : '内容不同') + '）');
    const sv = seen(t2);
    ok(sv.length === 1 && sv[0] === NM[fam], 'B 镜像导 ' + id + ' 只含本单账本 ' + NM[fam] + '（出' + JSON.stringify(sv) + '）');
  }
  for (const [oid, nm] of [['o-g', '客户'], ['o-nobody', '未登录']]) {
    const res = [];
    for (const [id] of ORD) { const r2 = await go(mi, oid, id); if (r2 && r2.ok) res.push(id); }
    ok(!res.length, 'B ' + nm + ' 在镜像里三张单全拒（放行：' + res.join('、') + '）');
  }
  // 疑似：镜像不拦的身份（export 拒、镜像放）
  const leak = [];
  for (const oid of ['o-wx', 'o-bb', 'o-e0', 'o-sb', 'o-sj', 'o-sh', 'o-pb', 'o-kb', 'o-bj', 'o-bh']) for (const [id, fam] of ORD) {
    const r1 = await go(ex, oid, id), r2 = await go(mi, oid, id);
    if (!(r1 && r1.ok) && r2 && r2.ok) leak.push(oid + '→' + id);
  }
  ok(leak.length === 0, 'B 镜像不放 export 会拒的身份（闻喜库、有单位范围的领导、业务经理、库管、物采、集采四岗等）：放行 ' + leak.length + ' 项' + (leak.length ? '：' + leak.slice(0, 6).join('、') : '') + '（问1004-127：镜像只放运维和公司领导）');
  // 镜像不得比 export 更宽的另一面：运维在镜像里仍通（B 已验）；公司领导（orgUnit 公司领导）通
  S.users.push({ _id: 'u-top', _openid: 'o-top', name: '总经理x', role: 'boss', orgUnit: '公司领导', status: 'active', phoneVerified: true });
  const rTop = await go(mi, 'o-top', 'oZZS');
  ok(rTop && rTop.ok === true, 'B 镜像对公司领导仍放行（收窄不误伤白名单）');
  // C 入口不通
  const exported = Object.keys(idx).map(k => idx[k]).filter(v => typeof v === 'function');
  ok(!exported.some(f => f === mi.main), 'C index.js 对外导出里没有 exportCore.main（镜像没被接成入口）');
  const isrc = rd(MI);
  ok(/const \{ buildFlowSheet, buildCustStockBook, buildUnitStockBook \} = require\('\.\/exportCore\.js'\)/.test(isrc) && !/exportCore(\.js)?'\)\.main/.test(isrc), 'C index.js 只按名取 exportCore 的三个 build 函数、没取 main');
  finish('d7402');
})();
