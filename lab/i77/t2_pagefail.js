// 2026-09-27 作废（审核 5ev，D28 ②；随 72b 顺手做）：本文件按页注入读失败，对「一次聚合」取数的出口不起作用，单独跑会出 46 个假 FAIL。
// 第 N 页读失败 / 到上限失败关闭，现由 d342（77b 分页）盯。原文留着备查，运行直接退出、不出 FAIL。
console.log('t2_pagefail 已作废（见文件头）'); process.exit(0);
// T2 第 N 页读失败 / 到上限：各出口失败关闭，不按已读部分放行；客户看不到原话
const C = require('./common');
const { S, call, ok, seed, sub, SPECS, EDGE, aiData, assistant, isLkRead, isIsgRead, scan } = C;
const DOWN = '暂时办不了，请稍后再试';
function leakScan(r) { const hits = []; const J = JSON.stringify(r); if (/JH-|p0\d{5}|超过|没读全|timeout|stub|errCode|甲公司|乙公司|customerName|schemeCode|_id/.test(J)) hits.push(J.slice(0, 200)); return hits; }
(async () => {
  const pagesL = 3, pagesI = 2;   // 2500 locked, 1500 issuing
  const targets = [];
  for (let i = 0; i < pagesL; i++) targets.push(['lk', i]);
  for (let i = 0; i < pagesI; i++) targets.push(['isg', i]);
  for (const [which, pg] of targets) {
    const arm = () => { S.__throwNth = { col: 'plans', skip: pg, when: which === 'lk' ? isLkRead : isIsgRead }; };
    const tag = which + ' 第 ' + (pg + 1) + ' 页读失败';
    // 客户现货
    let { avail } = seed(2500, 1500); arm();
    const g = await call('o-g', { action: 'qGuestStock' });
    ok(g.ok === false && g.msg === DOWN && leakScan(g).length === 0, tag + '：客户现货 → ' + JSON.stringify(g));
    // 提交闸（第一道读）
    seed(2500, 1500); arm(); let n0 = S.plans.length;
    const r = await sub(SPECS[1], 0.5);
    ok(!r.ok && r.msg === DOWN && S.plans.length === n0, tag + '（提交第一道）：' + r.msg);
    // 提交后再核那一道（第二次 livePlanReservedBySpec）坏：落库的要撤掉
    seed(2500, 1500); n0 = S.plans.length;
    S.__throwNth = { col: 'plans', skip: pg + (which === 'lk' ? pagesL : pagesI), when: which === 'lk' ? isLkRead : isIsgRead };
    const r2 = await sub(SPECS[1], 0.5);
    ok(!r2.ok && r2.msg === DOWN && S.plans.length === n0, tag + '（提交落库后再核）：' + r2.msg + ' 计划数 ' + n0 + '→' + S.plans.length);
    // 审批再核
    seed(2500, 1500);
    S.plans.push({ _id: 'rv1', schemeCode: 'JHRV1', status: 'pending', mode: 'lock', orgUnit: '仓储物流分公司', customerName: '甲公司', companyKey: '甲公司', salesManager: '业务', salesOpenid: 'o-s', rev: 0,
      rows: [{ cat: '螺纹钢', spec: SPECS[2], weight: 0.5, quotePrice: 3300 }], createTime: new Date() });
    arm();
    const n1 = S.orders.length;
    const rv = await call('o-b', { action: 'reviewPlan', id: 'rv1', pass: true, rev: 0 });
    ok(!rv.ok && rv.msg === DOWN && S.plans.find(p => p._id === 'rv1').status === 'pending' && S.orders.length === n1, tag + '（审批批准前再核）：' + rv.msg);
    // 批后再核（overSoldAfter）那一道坏
    S.__throwNth = { col: 'plans', skip: pg + (which === 'lk' ? pagesL : pagesI), when: which === 'lk' ? isLkRead : isIsgRead };
    const rv2 = await call('o-b', { action: 'reviewPlan', id: 'rv1', pass: true, rev: 0 });
    const live = S.orders.filter(o => o.planId === 'rv1' && o.voided !== true).length;
    ok(!rv2.ok && S.plans.find(p => p._id === 'rv1').status === 'pending' && live === 0, tag + '（批后再核）：' + rv2.msg + ' 未作废单 ' + live);
    // 一键退回
    S.__throwNth = null; arm();
    const rb = await call('o-b', { action: 'reviewPlan', id: 'rv1', pass: false, returnShort: true, rev: 0 });
    ok(!rb.ok && rb.msg === DOWN && S.plans.find(p => p._id === 'rv1').status === 'pending', tag + '（一键退回）：' + rb.msg);
    // 计划详情（领导）
    S.__throwNth = null; arm();
    const pd = await call('o-b', { action: 'qPlanDoc', id: 'rv1' });
    ok(pd.ok, tag + '（计划详情领导）：ok=' + pd.ok + ' short=' + JSON.stringify(pd.data && (pd.data.short || (pd.data.extras && pd.data.extras.short) || null)));
    // AI 客户现货（AI 读法 where 不同，按第 pg 次读 plans 坏）
    seed(2500, 1500); S.__throwNth = { col: 'plans', skip: pg };
    let e = null; try { await aiData.guestStockStrict(); } catch (x) { e = x; }
    ok(!!e, tag + '（AI strict 抛）：' + (e && e.message));
    S.__throwNth = { col: 'plans', skip: pg };
    const at = await assistant.answer(S.users[2], 'stock', {}, '2026-09-26', {});
    ok(/查不到现货/.test(at.text) && !(at.table || []).length, tag + '（AI 答客户）：' + at.text);
    S.__throwNth = null;
  }
  // 上限：locked 20000 恰好 / 20001；issuing 20000
  for (const [NL, NI] of [[20000, 0], [19999, 0], [20001, 0], [0, 20001], [10000, 10001]]) {
    const { avail } = seed(NL, NI, { noNoise: true });
    const g = await call('o-g', { action: 'qGuestStock' });
    const over = NL >= 20000 || NI >= 20000;
    if (over) ok(g.ok === false && g.msg === DOWN, 'L' + NL + '/I' + NI + ' 客户现货：' + (g.msg || 'ok'));
    else ok(g.ok, 'L' + NL + '/I' + NI + ' 客户现货读全正常：' + (g.msg || 'ok'));
    const r = await sub(SPECS[1], 0.5);
    if (over) ok(!r.ok && r.msg === DOWN, 'L' + NL + '/I' + NI + ' 提交：' + (r.msg || 'ok'));
    let e = null, ai = null; try { ai = await aiData.guestStockStrict(); } catch (x) { e = x; }
    console.log('    AI L' + NL + '/I' + NI + '：' + (e ? '抛 ' + e.message : 'ok'));
  }
  process.exit(C.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
