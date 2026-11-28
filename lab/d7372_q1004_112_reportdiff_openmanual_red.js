// -*- coding: utf-8 -*-
'use strict';
// d7372 问1004-112 ⑤⑥：reportDiff（客户存货报差异）、openManual（客户存货／出库单转人工）。只录红不修。
//   ⑤ reportDiff：客户存货只有自营账；客户对已完成单报「少」→ 通知 keeperAudience()。期望只许自营库管 KEEP['']，实际全体库管（含集采、本部）。
//   ⑥ openManual 出库单：三账各一张，本账库管开 → 通知只许本账库管；他账库管开本账单 → 期望被拒；业务经理开：本人单可、他人单拒；
//      openManual 客户存货：客户开 → 自营库管。
//   差异事项本体可见：开出后 qDiffCase 他账库管 / 他账业务能否读到（期望读不到）。
const R = require('./d7365_q101_rec');
const API = R.API;
R.installRec();
const { L, S, as, J, H, TOK, NM, seed, seen, ok, finish, REC, KEEP, SALE, SEES } = R;
const api = L.load(API);
const FAMS = ['', J, H];
const KE = { '': 'o-kb', [J]: 'o-kj', [H]: 'o-kh' }, SA = { '': 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
const A = '山西测试甲钢铁有限公司';
const unwrap = r => (r && r.data !== undefined ? r.data : r);
const chk = (tag, x, al) => {
  const bad = x.to.filter(o => al.indexOf(o) < 0 && o !== 'o-a');
  ok(!bad.length, tag + ' @' + x.line + '：收件人只在本账岗位集内（含他账：' + bad.join(',') + '）');
  ok(x.to.some(o => al.indexOf(o) >= 0), tag + '：本账的人真收到（实 ' + x.to.join(',') + '）');
  x.to.forEach(o => { const bd = seen(JSON.stringify(x.info) + JSON.stringify(x.b)).filter(v => (SEES[o] || []).indexOf(v) < 0); ok(!bd.length, tag + ' → ' + o + '：标题、单号、页面不带他账哨兵（带 ' + bd.join('＋') + '）'); });
};
const addG = () => S.users.push({ _id: 'u-g1', _openid: 'o-g1', name: '客户甲', role: 'guest', status: 'active', phoneVerified: true, company: A, companyKey: A, companyRole: 'owner' });
const CJ = x => Object.assign({ _id: 'cs1', code: 'KH-cs1', customerOpenid: 'o-g1', companyKey: A, company: A, orgUnit: '贸易分公司', direction: 'in', status: 'completed', truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 30, weight: 12 }], actualRows: [{ spec: 'Φ20×12', pieces: 30, weight: 12 }], wenxiBills: [], logs: [], rev: 1, createTime: new Date() }, x || {});
(async () => {
  console.log('\n【d7372】问1004-112 reportDiff＋openManual');
  { // ⑤
    const tag = 'reportDiff 客户报少／自营（客户存货只有自营）';
    seed(); addG(); S.customer_stock_jobs = [CJ()]; REC.length = 0; as('o-g1');
    let r; try { r = await api.main({ action: 'reportDiff', id: 'cs1', kind: '少', spec: 'Φ20×12', pieces: 2 }); } catch (e) { r = { thrown: String(e.message) }; }
    const d = unwrap(r);
    ok(d && d.id, tag + '：报差异成功（实 ' + JSON.stringify(d).slice(0, 90) + '）');
    const rec = REC.filter(x => x.b && x.b.t === 'cs' && x.b.id === 'cs1');
    ok(rec.length === 1, tag + '：真走到通知发送（条数 ' + rec.length + '）');
    rec.forEach(x => chk(tag, x, KEEP['']));
  }
  { // ⑥ 客户存货转人工
    const tag = 'openManual 客户存货／自营';
    seed(); addG(); S.customer_stock_jobs = [CJ()]; REC.length = 0; as('o-g1');
    let r; try { r = await api.main({ action: 'openManual', id: 'cs1', act: '补账' }); } catch (e) { r = { thrown: String(e.message) }; }
    const d = unwrap(r);
    ok(d && d.id, tag + '：转人工成功（实 ' + JSON.stringify(d).slice(0, 90) + '）');
    const rec = REC.filter(x => x.b && x.b.t === 'cs' && x.b.id === 'cs1');
    ok(rec.length === 1, tag + '：真走到通知发送（条数 ' + rec.length + '）');
    rec.forEach(x => chk(tag, x, KEEP['']));
  }
  for (const ow of FAMS) { // ⑥ 出库单转人工
    const tag = 'openManual 出库单／' + NM[ow] + ' 单（本账库管开）';
    seed(); REC.length = 0; as(KE[ow]);
    let r; try { r = await api.main({ action: 'openManual', biz: 'order', id: 'o' + TOK[ow], act: '补账' }); } catch (e) { r = { thrown: String(e.message) }; }
    const d = unwrap(r), diffId = d && d.id;
    ok(d && d.id, tag + '：转人工成功（实 ' + JSON.stringify(d).slice(0, 90) + '）');
    const rec = REC.filter(x => x.b && x.b.t === 'order' && String(x.b.id) === 'o' + TOK[ow]);
    ok(rec.length === 1, tag + '：真走到通知发送（条数 ' + rec.length + '）');
    rec.forEach(x => chk(tag, x, KEEP[ow]));
    // 业务经理：本人单可、他人单拒
    for (const ow2 of FAMS) {
      seed(); REC.length = 0; as(SA[ow2]);
      const t2 = 'openManual 出库单 业务经理（' + NM[ow2] + '）开 ' + NM[ow] + ' 单';
      let r2; try { r2 = await api.main({ action: 'openManual', biz: 'order', id: 'o' + TOK[ow], act: '补账' }); } catch (e) { r2 = { thrown: String(e.message) }; }
      const d2 = unwrap(r2);
      if (ow2 === ow) ok(!!(d2 && d2.id), t2 + '：业务经理本人经手的单可开（问1081-25：路由闸 openManual 放行业务经理，与 orderManualOpen 一致）（实 ' + JSON.stringify(d2).slice(0, 80) + '）');
      else ok(!(d2 && d2.id), t2 + '：他人单（他账）不能开（实 ' + JSON.stringify(d2).slice(0, 80) + '）');
    }
    // 他账库管开本账单
    for (const ow2 of FAMS) {
      if (ow2 === ow) continue;
      seed(); REC.length = 0; as(KE[ow2]);
      const t2 = 'openManual 出库单 越账／' + NM[ow2] + ' 库管 → ' + NM[ow] + ' 单';
      let r2; try { r2 = await api.main({ action: 'openManual', biz: 'order', id: 'o' + TOK[ow], act: '补账' }); } catch (e) { r2 = { thrown: String(e.message) }; }
      const d2 = unwrap(r2);
      const inSc = ow2 === '' && ow === H;   // 问1018：贸易分公司库管三账，本部单在其权内
      ok(inSc ? !!(d2 && d2.id) : !(d2 && d2.id), t2 + (inSc ? '：自营库管（贸易）可开本部单' : '：他账库管不能开本账单') + '（实 ' + JSON.stringify(d2).slice(0, 80) + '）');
    }
    // 开出后：qDiffCase 他账库管读得到本账案吗
    if (diffId) for (const ow2 of FAMS) {
      if (ow2 === ow) continue;
      const t3 = 'qDiffCase 读差异案／' + NM[ow2] + ' 库管读 ' + NM[ow] + ' 单的案';
      // 重开一份：同上开案后在同一份内存里读
      seed(); as(KE[ow]);
      const o1 = unwrap(await api.main({ action: 'openManual', biz: 'order', id: 'o' + TOK[ow], act: '补账' }));
      as(KE[ow2]);
      let q; try { q = await api.main({ action: 'qDiffCase', id: o1 && o1.id }); } catch (e) { q = { thrown: String(e.message) }; }
      const dq = unwrap(q);
      const inSc = ow2 === '' && ow === H, got = !!(dq && (dq.code || dq.case || dq.id) && q.ok !== false);
      ok(inSc ? got : !got, t3 + (inSc ? '：自营库管（贸易）读得到本部案' : '：他账库管读不到') + '（实 ' + JSON.stringify(q).slice(0, 90) + '）');
    }
  }
  console.log('  ℹ 没驱动：reportDiff 的盘螺（按吨）分支、错规格／破损种类（收件人同一路 keeperAudience）；openManual 的 admin 入口');
  finish('d7372');
})();
