'use strict';
// API入口已认人；此层只注入服务器依赖，不接受前端角色、授权表或文件ID。
const U = require('./unitstock'), OU = require('./orgunits'), OD = require('./orgdoc.js'), PII = require('./pii');
const TB = require('./twobooks.js');
const { ymdOk } = require('./bjday');
const { specKey } = require('./speckey');
const READS = ['qUnitStockBal', 'qUnitStockJobs', 'qUnitStockDoc', 'qUnitStockLedger', 'qUnitStockFixes', 'qUnitStockDiffs'];
const WRITES = ['submitUnitIn', 'submitUnitOut', 'checkUnitIn', 'returnUnitIn', 'confirmUnitIn', 'cancelUnitIn', 'resubmitUnitIn',
  'resubmitUnitOut', 'reviewUnitOut', 'cancelUnitOut', 'exportUnitOut', 'confirmUnitOut', 'proposeUnitOpening', 'proposeUnitFix',
  'reviewUnitFix', 'reportUnitDiff', 'resolveUnitDiff', 'reviewUnitDiff', 'proposeUnitClose', 'reviewUnitClose', 'proposeUnitRetake', 'reviewUnitRetake', 'confirmUnitQty'];
function granted(me, purpose) {
  if (me && me.role === 'admin') return U.US_UNITS.slice();   // 10-29 用户令：运维全部功能可用，看和提交都给全部内部单位
  const field = purpose === 'submit' ? 'unitStockSubmitUnits' : 'unitStockReadUnits';
  const extra = Array.isArray(me[field]) ? me[field] : [];
  const two = TB.tradeTwo(me) && me.role !== 'sales' ? [TB.HQ_UNIT] : [];   // 业务经理不在此放行（本部只经本人名下单、计划）   // 问1025：贸易分公司四岗天然读／提本部（贸易两账），不含集采
  return [...new Set([me.orgUnit].concat(extra, two).filter(x => U.US_UNITS.includes(x)))];
}
function create(d) {
  const active = me => !!me && me.status === 'active' && me.loggedOut !== true;
  const ids = me => [me._openid, me.uid, me.oldOpenid].concat(me.retiredOpenids || []).filter(Boolean).map(String);
  const service = U.createService({ db: d.db, isActive: active, idsOf: ids, authorizedUnits: granted,
    canReviewUnit: (me, unit) => active(me) && me.role === 'boss' && (OD.docScopeOf(me) === null || me.orgUnit === unit),   // 2026-11-03 问499 修补三：全公司＝docScopeOf 同源
    isTop: me => active(me) && me.role === 'boss' && OD.docScopeOf(me) === null,
    normDrvPhone: d.normDrvPhone, badDrvPhone: d.badDrvPhone, now: () => new Date(), bjDay: d.today,
    maskText: PII.maskText, maskPhone: PII.maskPhone,
    canFullPii: (me, mine) => PII.canFullPii(me, { mine }, 'unitstock'),
    wxFilesOk: (job, files) => files.every(f => typeof f === 'string' && /^cloud:\/\/[^/]+\//.test(f) && f.includes('/wenxi/' + job.code + '/')),
    docAbsentErr: d.docAbsentErr,
    reviewersForUnit: d.reviewersForUnit, reviewerNames: d.reviewerNames,
    worthBySpec: d.worthBySpec,   // 问385 G3／问386①：库存明细本部货值（只本部）
    closeFilesOk: (job, files) => Array.isArray(files) && files.length > 0 && files.every(f => typeof f === 'string' && /^cloud:\/\/[^/]+\//.test(f) && f.includes('/unit_stock_close/' + job.code + '/')),
    nextCode: async (tx, direction, id, date) => {
      const day = date || d.today(); if (!ymdOk(day)) throw Error('UNITSTOCK_DATE');
      const prefix = direction === 'in' ? 'DW-RK-' : 'DW-CK-', key = prefix + day.replace(/-/g, '');
      let r;
      try { r = await tx.collection('counters').doc(key).get(); }
      catch (e) { if (!d.docAbsentErr(e)) throw e; }
      const old = r && r.data, seq = old ? old.seq + 1 : 1;
      if (!Number.isSafeInteger(seq) || seq <= 0 || seq > 999) throw Error('UNITSTOCK_CODE_RANGE');
      if (old) await tx.collection('counters').doc(key).update({ data: { seq } });
      else await tx.collection('counters').add({ data: { _id: key, seq } });
      return key + '-' + String(seq).padStart(3, '0');
    },
    createNotice: async (tx, job, me) => {
      // 只使用事务内权威批准快照；任意前端noticeFileID不进入这里。
      const XLSX = d.XLSX;
      if (!XLSX || !d.upload) throw Error('UNITSTOCK_NOTICE_DEPENDENCY');
      const rows = job.approvedRows;
      if (!Array.isArray(rows) || !rows.length) throw Error('UNITSTOCK_NOTICE_ROWS');
      const aoa = [['单位寄存货提货通知单'], ['单号', job.code, '单位', job.unit],
        ['业务日期', job.date, '车号', job.truck], ['司机', job.driver, '联系电话', job.driverPhone],
        ['规格', '件数', '吨数']].concat(rows.map(x => [x.spec, x.pieces, x.weight]));
      aoa.push(['合计', rows.reduce((n, x) => n + x.pieces, 0), rows.reduce((n, x) => n + Math.round(x.weight * 1000), 0) / 1000]);
      const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(aoa), '寄存提货通知单');
      const fileContent = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
      const cloudPath = 'unit_stock_notice/' + job._id + '/v' + job.rev + '.xlsx';
      const up = await d.upload({ cloudPath, fileContent });
      if (!up || typeof up.fileID !== 'string' || !up.fileID.startsWith('cloud://')) throw Error('UNITSTOCK_NOTICE_UPLOAD');
      return { jobId: job._id, rev: job.rev, fileID: up.fileID, qrScene: 'us_' + job._id };
    }
  });
  return { taskProjection: (me, kind, obj) => {
    if (!active(me) || me.role === 'boss' && !OU.ORG_UNITS.includes(me.orgUnit)) return null;
    return service.taskProjection(me, kind, obj);
  }, readable: async (me, kind, id) => {
    // 10-10 U路：通知行与直达共用读闸；无权与不存在同为 false
    if (!active(me) || me.role === 'boss' && !OU.ORG_UNITS.includes(me.orgUnit)) return false;
    return service.readable(me, kind, id);
  }, todoCount: async me => {
    if (!active(me) || me.role === 'boss' && !OU.ORG_UNITS.includes(me.orgUnit)) return 0;
    return service.todoCount(me);
  }, execute: async (action, me, event) => {
    if (!active(me)) throw Error('账号未启用');
    if (me.role === 'boss' && !OU.ORG_UNITS.includes(me.orgUnit)) throw Error('无权限或不存在');
    const e = Object.assign({}, event);
    if (e.seenRev !== undefined) { if (e.rev !== undefined && e.rev !== e.seenRev) throw Error('版本不一致'); e.rev = e.seenRev; }
    return service.execute(action, me, e);
  }, uploadWenxi: async (me, event) => {
    const reject = text => { throw new U.UnitStockError(text); };
    if (!active(me) || !['wenxi', 'admin'].includes(me.role)) reject('无权限或不存在');
    const external = String(event.id || '');
    if (!external.startsWith('us_usj_')) reject('无权限或不存在');
    let record;
    try { record = await d.db.collection(U.COL.jobs).doc(external.slice(3)).get(); }
    catch (err) { if (!d.docAbsentErr(err)) throw err; }
    const j = record && record.data;
    if (!j || j.direction !== 'out' || !j.exported || !U.US_UNITS.includes(j.unit)) reject('无权限或不存在');
    if (String(event.truck || '') !== j.truck) reject('车号不属于本单');
    const group = new Map();
    for (const row of j.approvedRows || []) {
      const key = specKey(row.spec), old = group.get(key) || {spec:row.spec,pieces:0,milli:0};
      old.pieces += row.pieces; old.milli += Math.round(row.weight * 1000); group.set(key, old);
    }
    const collect = (rows, field, integer) => {
      if (!Array.isArray(rows)) reject('数量格式不对');
      const map = new Map();
      for (const row of rows) {
        const key = specKey(row && row.spec), n = row && row[field];
        if (!group.has(key) || typeof n !== 'number' || !Number.isFinite(n) || n < 0 || (integer && !Number.isInteger(n))) reject('数量不对，请检查');
        const value = integer ? n : Math.round(n * 1000);
        const sum = (map.get(key) || 0) + value;
        if (!Number.isSafeInteger(sum)) reject('数量不对，请检查'); map.set(key, sum);
      }
      return map;
    };
    const pieces = collect(event.pieces || [], 'pieces', true), weights = collect(event.weights || [], 'weight', false);
    const actualRows = [...group.entries()].map(([key, row]) => {
      if (!pieces.has(key) && !weights.has(key)) reject('请填写本规格现场数量');
      // 0017：缺项为现场未核，不能以0或批准比例伪造；核心先存资料，库管补核后才结转。
      return {spec:row.spec,pieces:pieces.has(key)?pieces.get(key):null,weight:weights.has(key)?weights.get(key)/1000:null};
    });
    // 旧闻喜页不传业务rev。以此处权威读数作CAS，事务再核状态和版本；并发不能覆盖。
    return service.execute('uploadWenxiBill', me, {id:external,rev:j.rev,reqId:event.reqId,actualRows,
      files:[event.bill,event.stamp,event.head,event.tail]});
  }, granted };
}
module.exports = { create, READS, WRITES, granted, UnitStockError: U.UnitStockError, COL: U.COL, unitWxTaskOf: U.unitWxTaskOf };
