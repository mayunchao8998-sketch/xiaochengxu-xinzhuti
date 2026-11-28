// -*- coding: utf-8 -*-
// d3994 · 问250 越权：业务经理读自己的计划／订单，回包任何深度都不得出现 byOpenid 或别人的 openid（批准领导、库管、运维）
//   带出口：qPlanDoc、qOrderDoc、qOrders、qPlans、qFlow、qBoot；写入点：lossConfirm.byOpenid（订单、计划）、gapAccepted、retakes 等嵌套。
//   反证：把 NESTED_INTERNAL 清空，必须变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d3994_q250_nested_openid.js
'use strict';
const C = require('./v15chain');
const { S, ok, call, seed, finish, UNIT } = C;
const FR = require('../cloudfunctions/api/fieldreg.js');
const SPEC = 'Φ16×12000';
const OTHERS = ['FAKE_boss', 'FAKE_bossU', 'FAKE_keeper', 'FAKE_admin', 'FAKE_sales2', 'FAKE_purchase'];
const deepFind = (v, path, out, d) => {
  if (!v || typeof v !== 'object' || (d || 0) > 12) return out;
  for (const k of Object.keys(v)) {
    const x = v[k], p = path + '.' + k;
    if (/^byOpenid$/.test(k)) out.push(p + '(key)');
    if (typeof x === 'string' && OTHERS.indexOf(x) >= 0) out.push(p + '=' + x);
    if (x && typeof x === 'object') deepFind(x, p, out, (d || 0) + 1);
  }
  return out;
};
const cf = (oid, extra) => Object.assign({ by: '领导', byRole: 'boss', byOpenid: oid, at: new Date(), code: 'X', bookFen: -100 }, extra || {});
(async () => {
  async function run(label, mut) {
    seed(); FR.__noop;
    // 问1081-45（二类）：问597／问703／问1004-46——集采业务经理只能读名下指定客户的单；夹具补 cust_books（名下客户甲）与单据 stockOwner＝集采账（202-服2 ownedByCsu），断言不动
    S.cust_books = [{ _id: 'cb_d3994', ownerUnit: UNIT, customerKey: require('../cloudfunctions/api/arcalc.js').ckNorm('FAKE_客户甲有限公司'), customerName: 'FAKE_客户甲有限公司', limitFen: 1e9, mgrOpenid: 'FAKE_sales' }];
    S.plans = [{ _id: 'pA', schemeCode: 'JH-A', status: 'approved', salesOpenid: 'FAKE_sales', _openid: 'FAKE_sales', salesManager: 'FAKE_人2', orgUnit: UNIT, stockOwner: UNIT, customerName: 'FAKE_客户甲有限公司', projectName: 'P', address: 'A', date: '2026-10-20',
      trucks: [{ truckNo: 'T1', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 2 }] }], items: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 2 }], totalWeight: 2, createdAt: new Date(),
      lossConfirm: cf('FAKE_boss'), gapAccepted: { by: '库', byRole: 'keeper', byOpenid: 'FAKE_keeper', at: new Date(), reason: 'r' } }];
    S.orders.push({ _id: 'oA', code: 'CK-A', mode: 'out', date: '2026-10-20', status: 'approved', salesOpenid: 'FAKE_sales', salesManager: 'FAKE_人2', orgUnit: UNIT, stockOwner: UNIT, customerName: 'FAKE_客户甲有限公司', planId: 'pA',
      items: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 2 }], totalWeight: 2, lossConfirm: cf('FAKE_bossU'), gapAccepted: { by: '库', byOpenid: 'FAKE_keeper', at: new Date() },
      retakes: [{ truck: 'T1', byOpenid: 'FAKE_keeper', status: 'pending' }], warehouseBills: [{ by: '库', byOpenid: 'FAKE_keeper' }], logs: [{ by: '运维', byOpenid: 'FAKE_admin', at: new Date() }] });
    if (mut) mut();
    const hits = [];
    for (const [nm, ev] of [['qPlanDoc', { action: 'qPlanDoc', id: 'pA' }], ['qOrderDoc', { action: 'qOrderDoc', id: 'oA' }], ['qOrders', { action: 'qOrders' }], ['qPlans', { action: 'qPlans' }], ['qFlow', { action: 'qFlow' }], ['qBoot', { action: 'qBoot', _fv: 2 }]]) {
      const r = await call('FAKE_sales', ev);
      const f = deepFind(r, nm, [], 0);
      if (f.length) hits.push(f.slice(0, 3).join(' '));
      if (!(r && r.ok !== false)) hits.push(nm + ' 没读到：' + ((r && r.msg) || ''));
    }
    return hits;
  }
  const hits = await run('正常');
  ok(hits.length === 0, '业务经理读自己的计划／订单：六个出口回包深处没有 byOpenid、没有别人的 openid　' + hits.join('；'));
  const r = await call('FAKE_sales', { action: 'qPlanDoc', id: 'pA' });
  const pl = r && r.data && (r.data.plan || r.data);
  ok(pl && pl.lossConfirm && pl.lossConfirm.by === '领导' && pl.lossConfirm.bookFen === -100, 'lossConfirm 其余字段（谁、账面亏多少）保留，只剥 byOpenid');
  const d = { lossConfirm: cf('X1'), arr: [{ byOpenid: 'Y' }] }, o = FR.stripInternal('order', d);
  ok(d.lossConfirm.byOpenid === 'X1' && d.arr[0].byOpenid === 'Y' && !o.lossConfirm.byOpenid && !o.arr[0].byOpenid, 'stripInternal 不改入参（写时复制）');
  // 同类全扫：api 全部 q*／my*／list*／get* 读口 × 八个岗位，回包深处不得有 byOpenid 键（同样的种子）
  {
    const names = [...new Set([...require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/api/index.js'), 'utf8').matchAll(/case '((?:q|my|list|get)[A-Za-z]*)'/g)].map(m => m[1]))];
    ok(names.length > 80, '扫到 ' + names.length + ' 个读口');
    const bad = [];
    for (const w of ['FAKE_sales', 'FAKE_guest', 'FAKE_keeper', 'FAKE_wenxi', 'FAKE_purchase', 'FAKE_bossU', 'FAKE_boss', 'FAKE_admin']) {
      await run('扫');
      for (const n of names) { let r; try { r = await call(w, { action: n, id: /Plan/.test(n) ? 'pA' : 'oA', _fv: 2 }); } catch (e) { continue; } const f = deepFind(r, n, [], 0).filter(x => /byOpenid/.test(x)); if (f.length) bad.push(w + ':' + f[0]); }
    }
    ok(bad.length === 0, '全部读口 × 八岗：回包无 byOpenid　' + bad.slice(0, 4).join('；'));
  }
  // 反证：清空嵌套清单，必须变红
  const KEYS = FR.NESTED_INTERNAL_KEYS; ok(Array.isArray(KEYS) && KEYS.indexOf('byOpenid') >= 0, '嵌套剥离清单登了 byOpenid');
  const saved = KEYS.slice(); KEYS.length = 0;
  const hits2 = await run('反证');
  KEYS.push.apply(KEYS, saved);
  ok(hits2.length > 0, '反证：清空嵌套清单后，回包出现 byOpenid（变红）');
  finish('d3994');
})().catch(e => { console.error(e); process.exit(2); });
