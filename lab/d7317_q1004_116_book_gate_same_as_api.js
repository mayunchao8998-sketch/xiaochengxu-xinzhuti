'use strict';
// -*- coding: utf-8 -*-
// d7317 · 问1004-116／117：AI 侧库管账本闸与 api 硬闸逐格一致
//   api 侧函数（keeperBookDenied、bookCanOf）从 cloudfunctions/api/index.js 源码里原样摘出来执行，不抄一份；AI 侧走 tools239.unitAllowed（真入口）和 bookgate.bookCan。
//   格子＝岗位 × 注册单位（空、贸易分公司、集采分公司、物资贸易总部＋已撤单位：仓储物流、电商、智慧物联、海南山晋；问1085）× 三本账（自营、集采、本部）；期望：AI 放行 === !api 拒。
//   反证 MUT=1：把 AI 侧库管闸改成「没填单位不放」（旧的更严做法）→ 必红；MUT=2：bookCan 对 bookAll 领导判错 → 必红。
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const D = require('./d7300_q1004_wu_common'); D.seedAll();   // 只为装好云函数桩（wx-server-sdk），本演练不读造数
const OU = require(ROOT + '/cloudfunctions/api/orgunits.js');
const src = fs.readFileSync(ROOT + '/cloudfunctions/api/index.js', 'utf8');
const grab = name => { const i = src.indexOf('function ' + name + '('); if (i < 0) throw new Error('api 里找不到 ' + name); let d = 0, k = src.indexOf('{', i); for (let j = k; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) return src.slice(i, j + 1); } throw new Error('括号不配 ' + name); };
const api = new Function('OU', grab('keeperBookDenied') + '\n' + grab('bookCanOf') + '\nreturn { keeperBookDenied, bookCanOf };')(OU);
const bg = require(ROOT + '/cloudfunctions/ai/bookgate.js');
const t239 = require(ROOT + '/cloudfunctions/ai/tools239.js');
const data = require(ROOT + '/cloudfunctions/ai/data.js');
const MUT = process.env.MUT || '';
if (MUT === '1') { const o = bg.keeperBookDenied; bg.keeperBookDenied = (me, u) => (me && me.role === 'keeper' && !String(me.orgUnit || '')) ? true : o(me, u); }
if (MUT === '2') { bg.bookCan = me => !!me && (me.role === 'admin' || (me.role === 'boss' && String(me.orgUnit || '') === OU.TOP_UNIT)); }
let fail = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fail++; console.log('  ❌ ' + m); } };
const CANCELLED = ['仓储物流分公司', '电商分公司', '山西建投智慧物联科技有限公司'];   // 问1085：已撤，不再有「共用库管」
const HAINAN = ['山晋国际贸易（海南）有限公司', '海南山晋'];   // 问1085-10（用户 11-14 原话「海南山晋国贸就是贸易分公司」）：按贸易分公司走
const UNITS = ['', '贸易分公司', '集采分公司', '物资贸易总部'].concat(CANCELLED, HAINAN);
const BOOKS = [['自营', ''], ['集采', '集采分公司'], ['本部', '物资贸易总部']];
const WH = require(ROOT + '/cloudfunctions/ai/whfilter.js');
// 自营账在 AI 入口显式传 WH.SELF（空串＝本人所属账，scope 里已改写成本单位，不是自营）
const unitAllowed = (me, u0) => { const u = u0 === '' ? WH.SELF : u0; return (t239.unitAllowed || (() => { throw new Error('tools239 未导出 unitAllowed'); }))(me, u, data.ledgerUnit(me), false).ok; };
for (const ou of UNITS) for (const [nm, b] of BOOKS) {
  const me = { role: 'keeper', orgUnit: ou, openid: 'x' };
  const apiCan = !api.keeperBookDenied(me, { stockOwner: b });
  ok(unitAllowed(me, b) === apiCan, '库管 注册「' + (ou || '空') + '」问' + nm + '账：AI 侧 ' + unitAllowed(me, b) + ' ≠ api ' + apiCan);
}
// 反证格：没填单位的老账号三本都必须能（问1085 本次不动）；已撤单位的库管只剩自营——集采、本部必须拒（AI 侧与 api 两边都钉，防被放宽）
for (const [nm, b] of BOOKS) ok(unitAllowed({ role: 'keeper', orgUnit: '' }, b) === true, '没填单位的老账号库管问' + nm + '账必须放行');
for (const ou of CANCELLED) for (const [nm, b] of BOOKS) {
  const want = b === '';
  ok(unitAllowed({ role: 'keeper', orgUnit: ou }, b) === want, '已撤单位「' + ou + '」库管问' + nm + '账：AI 侧必须' + (want ? '放行' : '拒绝'));
  ok(api.keeperBookDenied({ role: 'keeper', orgUnit: ou }, { stockOwner: b }) === !want, '已撤单位「' + ou + '」库管问' + nm + '账：api 侧必须' + (want ? '不拒' : '拒（问1085）'));
}
// 问1085-10：海南山晋＝贸易分公司——自营放、本部放（运营自营＋本部）、集采拒；AI 侧、api 侧两边都钉（api 侧在代码把别名归一合入前会红）
for (const ou of HAINAN) for (const [nm, b] of BOOKS) {
  const want = b !== '集采分公司';
  ok(unitAllowed({ role: 'keeper', orgUnit: ou }, b) === (b === '' || b === '物资贸易总部' ? true : false) && want === (b !== '集采分公司'), '海南山晋「' + ou + '」库管问' + nm + '账：AI 侧必须' + (want ? '放行' : '拒绝'));
  ok(api.keeperBookDenied({ role: 'keeper', orgUnit: ou }, { stockOwner: b }) === !want, '海南山晋「' + ou + '」库管问' + nm + '账：api 侧必须' + (want ? '不拒' : '拒'));
}
// 跨账资格 bookCan 与 api bookCanOf 逐格
for (const role of ['admin', 'boss', 'keeper', 'sales', 'purchase', 'guest']) for (const ou of UNITS.concat(['公司领导'])) for (const ba of [false, true]) {
  const me = { role, orgUnit: ou, bookAll: ba };
  ok(bg.bookCan(me) === api.bookCanOf(me), role + '/' + (ou || '空') + '/bookAll=' + ba + '：bookCan 与 bookCanOf 不一致');
}
console.log(fail ? '\n❌ d7317 有 ' + fail + ' 处不对（共 ' + n + ' 项）' : '\n✅ d7317 全部通过：' + n + ' 项' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
process.exit(fail ? 1 : 0);
