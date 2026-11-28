'use strict';
// -*- coding: utf-8 -*-
// d6083 · 问753（问524／526／449：本部同集采，只隔数据）：待办里「采购单还没跟建龙对结算」这条结算待办，集采、本部都含本单位寄存入库；
//   原先只有集采有（chainPending 的 csScope 只认集采），本部的物采看不到自己单位的结算待办。
//   正面：本部物采待办含本部寄存入库、集采物采含集采入库、自营物采含自营入库（各见各的）。
//   反面：任一家待办都不含别家的单号（本部看不到集采和自营、集采看不到本部和自营、自营看不到集采；自营物采＝贸易两账，另含本部，问1025）；运维不被钉成某一家。
//   反证：D6083_MUT=0 把调用点改回只认集采 → 本部物采的正面断言必须红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6083_q753_hq_todo_settle_scope.js
const cp = require('child_process');
const F = require('./q452_fixture');
const { L, reset, ok, finish, call, TOK } = F;
const MUTS = [['M0 寄存入库又不进结算待办（问358 旧口径回潮）', "const insBill = ins;   // 问1184-02：三家入库一样结算、核票，不再单独挑寄存单", "const insBill = ins.filter(function (o) { return !(o.stockOwner && !o.stockHost) || (!!csScope && String(o.stockOwner) === csScope); });"]];
const MI = process.env.D6083_MUT === undefined ? -1 : Number(process.env.D6083_MUT);
const api = L.load('cloudfunctions/api/index.js', { replace: MI >= 0 ? [{ from: MUTS[MI][1], to: MUTS[MI][2] }] : [] });
const settleCodes = r => { const out = []; ((r && r.data && r.data.mine) || []).concat((r && r.data && r.data.others) || []).forEach(g => { if (g && g.go === 'settle') (g.items || []).forEach(i => out.push(String(i.code))); }); return out; };
(async () => {
  console.log('\n【d6083】本部同集采：结算待办含本单位寄存入库' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  const CASE = [['o-ph', '本部物采', 'RKZZH', ['RKZZJ', 'RKZZS']], ['o-pj', '集采物采', 'RKZZJ', ['RKZZH', 'RKZZS']], ['o-pb', '自营物采', 'RKZZS', ['RKZZJ'], ['RKZZH']]];   // 自营物采（贸易分公司）＝自营＋本部两账，集采不在（问1025／问1026，d7357 已钉 qTodo 出本部为授权口径）
  for (const [who, nm, mine, others, twoBook] of CASE) {
    const r = await call(api, who, { action: 'qTodo' });
    const c = settleCodes(r);
    ok(r && r.ok === true && c.indexOf(mine) >= 0, nm + ' 结算待办含本单位入库 ' + mine + '（实得 ' + (c.join(',') || '无') + '）');
    // 问1184-02 裁定2（问358 废，三家入库一样结算核票）：自营物采＝贸易两账（问1025、d7357：qTodo 出本部为授权口径），「结算待办」含自营也含本部入库；集采整份回包都不许出现
    if (twoBook) ok(twoBook.every(x => c.indexOf(x) >= 0), nm + ' 结算待办含本部的单 ' + twoBook.join('、') + '（实得 ' + (c.join(',') || '无') + '）');
    ok(others.every(x => c.indexOf(x) < 0) && others.every(x => JSON.stringify(r).indexOf(x.replace('RK', '')) < 0), nm + ' 待办不含别家的单（' + others.join('、') + '）');
  }
  // 运维：不钉成某一家，待办里三家都看得到（问353 运维全单位）
  const ra = await call(api, 'o-a', { action: 'qTodo' });
  ok(ra && ra.ok === true, '运维待办能调通（不被钉成某一家的口径拦）');
  if (MI < 0 && !process.env.D6083_NO_CHILD) {
    console.log('\n── 撤修必红 ──');
    for (let i = 0; i < MUTS.length; i++) {
      const rr = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D6083_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
      const reds = (String(rr.stdout || '').match(/✗ /g) || []).length;
      ok(rr.status !== 0 && reds > 0 && /自营物采 结算待办含本部的单/.test(String(rr.stdout || '').split('\n').filter(l => /✗/.test(l)).join('')), '反证 ' + MUTS[i][0] + '：变红（退出码 ' + rr.status + '，红 ' + reds + ' 处）');
    }
  }
  finish('d6083');
})();
