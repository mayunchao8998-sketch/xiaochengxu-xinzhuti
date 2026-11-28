// -*- coding: utf-8 -*-
// d5913 · 问499 修补三 三：写口先判权限再占 reqId（补 d5910 之外的口：提计划 submitPlan、登记单据 addOrder、旧版登记核入库 reviewInboundHold、单位寄存各口、外部单位寄存各口）。
// 每口：越权岗＋未启用各调一遍，被拒且 reqResults 不留这个编号；之后有权限的人用同一个编号调，不被「别人的键」顶回，且留下记录。
// 反证：D5913_MUT=1 撤 api 预检（reqPreAuthMsg 不再先于 reqBegin）。撤了必须红。末行「结果：…」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D5913_MUT || 0);
const API = path.join(ROOT, 'cloudfunctions/api/index.js');
const BAK = fs.readFileSync(API, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(API, BAK); });
if (MUT === 1) { const a = "{ const pm = reqPreAuthMsg(me, action, event); if (pm) return fail(pm); }"; if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); } fs.writeFileSync(API, BAK.replace(a, '')); }
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  \u2705 ' : '  \u274c ') + m); if (!c) bad++; };
(async () => {
  console.log('\n\u3010d5913\u3011\u95ee499 \u4fee\u8865\u4e09 \u4e09 reqId \u5148\u5224\u6743\u9650\uff08\u5176\u4f59\u5199\u53e3\uff09' + (MUT ? '\uff08\u53cd\u8bc1 M' + MUT + '\uff09' : ''));
  const C = require('./v15chain');
  const { call, seed, S } = C;
  const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
  const recs = () => (S.reqResults || []).length;
  seed();
  S.users.push({ _id: 'U_off', _openid: 'FAKE_off', name: 'FAKE_\u505c\u7528', role: 'admin', status: 'removed', phoneVerified: true, phone: '19900000999', company: '\u5c71\u897f\u5efa\u6295\u7269\u8d44\u8d38\u6613\u6709\u9650\u516c\u53f8' });
  const unit = ['submitUnitIn', 'submitUnitOut', 'proposeUnitFix', 'reviewUnitClose', 'confirmUnitQty'];
  // [动作, 额外参数, 越权岗, 有权限的岗]
  const T = [
    ['submitPlan', {}, 'FAKE_keeper', 'FAKE_sales'],
    ['addOrder', { order: { mode: 'out' } }, 'FAKE_keeper', 'FAKE_sales'],
    ['addOrder', { order: { mode: 'in' } }, 'FAKE_sales', 'FAKE_keeper'],
    ['addOrder', { order: { mode: 'in' } }, 'FAKE_boss', 'FAKE_keeper'],
    ['reviewInboundHold', {}, 'FAKE_sales', 'FAKE_keeper'],
    ['saveExtConsignor', {}, 'FAKE_sales', 'FAKE_admin'],
    ['setExtFeeRate', {}, 'FAKE_keeper', 'FAKE_admin'],
    ['bindExtUser', {}, 'FAKE_purchase', 'FAKE_admin'],
    ['genExtFeeBill', {}, 'FAKE_sales', 'FAKE_admin'],
    ['issueExtFeeBill', {}, 'FAKE_keeper', 'FAKE_admin'],
    ['markExtFeePaid', {}, 'FAKE_sales', 'FAKE_admin'],
    ['voidExtFeeBill', {}, 'FAKE_purchase', 'FAKE_admin'],
    ['extApprovePlan', {}, 'FAKE_sales', 'FAKE_admin'],
    ['extRejectPlan', {}, 'FAKE_keeper', 'FAKE_admin']
  ];
  // 单位寄存口：没填单位的领导（岗位在、单位不在名册）越权
  S.users.push({ _id: 'U_be', _openid: 'FAKE_bossNoUnit', name: 'FAKE_\u7a7a\u5355\u4f4d\u9886\u5bfc', role: 'boss', status: 'active', phoneVerified: true, phone: '19900000888', company: '\u5c71\u897f\u5efa\u6295\u7269\u8d44\u8d38\u6613\u6709\u9650\u516c\u53f8', orgUnit: '\u4e0d\u5728\u540d\u518c\u7684\u5355\u4f4d' });
  unit.forEach(a => T.push([a, {}, 'FAKE_bossNoUnit', 'FAKE_keeper']));
  for (const [a, ex, low, good] of T) {
    for (const who of [low, 'FAKE_off']) {
      const b = recs(), id = rid();
      const r = await call(who, Object.assign({ action: a, reqId: id, _fv: 2 }, ex));
      ok(r && r.ok === false && recs() === b, a + (ex.order ? '(' + ex.order.mode + ')' : '') + ' ' + (who === 'FAKE_off' ? '未启用' : '越权岗 ' + who) + '：被拒且不留编号（' + (r && r.msg) + '）');
      if (who === low) {
        const b2 = recs();
        const r2 = await call(good, Object.assign({ action: a, reqId: id, _fv: 2 }, ex));
        ok(recs() > b2 && !(r2 && /别人的|同一个编号|重复提交/.test(String(r2.msg || ''))), a + ' 之后有权限的人用同一编号：不被顶回、留记录（' + (r2 && (r2.ok ? 'ok' : r2.msg)) + '）');
      }
    }
  }
  console.log('\n\u7ed3\u679c\uff1a' + (bad ? '\u274c \u6709 ' + bad + ' \u5904\u4e0d\u5bf9\uff08\u5171 ' + n + ' \u9879\uff09' : '\u2705 \u5168\u90e8\u901a\u8fc7\uff08' + n + ' \u9879\uff09'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('\u274c \u5f02\u5e38', e && e.stack || e); process.exit(1); });
