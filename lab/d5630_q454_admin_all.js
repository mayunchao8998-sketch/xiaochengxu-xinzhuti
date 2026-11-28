'use strict';
// -*- coding: utf-8 -*-
// d5630 · 问454（11-02 用户原话「运维需要要看到全部的」）：问452 在 api、settle 里收窄到运维的地方改回——运维对自营、集采、本部三家一律全看
//   判据：运维调 qLedger、qFlow、qTodo、qVehicle（三家车牌）、qSearch（三家单号）、qOrderDoc（六张单）、settle lookupStock——三家都见；
//         反向：两家各岗、自营业务经理、自营物采同样调这些口——仍只见本家（隔离一条不松）
//   反证（各自必须变红）：D5630_MUT=0 台账 ledOwnerQ 去掉运维全看；=1 settle 清单对库存去掉运维全看；
//         =2 台账全看放到所有自营人员；=3 清单对库存全看放到所有自营人员（后两条证「普通角色仍看不到别家」真在钉）
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5630_q454_admin_all.js
const F = require('./q452_fixture');
const { L, S, H, J, FAM, NAME, TOK, TRUCK, WHO, reset, leak, hasOwn, ok, finish, call } = F;
const XLSX = require('xlsx-js-style');
const MUTS = [
  ['M0 台账运维改回三家合计（问1004-59 前口径）', 'api', "function ledOwnerQ(me) { const c = consignUnitOf(me); if (c) return { stockOwner: c }; ", "function ledOwnerQ(me) { const c = consignUnitOf(me); if (c) return { stockOwner: c }; if (me && me.role === 'admin') return { voided: _.neq(true) }; "],
  ['M1 清单对库存运维收窄回自营', 'settle', "(_role === 'keeper' || _role === 'admin' ? undefined : '')", "(_role === 'keeper' ? undefined : '')"],
  ['M2 台账放开到所有自营人员（防放过头）', 'api', "function ledOwnerQ(me) { const c = consignUnitOf(me); if (c) return { stockOwner: c }; ", "function ledOwnerQ(me) { const c = consignUnitOf(me); if (c) return { stockOwner: c }; if (me) return { voided: _.neq(true) }; "],
  ['M3 清单对库存放开到所有自营人员（防放过头）', 'settle', "(_role === 'keeper' || _role === 'admin' ? undefined : '')", "(undefined)"]
];
const MI = process.env.D5630_MUT ? Number(process.env.D5630_MUT) : -1;
const R = k => MI >= 0 && MUTS[MI][1] === k ? [{ from: MUTS[MI][2], to: MUTS[MI][3] }] : [];
const api = L.load('cloudfunctions/api/index.js', { replace: R('api') });
const st = L.load('cloudfunctions/settle/index.js', { replace: R('settle') });
const FILE = 'cloud://cloud-test.bucket/lookup/q454.xlsx';
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['规格', '吨'], ['Φ20×12000', 1], ['Φ12×12000', 1], ['Φ25×9000', 1], ['Φ28×9000', 1]]), 'S');
const BUF = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
L.stub.downloadFile = async ({ fileID }) => { if (String(fileID).indexOf('q454.xlsx') < 0) throw new Error('lab 云存储里没有 ' + fileID); return { fileContent: BUF }; };
const ROLE_CN = { sales: '业务经理', purchase: '物采', keeper: '库管', boss: '领导', admin: '运维' };
async function probe(who) {
  const own = WHO[who], res = [];
  const t = async (n, ev) => { const r = await call(api, who, ev); res.push([n, r && r.ok === true, r && r.ok === true ? leak(r.data, own) : [], r]); };
  await t('台账', { action: 'qLedger', start: '2026-10-01', end: '2026-10-31' });
  await t('流水', { action: 'qFlow', start: '2026-10-01', end: '2026-10-31', cur: null });
  await t('待办', { action: 'qTodo' });
  for (const ow of FAM) await t('查' + NAME[ow] + '车', { action: 'qVehicle', truck: TRUCK[ow], days: 3650 });
  for (const ow of FAM) await t('搜' + NAME[ow] + '单号', { action: 'qSearch', kind: 'no', q: 'RK' + TOK[ow] });
  return res;
}
(async () => {
  console.log('\n【d5630】问454 运维三家全看' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  S.__env = 'cloud-test';
  S.orders.forEach(o => { if (o.mode === 'in') o.items.forEach(it => { it.settled = false; }); });
  // ① 运维三家都见
  const ra = await probe('o-a');
  ok(ra.filter(x => /台账/.test(x[0])).every(x => x[1] && x[2].length === 0 && hasOwn(x[3].data, '')), '运维 台账只算自营一本（问1004-59，三本不相加；别账传 book 切）');
  ok(ra.filter(x => /流水|待办/.test(x[0])).every(x => x[1] && x[2].length === 2 && hasOwn(x[3].data, '')), '运维 流水、待办 三家都见　' + ra.slice(0, 3).map(x => x[0] + '=' + (x[1] ? '自营+' + x[2].join('+') : '失败')).join(' '));
  FAM.forEach((ow, i) => { const v = ra[3 + i], s = ra[6 + i]; ok(v[1] && s[1] && (ow ? v[2].join() === NAME[ow] && s[2].join() === NAME[ow] : hasOwn(v[3].data, '') && hasOwn(s[3].data, '')), '运维 查' + NAME[ow] + '车、搜' + NAME[ow] + '单号 都见'); });
  { const got = []; for (const o of S.orders) { const r = await call(api, 'o-a', { action: 'qOrderDoc', id: o._id }); got.push(r && r.ok === true ? 'Y' : 'n'); } ok(got.join('') === 'YYYYYY', '运维 凭单号看三家六张出入库单 全放行　' + got.join('')); }
  // ② 普通角色隔离一条不松
  for (const who of ['o-sb', 'o-pb', 'o-sj', 'o-pj', 'o-kj', 'o-bj', 'o-sh', 'o-ph', 'o-kh', 'o-bh']) {
    const u = S.users.find(x => x._openid === who), nm = NAME[WHO[who]] + ROLE_CN[u.role];
    // 问1025（b8ac85948）贸易两账：贸易分公司物采天然另见本部账（自营＋本部）；集采仍一律不见，凭集采单号仍须拒
    const allow = who === 'o-pb' ? [NAME[H]] : [];
    const rr = await probe(who), lk = rr.filter(x => x[2].some(n => allow.indexOf(n) < 0)).map(x => x[0] + '漏' + x[2].filter(n => allow.indexOf(n) < 0).join('、'));
    ok(rr.every(x => x[1]) && !lk.length, nm + ' 台账、流水、待办、查车、搜单号 ' + (allow.length ? '只多见本部、不见集采' : '不见别家') + (lk.length ? '　' + lk.join('；') : ''));
    const got = [], seenH = []; for (const o of S.orders) { const r = await call(api, who, { action: 'qOrderDoc', id: o._id }); if (r && r.ok === true && leak(r.data, WHO[who]).filter(n => allow.indexOf(n) < 0).length) got.push(o._id); if (r && r.ok === true && o.stockOwner === H) seenH.push(o._id); }
    ok(!got.length, nm + ' 凭单号看别家出入库单 ' + (allow.length ? '集采单拒、只放本部单' : '拒') + (got.length ? '　漏→' + got.join('、') : ''));
    if (allow.length) {   // 防期望被悄悄放成「谁都能见」：本部账确实见到，集采账确实没见到
      ok(rr.filter(x => /流水|待办|查本部车|搜本部单号/.test(x[0])).every(x => x[2].indexOf(NAME[H]) >= 0) && rr.filter(x => /查集采车|搜集采单号/.test(x[0])).every(x => x[2].indexOf(NAME[J]) < 0 && !hasOwn(x[3] && x[3].data, J)), nm + ' 流水、待办、查本部车、搜本部单号 见本部；集采车、集采单号不见');
      ok(seenH.length >= 1, nm + ' 凭单号能看本部账的出入库单');
    }
  }
  // ③ settle 清单对库存（造数同 d5624：Φ20 三家各 1／2／4，Φ12 只自营、Φ25 只集采、Φ28 只本部）
  const O = (id, ow, spec, w) => Object.assign({ _id: id, mode: 'in', date: '2026-10-20', items: [{ spec: spec, weight: w }] }, ow ? { stockOwner: ow } : {});
  S.orders = [O('a1', '', 'Φ20×12000', 1), O('a2', '', 'Φ12×12000', 10), O('b1', J, 'Φ20×12000', 2), O('b2', J, 'Φ25×9000', 7), O('c1', H, 'Φ20×12000', 4), O('c2', H, 'Φ28×9000', 5)];
  const EXP = { '': '1/10/0/0', [J]: '2/0/7/0', [H]: '4/0/0/5', ALL: '7/10/7/5' };
  for (const [who, key] of [['o-a', 'ALL'], ['o-sb', ''], ['o-pb', ''], ['o-sj', J], ['o-pj', J], ['o-kj', J], ['o-sh', H], ['o-ph', H], ['o-kh', H]]) {
    const u = S.users.find(x => x._openid === who), nm = (u.role === 'admin' ? '' : NAME[WHO[who]]) + ROLE_CN[u.role];
    const r = await call(st, who, { action: 'lookupStock', fileID: FILE });
    const g = r && r.ok === true ? (r.rows || []).map(x => x.stock).join('/') : '失败 ' + (r && (r.msg || r.thrown));
    ok(g === EXP[key], nm + ' 清单对库存 Φ20/Φ12/Φ25/Φ28 ＝ ' + EXP[key] + (key === 'ALL' ? '（三家合计）' : '') + (g === EXP[key] ? '' : '　实得 ' + g));
  }
  finish('d5630 问454 运维三家全看');
})();
