// -*- coding: utf-8 -*-
// d5927 · 问550：看板选了集采／本部账后，流水、待办、任务中心、台账等读接口跟着那本账；不能切账的人传 book 不理；写动作不换身份
//   人：杨晓锋档（bookAll）、公司领导、运维＝能切；贸易分公司领导（无 bookAll）、业务经理＝不能切
//   应得：能切的人带 book=集采 → 回包只含集采记号，不含自营、本部；带 book=本部 同理；不带或 self → 自营口径不变
//   反证：D5927_MUT=1 撤服务端统一换账（回到只有 qBoot/qStock/qOrders 换）；2 去掉 bookCanOf 判断（问1104-33：锚点改按现行 `if (!bookCanOf(me)) {` 摘掉）
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D5927_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
function swap(a, b) { if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); } fs.writeFileSync(FA, BAK.replace(a, b)); }
if (MUT === 1) swap("if (isReadAction(action) && event && typeof event.book === 'string' && event.book) me = bookMe(me, event);", '');
if (MUT === 2) swap('  if (!bookCanOf(me)) {', '  if (false) {');
const Q = require('./q452_fixture');
const { L, S, H, J, FAM, NAME, TOK, reset, hasOwn, ok, finish, call } = Q;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const api = L.load('cloudfunctions/api/index.js', {});
(async () => {
  console.log('\n【d5927】问550 所选账跟到流水、待办等读接口' + (MUT ? '（反证 M' + MUT + '）' : ''));
  reset();
  S.users.push(U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true }), U('bt', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '贸易分公司' }));
  const CAN = [['o-yx', '杨晓锋档'], ['o-bt', '公司领导'], ['o-a', '运维']];
  const day = new Date().toISOString().slice(0, 10);
  const EV = [{ action: 'qFlow', start: '2000-01-01', end: '2099-12-31' }, { action: 'qTodo' }, { action: 'qTaskIndex' }, { action: 'qOrders' }];
  for (const [who, nm] of CAN) for (const ev of EV) {
    for (const bk of [J, H]) {
      const r = await call(api, who, Object.assign({}, ev, { book: bk }));
      const seen = FAM.filter(f => hasOwn(r && r.data, f));
      const bad = seen.filter(f => f !== bk);
      ok(r && r.ok !== false && !bad.length, nm + ' ' + ev.action + ' book=' + NAME[bk] + ' 不带别家' + (bad.length ? '　漏→' + bad.map(f => NAME[f]).join('、') : ''));
    }
  }
  // 至少有一个动作能证明「本账数据真出来了」，防全空假绿
  { const r = await call(api, 'o-bt', { action: 'qFlow', start: '2000-01-01', end: '2099-12-31', book: J }); ok(hasOwn(r && r.data, J), '公司领导 qFlow book=集采 本账数据照出（非全空）'); }
  { const r = await call(api, 'o-bt', { action: 'qFlow', start: '2000-01-01', end: '2099-12-31' }); ok(hasOwn(r && r.data, '') , '公司领导 qFlow 不带 book 仍是自营口径'); }
  // 不能切账的人
  for (const [who, nm] of [['o-bb', '贸易分公司领导（无 bookAll）']]) {
    const r0 = await call(api, who, { action: 'qFlow', start: '2000-01-01', end: '2099-12-31' });
    const r1 = await call(api, who, { action: 'qFlow', start: '2000-01-01', end: '2099-12-31', book: J });
    // 问1232／1233 起越界账一律拒（比原来「不理、回自营」更严）：传 book=集采 → 拒，回包不带任何数据；不传仍是自营口径
    ok(r0 && r0.ok === true && hasOwn(r0.data, ''), nm + ' 不传 book 仍是自营口径');
    ok(r1 && r1.ok === false && r1.data === undefined, nm + ' 传 book=集采 被拒（越界账，回包不带数据）');
    ok(!hasOwn(r1 && r1.data, J), nm + ' 传 book=集采 看不到集采数据');
  }
  // 写动作不换身份：带 book 的写动作与不带 book 结果一致（不因 book 换岗）
  { const r0 = await call(api, 'o-bt', { action: 'markNoticeRead', id: 'none' }); const r1 = await call(api, 'o-bt', { action: 'markNoticeRead', id: 'none', book: J });
    ok(JSON.stringify(r0) === JSON.stringify(r1), '写动作带 book 不换身份（回包同不带）'); }
  // 前端：带账规则
  const CB = require('../miniprogram/utils/curbook.js');
  CB.reset(); ok(JSON.stringify(CB.withBook('qFlow', { a: 1 })) === '{"a":1}', '前端 自营不带 book');
  CB.set(J); ok(CB.withBook('qFlow', { a: 1 }).book === J, '前端 选集采后 qFlow 带 book');
  ok(CB.withBook('qSalesNames', { a: 1 }).book === undefined, '前端 与账无关的读（qSalesNames）不带 book');   // 问1192-01：qPrices 已进跟账清单，改用仍与账无关的名单读
  ok(CB.withBook('qPrices', { a: 1 }).book === J, '前端 问1192-01 页顶分段条的读（qPrices）带 book');
  ok(CB.withBook('qBoot', { a: 1, book: H }).book === H, '前端 页面自带 book 不被覆盖');
  CB.set('乱写'); ok(CB.get() === 'self', '前端 乱值回自营');
  const apiJs = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/api.js'), 'utf8');
  ok(/if \(read\) return call_\(action, CURBOOK\.withBook\(action, data\)/.test(apiJs), '前端 读请求统一经 curbook.withBook');
  const stk = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/stock/index.js'), 'utf8');
  ok(/CURBOOK\.set\(k\)/.test(stk) && /CURBOOK\.reset\(\)/.test(stk), '前端 看板切账设、不能切账回自营');
  finish();
})();
