// -*- coding: utf-8 -*-
'use strict';
// d7371 问1004-112 ③④：custChangeReq 只改电话分支（走库管）、returnOrderToSales（出库单退业务补资料，只缺电话挂 salesFix）。只录红不修。
//   ③ 客户存货只有自营账：只改司机电话→needBoss=false→通知 activeUsersOfRole('keeper')（不分账）。期望只许自营库管 KEEP['']，实际会把集采、本部库管一并收到。
//   ④ 三账各一张「待库管确认」出库单，库管（本账）调 returnForMore docKind=order to=sales fields=[driverPhone]：收件人只许本账业务；
//      另驱动「他账库管退本账单」的越账对照（期望被拒；实际若成功即越权红）。
const R = require('./d7365_q101_rec');
const API = R.API;
R.installRec();
const { L, S, as, J, H, TOK, NM, seed, seen, ok, finish, REC, LEAD, KEEP, SALE, SEES } = R;
const api = L.load(API);
const FAMS = ['', J, H];
const KE = { '': 'o-kb', [J]: 'o-kj', [H]: 'o-kh' }, SA = { '': 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
const A = '山西测试甲钢铁有限公司';
const BILL = () => S.orders.forEach(o => { if (o.mode === 'out') { o.exported = true; o.wxStatus = 'pending'; delete o.saleSettleStatus; delete o.wbConfirmed; o.warehouseBills = [{ truck: o.truck, at: new Date(), rows: [{ spec: o.items[0].spec, weight: 4 }] }]; } });
const chk = (tag, x, al) => {
  const bad = x.to.filter(o => al.indexOf(o) < 0 && o !== 'o-a');
  ok(!bad.length, tag + ' @' + x.line + '：收件人只在本账岗位集内（含他账：' + bad.join(',') + '）');
  ok(x.to.some(o => al.indexOf(o) >= 0), tag + '：本账的人真收到（实 ' + x.to.join(',') + '）');
  x.to.forEach(o => { const bd = seen(JSON.stringify(x.info) + JSON.stringify(x.b)).filter(v => (SEES[o] || []).indexOf(v) < 0); ok(!bd.length, tag + ' → ' + o + '：标题、单号、页面不带他账哨兵（带 ' + bd.join('＋') + '）'); });
};
(async () => {
  console.log('\n【d7371】问1004-112 custChangeReq 只改电话＋returnOrderToSales');
  { // ③
    const tag = 'custChangeReq 只改电话／自营（客户存货只有自营）';
    seed(); REC.length = 0;
    S.users.push({ _id: 'u-g1', _openid: 'o-g1', name: '客户甲', role: 'guest', status: 'active', phoneVerified: true, company: A, companyKey: A, companyRole: 'owner' });
    S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-cs1', customerOpenid: 'o-g1', companyKey: A, company: A, orgUnit: '贸易分公司', direction: 'in', status: 'keeper_export', truck: '晋测·A0001', driverPhone: '13800000001', rows: [{ spec: 'Φ20×12', pieces: 30, weight: 12 }], wenxiBills: [], logs: [], rev: 1, createTime: new Date() }];
    as('o-g1');
    let r; try { r = await api.main({ action: 'applyCustChange', id: 'cs1', driverPhone: '13900000002', rows: [{ spec: 'Φ20×12', pieces: 30, weight: 12 }], reason: '换电话' }); } catch (e) { r = { thrown: String(e.message) }; }
    const d = r && r.data !== undefined ? r.data : r;
    ok(d && d.id === 'cs1', tag + '：改单成功（实 ' + JSON.stringify(d).slice(0, 90) + '）');
    const rec = REC.filter(x => x.b && x.b.t === 'cs' && x.b.id === 'cs1');
    ok(rec.length === 1, tag + '：真走到通知发送（条数 ' + rec.length + '）');
    rec.forEach(x => { ok(x.to.some(o => o === 'o-kb'), '只改电话：自营库管真收到'); chk(tag, x, KEEP['']); });
  }
  // ④
  for (const ow of FAMS) {
    const tag = 'returnOrderToSales／' + NM[ow] + ' 单';
    seed(); BILL(); REC.length = 0;
    as(KE[ow]);
    let r; try { r = await api.main({ action: 'returnForMore', docKind: 'order', to: 'sales', id: 'o' + TOK[ow], type: '资料缺失', note: '缺司机电话', fields: ['driverPhone'], seenRev: (S.orders.find(o => o._id === 'o' + TOK[ow]) || {}).rev || 0 }); } catch (e) { r = { thrown: String(e.message) }; }
    const d = r && r.data !== undefined ? r.data : r;
    ok(d && d.salesFix === 'pending', tag + '：本账库管退给业务成功（实 ' + JSON.stringify(d).slice(0, 90) + '）');
    const rec = REC.filter(x => x.b && x.b.t === 'order' && String(x.b.id) === 'o' + TOK[ow]);
    ok(rec.length === 1, tag + '：真走到通知业务（条数 ' + rec.length + '）');
    rec.forEach(x => chk(tag, x, [SA[ow]]));
    // 越账对照：他账库管退本账单
    for (const ow2 of FAMS) {
      if (ow2 === ow) continue;
      seed(); BILL(); REC.length = 0; as(KE[ow2]);
      const t2 = 'returnOrderToSales 越账／' + NM[ow2] + ' 库管 → ' + NM[ow] + ' 单';
      let r2; try { r2 = await api.main({ action: 'returnForMore', docKind: 'order', to: 'sales', id: 'o' + TOK[ow], type: '资料缺失', note: '缺司机电话', fields: ['driverPhone'], seenRev: (S.orders.find(o => o._id === 'o' + TOK[ow]) || {}).rev || 0 }); } catch (e) { r2 = { thrown: String(e.message) }; }
      const d2 = r2 && r2.data !== undefined ? r2.data : r2;
      const inSc = ow2 === '' && ow === H;   // 问1018：贸易分公司库管三账，本部单在其权内
      ok(inSc ? !!(d2 && d2.salesFix === 'pending') : !(d2 && d2.salesFix === 'pending'), t2 + (inSc ? '：自营库管（贸易）可退本部单' : '：他账库管不能退本账单') + '（实 ' + JSON.stringify(d2).slice(0, 90) + '）');
    }
  }
  console.log('  ℹ 没驱动：returnOrderToSales 的关键缺项分支（走 markOrderException，非本件通知）');
  finish('d7371');
})();
