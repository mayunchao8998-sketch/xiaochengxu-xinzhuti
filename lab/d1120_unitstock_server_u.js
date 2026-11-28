'use strict';
// d1120 · 10-10 U路 单位寄存货服务端（走真实 api 路由，v15chain 内存库）
//   ① 车号必填并归一（提交、重提同一口）
//   ② 库管确认入库按实点：件、吨各自可为 0（不许空）；超单车量照收并记一条差异
//   ③ 更正流水只把已批的算生效：待审批／已拒绝只标状态、前后数放 proposal；?fix= 单条读；行内 acts
//   ④ 申请按钮能力 caps.submit 按单位下发
//   ⑤ 运维代审：出库单与更正行给 actFor 候选（只 id＋姓名）
//   修前红：在 ce52a250 树里跑；撤修再红：把 cloudfunctions/api/unitstock.js 换回修前再跑
const C = require('./v15chain');
const { S, ok, call, seed, finish, UNIT } = C;
const SPEC = 'Φ18×9000';
let n = 0; const rq = () => 'FAKE-d1120-' + (++n) + '-000000000000000000';
const job = id => S.unit_stock_jobs.find(j => j._id === id);
const rev = async (who, id) => { const r = await call(who, { action: 'qUnitStockDoc', id }); return r.ok ? r.data.rev : null; };
const base = { unit: UNIT, date: '2026-10-04', driver: 'FAKE_司机', driverPhone: '' };
async function inDone(rows, actualRows) {
  const r = await call('FAKE_sales', Object.assign({ action: 'submitUnitIn', reqId: rq(), truck: 'FAKE_车A', rows }, base));
  const id = r.data && r.data.id; if (!id) return { id: null, r };
  await call('FAKE_purchase', { action: 'checkUnitIn', reqId: rq(), id, rev: await rev('FAKE_purchase', id) });
  const c = await call('FAKE_keeper', { action: 'confirmUnitIn', reqId: rq(), id, rev: await rev('FAKE_keeper', id), actualRows });
  return { id, r: c };
}
(async () => {
  console.log('\n【d1120】单位寄存货服务端（U路）');
  seed(s => { s.unit_stock_bal = []; s.unit_stock_ledger = []; });
  let r;

  console.log('\n① 车号必填并归一');
  r = await call('FAKE_sales', Object.assign({ action: 'submitUnitIn', reqId: rq(), truck: '   ', rows: [{ spec: SPEC, pieces: 1, weight: 1 }] }, base));
  ok(!r.ok && /车号/.test(r.msg || ''), '车号全空格：拒，提示填车号　' + (r.msg || ''));
  r = await call('FAKE_sales', Object.assign({ action: 'submitUnitIn', reqId: rq(), rows: [{ spec: SPEC, pieces: 1, weight: 1 }] }, base));
  ok(!r.ok && /车号/.test(r.msg || ''), '不带车号：拒　' + (r.msg || ''));
  r = await call('FAKE_sales', Object.assign({ action: 'submitUnitIn', reqId: rq(), truck: ' 晋m 12 345 ', rows: [{ spec: SPEC, pieces: 1, weight: 1 }] }, base));
  const tId = r.data && r.data.id;
  ok(r.ok && job(tId).truck === '晋M12345', '车号去空白转大写落库：晋M12345　' + (r.msg || '') + ' ' + (tId && job(tId).truck));
  await call('FAKE_purchase', { action: 'returnUnitIn', reqId: rq(), id: tId, rev: await rev('FAKE_purchase', tId), reason: 'FAKE_退回重填' });
  r = await call('FAKE_sales', { action: 'resubmitUnitIn', reqId: rq(), id: tId, rev: await rev('FAKE_sales', tId), rows: [{ spec: SPEC, pieces: 1, weight: 1 }], truck: '', driver: 'FAKE_司机', driverPhone: '', billNo: '' });
  ok(!r.ok && /车号/.test(r.msg || '') && job(tId).status === 'returned', '重提车号空：拒、单子仍是已退回　' + (r.msg || ''));
  r = await call('FAKE_sales', { action: 'resubmitUnitIn', reqId: rq(), id: tId, rev: await rev('FAKE_sales', tId), rows: [{ spec: SPEC, pieces: 1, weight: 1 }], truck: 'jin b 7', driver: 'FAKE_司机', driverPhone: '', billNo: '' });
  ok(r.ok && job(tId).truck === 'JINB7', '重提车号同样归一　' + (r.msg || ''));
  r = await call('FAKE_sales', Object.assign({ action: 'submitUnitIn', reqId: rq(), truck: 'FAKE_车B', rows: [{ spec: SPEC, pieces: 0, weight: 0 }] }, base));
  ok(!r.ok, '申请件吨都是 0：拒（至少一项非零）');

  console.log('\n② 库管确认入库按实点');
  let x = await inDone([{ spec: SPEC, pieces: 10, weight: 5 }], [{ spec: SPEC, pieces: 0, weight: 5 }]);
  ok(x.r.ok && job(x.id).status === 'completed', '实点件数 0、吨数 5：照收（件吨各自独立）　' + (x.r.msg || ''));
  x = await inDone([{ spec: SPEC, pieces: 10, weight: 5 }], [{ spec: SPEC, pieces: 10, weight: 0 }]);
  ok(x.r.ok && job(x.id).status === 'completed', '实点吨数 0、件数 10：照收　' + (x.r.msg || ''));
  x = await inDone([{ spec: SPEC, pieces: 10, weight: 5 }], [{ spec: SPEC, pieces: null, weight: 5 }]);
  ok(!x.r.ok && job(x.id).status === 'keeper_confirm', '实点件数为空：拒，单子不动　' + (x.r.msg || ''));
  const d0 = S.unit_stock_diffs.length;
  x = await inDone([{ spec: SPEC, pieces: 10, weight: 30 }], [{ spec: SPEC, pieces: 10, weight: 45 }]);
  ok(x.r.ok && job(x.id).status === 'completed', '实点 45 吨超单车量：照样入账　' + (x.r.msg || ''));
  ok(S.unit_stock_diffs.slice(d0).some(f => f.srcId === x.id && /超单车量/.test(JSON.stringify(f))), '超单车量记了一条差异');
  const lastIn = x.id;

  console.log('\n③ 更正流水只算已批');
  r = await call('FAKE_keeper', { action: 'qUnitStockDoc', id: lastIn });
  const refs = (r.data && r.data.fixRefs) || [];
  ok(r.ok && refs.length === 1 && /^uc_/.test(refs[0].refId) && (r.data.fixActs || []).includes('proposeUnitFix'), '库管看完成的入库单：给可更正的行与 proposeUnitFix');
  r = await call('FAKE_sales', { action: 'qUnitStockDoc', id: lastIn });
  ok(r.ok && !(r.data.fixActs || []).length && !(r.data.fixRefs || []).length, '业务经理看同一单：不给更正入口');
  const ref = refs[0] && refs[0].refId;
  r = await call('FAKE_keeper', { action: 'proposeUnitFix', reqId: rq(), type: 'fix', refId: ref, after: { pieces: 9, weight: 44 }, reason: 'FAKE_复磅' });
  const fixA = r.data && r.data.fixId;
  ok(r.ok && !!fixA, '库管提议更正　' + (r.msg || ''));
  r = await call('FAKE_keeper', { action: 'qUnitStockDoc', id: lastIn });
  let fa = ((r.data && r.data.fixes) || []).find(f => f._id === fixA);
  ok(fa && fa.status === 'proposed' && fa.effective === false && fa.before === null && fa.after === null && fa.proposal && fa.proposal.after.weight === 44 && fa.stText === '待审批', '待审批的：不算生效、前后数只在 proposal、标「待审批」');
  r = await call('FAKE_admin', { action: 'qUnitStockDoc', id: lastIn });
  fa = ((r.data && r.data.fixes) || []).find(f => f._id === fixA);
  ok(fa && (fa.acts || []).includes('reviewUnitFix') && Array.isArray(fa.actFor) && fa.actFor.length && fa.actFor.every(a => Object.keys(a).sort().join() === 'id,name'), '运维看待审批更正：给审批动作与代审候选（只 id、姓名）');
  r = await call('FAKE_boss', { action: 'qUnitStockFixes', fixId: fixA });
  ok(r.ok && r.data.rows.length === 1 && r.data.rows[0]._id === fixA && (r.data.rows[0].acts || []).includes('reviewUnitFix'), '?fix= 单条读：公司领导读到这条且可审');
  r = await call('FAKE_bossX', { action: 'qUnitStockFixes', fixId: fixA });
  const r2 = await call('FAKE_boss', { action: 'qUnitStockFixes', fixId: 'usf_不存在' });
  ok(!r.ok && !r2.ok && r.msg === r2.msg, '外单位领导读与读不存在：同一句　' + r.msg + '｜' + r2.msg);
  r = await call('FAKE_boss', { action: 'reviewUnitFix', reqId: rq(), fixId: fixA, rev: 0, approve: false, reviewNote: 'FAKE_不对' });
  r = await call('FAKE_keeper', { action: 'qUnitStockDoc', id: lastIn });
  fa = ((r.data && r.data.fixes) || []).find(f => f._id === fixA);
  ok(fa && fa.status === 'rejected' && fa.effective === false && fa.stText === '已拒绝' && fa.after === null, '已拒绝的：不算生效、标「已拒绝」');
  r = await call('FAKE_keeper', { action: 'proposeUnitFix', reqId: rq(), type: 'fix', refId: ref, after: { pieces: 9, weight: 44 }, reason: 'FAKE_再复磅' });
  const fixB = r.data && r.data.fixId;
  r = await call('FAKE_boss', { action: 'reviewUnitFix', reqId: rq(), fixId: fixB, rev: 0, approve: true, reviewNote: '' });
  ok(r.ok, '公司领导批准第二条　' + (r.msg || ''));
  r = await call('FAKE_keeper', { action: 'qUnitStockDoc', id: lastIn });
  const fb = ((r.data && r.data.fixes) || []).find(f => f._id === fixB);
  ok(fb && fb.effective === true && fb.after && fb.after.weight === 44 && fb.before && fb.before.weight === 50 && fb.stText === '' && (fb.acts || []).includes('revokeUnitFix'), '已批的：算生效、带前后数（前＝该规格账面 50 吨）、库管可撤销');

  console.log('\n④ 申请按钮能力按单位下发');
  const cap = async (who, unit) => { const q = await call(who, Object.assign({ action: 'qUnitStockBal' }, unit ? { unit } : {})); return q.ok ? !!(q.data.caps && q.data.caps.submit) : 'fail'; };
  ok(await cap('FAKE_sales', UNIT) === true, '本单位业务经理：caps.submit 为真');
  ok(await cap('FAKE_keeper') === false && await cap('FAKE_boss') === false && await cap('FAKE_bossU', UNIT) === false, '库管、领导：caps.submit 为假');

  console.log('\n⑤ 运维代审出库给候选');
  await inDone([{ spec: SPEC, pieces: 40, weight: 20 }], [{ spec: SPEC, pieces: 40, weight: 20 }]);
  r = await call('FAKE_sales', Object.assign({ action: 'submitUnitOut', reqId: rq(), truck: 'FAKE_车O', rows: [{ spec: SPEC, pieces: 1, weight: 1 }] }, base));
  const outId = r.data && r.data.id;
  r = await call('FAKE_admin', { action: 'qUnitStockDoc', id: outId });
  ok(r.ok && (r.data.acts || []).includes('reviewUnitOut') && Array.isArray(r.data.actFor) && r.data.actFor.some(a => a.id === 'FAKE_bossU'), '运维看待审批出库：给 reviewUnitOut 与候选（本单位领导）');
  r = await call('FAKE_bossU', { action: 'qUnitStockDoc', id: outId });
  ok(r.ok && (r.data.acts || []).includes('reviewUnitOut') && r.data.actFor === undefined, '本单位领导自己审：不给候选');
  finish('d1120');
})().catch(e => { console.error(e); process.exit(1); });
