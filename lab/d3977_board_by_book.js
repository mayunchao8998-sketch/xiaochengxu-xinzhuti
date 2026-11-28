'use strict';
// -*- coding: utf-8 -*-
// d3977 · 问199-己1～己4 看板按人换数、三本账筛选（10-30 用户令，预览 v4 通过）
//   己1 集采的人看集采寄存账，本部的人看本部寄存账，贸易分公司看自营；己2 集采无钱字段、本部有钱字段只本部账；
//   己3 公司领导/杨晓锋/运维传 book 三本账各拿各的、互不相加，其他人传了也按本人单位强制；己4 集采、本部拿不到任何自营数。
//   另钉：看板首屏 wxml 对快照零差异；前端筛选条只给领导和运维；闻喜库不碰。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d3977_board_by_book.js
const fs = require('fs'), path = require('path');
const C = require('./v15chain');
const { S, ok, call, seed, sentReset, finish } = C;
const SPEC = 'Φ16×12000';
const JC = '集采分公司', BB = '物资贸易总部', TRADE = '贸易分公司';
const r3 = x => Math.round(Number(x || 0) * 1000) / 1000;
const inW = r => { const x = ((r.data && r.data.stock && r.data.stock.specAgg) || []).find(a => a._id === SPEC); return x ? r3(x.inW) : 0; };
const mk = (id, owner, w, price) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-10-05', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_车' + id, party: 'FAKE_供方',
  items: [{ spec: SPEC, grade: 'HRB400E', weight: w, pieces: 1, settled: true, costPrice: price, costAmount: price * w }], totalWeight: w, totalCost: price * w },
  owner ? { stockOwner: owner } : {});
const MONEY = /"(costPrice|costAmount|totalCost|salePrice|saleAmount|totalSale|profit|fundUsed|fundLimit|fundBatches|unitCost)"/;
(async () => {
  console.log('\n【d3977】看板按人换数、三本账');
  seed(function (X) {
    X.orders = [mk('SELF', '', 10, 3000), mk('JC1', JC, 20, 3100), mk('BB1', BB, 6, 3200)];
    [['JCb', 'boss', JC], ['JCs', 'sales', JC], ['JCp', 'purchase', JC], ['JCk', 'keeper', JC], ['BBs', 'sales', BB], ['TRs', 'sales', TRADE], ['TRb', 'boss', TRADE], ['TRn', 'boss', TRADE]].forEach(function (d, i) {
      const oid = 'FAKE_' + d[0];
      X.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (60 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2] }, d[0] === 'TRb' ? { bookAll: true } : {}));
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (60 + i);
    });
  });
  sentReset();
  let r;
  // 己1/己2/己4：按人换数
  for (const [who, nm] of [['FAKE_JCb', '集采领导'], ['FAKE_JCs', '集采业务经理'], ['FAKE_JCp', '集采物采'], ['FAKE_JCk', '集采库管']]) {
    r = await call(who, { action: 'qBoot' });
    // 问1184-03：按单位去钱已删，集采现与本部同带钱；库管按角色仍无钱字段
    if (who === 'FAKE_JCk') {
      ok(r.ok && r.data.noMoney !== true && inW(r) === 20, nm + ' 看板吨数＝集采账 20，不带 noMoney（实际 ' + inW(r) + '）');
      ok(!MONEY.test(JSON.stringify(r.data.stock || {})) && !r.data.unitCost, nm + ' 看板库存包无任何钱字段（库管按角色）');
    } else {
      ok(r.ok && r.data.noMoney !== true && inW(r) === 20, nm + ' 看板吨数＝集采账 20，noMoney 不为真（集采带钱）（实际 ' + inW(r) + '）');
      ok(MONEY.test(JSON.stringify(r.data.stock || {})), nm + ' 看板库存包带钱字段（集采带钱）');
    }
    r = await call(who, { action: 'qBoot', book: 'self' });
    // 问1169（审核裁 11-21）：领导点名别家账＝拒（不静默回本人账）；员工岗仍按本人单位强制
    if (who === 'FAKE_JCb') ok(r.ok === false, nm + ' 传 book=self：拒绝（拿不到自营 10，也不静默回集采账）');
    else ok(r.ok && inW(r) === 20, nm + ' 传 book=self 也按本人单位强制（拿不到自营 10）');
    r = await call(who, { action: 'qBoot', book: BB });
    if (who === 'FAKE_JCb') ok(r.ok === false, nm + ' 传 book=本部：拒绝');
    else ok(r.ok && inW(r) === 20, nm + ' 传 book=本部 也强制回集采账');
  }
  r = await call('FAKE_BBs', { action: 'qBoot' });
  ok(r.ok && !r.data.noMoney && inW(r) === 6, '本部业务经理看板吨数＝本部账 6、不带 noMoney（本部留钱）（实际 ' + inW(r) + '）');
  r = await call('FAKE_BBs', { action: 'qBoot', book: JC });
  ok(r.ok && inW(r) === 6, '本部业务经理传 book=集采：强制回本部账');
  r = await call('FAKE_TRs', { action: 'qBoot', book: JC });
  ok(r.ok && !r.data.noMoney && inW(r) === 10, '贸易分公司业务经理传 book=集采：强制回自营口径 10（实际 ' + inW(r) + '）');
  // 问1004-40：贸易分公司领导没有 bookAll 名单（TRn）＝只看自营，传集采、本部一律拉回自营；杨晓锋（TRb）按名单看三本账
  for (const bk of [JC, BB]) {
    r = await call('FAKE_TRn', { action: 'qBoot', book: bk });
    // 问1025（b8ac85948，晚于问1004-40）：贸易分公司四岗（含领导）可切到本部那本；集采仍一律拉回自营
    ok(r.ok && inW(r) === (bk === BB ? 6 : 10) && !r.data.noMoney, '无 bookAll 的贸易分公司领导传 book=' + bk + (bk === BB ? ' 可看本部 6（问1025 两账）' : ' 被拉回自营 10') + '（实际 ' + inW(r) + '）');
    r = await call('FAKE_TRn', { action: 'qStock', start: '2026-01-01', end: '2026-12-31', book: bk });
    const y = ((r.data && r.data.specAgg) || []).find(q => q._id === SPEC) || { inW: 0 };
    ok(r.ok && r3(y.inW) === (bk === BB ? 6 : 10), '无 bookAll 的贸易分公司领导 qStock 传 book=' + bk + (bk === BB ? ' 可看本部 6（问1025）' : ' 也拉回自营 10') + '（实际 ' + r3(y.inW) + '）');
  }
  // 己3：三本账
  for (const [who, nm] of [['FAKE_boss', '公司领导'], ['FAKE_TRb', '杨晓锋（贸易分公司领导）'], ['FAKE_admin', '运维']]) {
    const a = await call(who, { action: 'qBoot' });
    const s = await call(who, { action: 'qBoot', book: 'self' });
    const j = await call(who, { action: 'qBoot', book: JC });
    const b = await call(who, { action: 'qBoot', book: BB });
    ok(inW(a) === 10 && inW(s) === 10, nm + ' 默认／自营＝自营 10（实际 ' + inW(a) + '）');
    ok(inW(j) === 20 && !j.data.noMoney && MONEY.test(JSON.stringify(j.data.stock || {})), nm + ' book=集采＝集采账 20 且带钱（不带 noMoney）');
    ok(inW(b) === 6 && !b.data.noMoney, nm + ' book=本部＝本部账 6 且带钱');
    ok([inW(a), inW(j), inW(b)].every(v => [36, 30, 26, 16].indexOf(v) < 0) && inW(a) === 10 && inW(j) === 20 && inW(b) === 6, nm + ' 三本账互不相加（各是各的 10／20／6，没有 36、30、26、16）');
    r = await call(who, { action: 'qStock', start: '2026-01-01', end: '2026-12-31', book: JC });
    const x = ((r.data && r.data.specAgg) || []).find(q => q._id === SPEC) || { inW: 0 };
    ok(r.ok && r3(x.inW) === 20, nm + ' qStock 传 book=集采＝20');
  }
  // 前端：筛选条只给领导和运维、首屏零差异
  const jsx = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/stock/index.js'), 'utf8');
  const wx = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/stock/index.wxml'), 'utf8');
  const snap = fs.readFileSync(path.join(__dirname, '_快照', 'stock-首屏-D14.wxml'), 'utf8');
  ok(wx.indexOf(snap) === 0, '看板首屏 wxml 与快照逐字一致（零差异）');
  ok(/r === 'admin' \|\| \(r === 'boss' && _OU\.isFullUnit/.test(jsx) && /cardMode === 'tri'/.test(wx) && /boot\.bookCan === false && !this\._staffBooks && \(this\.data\.bookTabs \|\| \[\]\)\.length > 0/.test(jsx) && /cardMode: 'one'/.test(jsx), '前端三卡只给公司领导、贸易分公司领导、运维；服务端回 bookCan 为假（非名单领导）就降成本家单卡（问416／问499）');
  ok(/class="bfront" wx:if="\{\{!noMoney\}\}"/.test(wx) && /card fund" wx:if="\{\{fund && !isSalesV && !noMoney\}\}"/.test(wx) && /class="fbtog" wx:if="\{\{fbReady && fundSee && !noMoney\}\}"/.test(wx), '前端 noMoney 时利润、预付额度整块不渲染（现看板块 bfront、额度卡、额度入口三处都带 !noMoney）');
  ok(/if \(this\.data\.bookSel && this\.data\.bookSel !== 'self'\) return;/.test(jsx), '快照只属默认账，不跨账串数');
  const gw = require('child_process').execSync('git -C ' + path.join(__dirname, '..') + ' diff --stat HEAD -- miniprogram/pages/wxtask').toString().trim();
  ok(gw === '', '闻喜库 pages/wxtask 零改动');
  finish('d3977');
})();
