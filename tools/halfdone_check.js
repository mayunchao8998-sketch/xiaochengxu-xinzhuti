// 2026-09-27 第 84 条（规格-84 历史只读扫描；审核 5et / 5ev / 5ew）：上线前、上线后各跑一次，四类一次跑完、同一截止时点、写五个文件。
//  ① 多车申请写了一半（cust_stock_applies，逐车对 customer_stock_jobs，读 reqResults、reqVerify）
//  ② 历史多车合并通知单（customer_stock_jobs 按通知单文件分组）
//  ③ 补账半截（diff_cases「状态与台账不一致」，逐件读 customer_stock_ledger）
//  ④ 57b 清单：直接用 tools/cust_ledger_check.js 的 scan，不另写一份 lineCheck
// 2026-09-27 U13（第十一轮落实单；Codex X18）：⑤ 多车半翻——主记录已受理、还有车停在 applying 的，整张逐车列出：责任人、安全停止、人工收尾（完整自动恢复后移）
// 只读：本文件不许出现写库调用（d357 按源码核）。不进 cloudfunctions、不上传云端。不输出客户姓名、司机、电话、openid、文件链接全文。
// 任何一次读出错都进该类「没读出来」段，不当空、不当齐；四类没读出来合计为 0 才算扫完（退出码 0），不为 0 退出码 2。
// 2026-09-27 U2（第十一轮落实单）：集合没建不再按 0 件计——判「不具备完整扫描条件」；开扫前扫完后条数对不上判「扫描期间有变动，需停写后重跑」；都退出 2、不出「过」字；有差异退出 3；没跑完 2；口径见 scan_common.js
// 用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/halfdone_check.js --env <云环境 ID> --dir <输出目录>
//   输出目录照操作单放 厂边库/_上线备份/<YYYYMMDD>/84-历史扫描/；密钥用数据库只读子账号，和 E1、E6 同一把、同一次，跑完停用
// 2026-09-27 第 73 条 §一 条件 1：依赖 @cloudbase/node-sdk 3.18.3（经 cust_ledger_check.js 的 initDb；tools/package.json 写死；装法 cd tools && npm ci）
const path = require('path');
const fs = require('fs');
const CUST = require(path.join(__dirname, '..', 'cloudfunctions', 'api', 'custstock.js'));
const LEDGER = require('./cust_ledger_check.js');
const readAll = LEDGER.readAll;
const SC = require('./scan_common.js');
const U12 = require('./u12_multicar_list.js');   // 2026-09-27 U13（第十一轮落实单；Codex X18）：已翻的车照 U12 逐车口径
const NEED = ['customer_stock_jobs', 'cust_stock_applies', 'diff_cases', 'customer_stock_ledger', 'reqResults', 'reqVerify'];   // 2026-09-27 U2：必要集合

const csv = v => { const s = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const row = a => a.map(csv).join(',') + '\n';
const errText = err => String((err && (err.errMsg || err.message)) || err);
const missingCol = err => Number(err && (err.errCode !== undefined ? err.errCode : err.code)) === -502005 || /-502005|collection not exist|DATABASE_COLLECTION_NOT_EXIST/i.test(errText(err));
const ymd = d => { try { const x = new Date(d); return isNaN(x) ? '' : new Date(x.getTime() + 8 * 3600000).toISOString().slice(0, 10); } catch (e) { return ''; } };
const tail12 = s => String(s || '').slice(-12);
const effStatus = j => j.status === 'exception' ? String(j.prevState || '') : String(j.status || '');
const stLabel = j => j.status === 'exception' ? 'exception（' + (j.prevState || '') + '）' : String(j.status || '');
// 2026-09-27 U13（第十一轮落实单；Codex X18）：半翻逐车——[责任人, 安全停止, 人工收尾]
const OWNER = { pending_approval: '签字人', keeper_export: '库管', keeper_confirm: '库管', wenxi_pending: '闻喜库', completed: '无', canceled: '无', rejected: '无' };
function halfCar(m, j, rq) {
  const out = m.direction === 'out';
  if (!j) return ['运维报 Codex', '这车查不到，不补单', '报 Codex，不手工补单、不改主记录'];
  if (j.status === 'applying') {
    let step = '提交人本人在客户存货页点「接着提交」，按原编号把剩下的车翻完';
    if (rq && rq.code === 'verify') step += '；核实件先别判，翻完自动结清';
    if (out) step += '；出库开关关着时翻不过去，停在这里等开';
    step += '；提交人不在的：运维报 Codex，不手改库（已受理的不能整张撤回）';
    return ['提交人本人；不在的运维报 Codex', out ? '内部不显示、不能审不能导出；照占客户可用（按待导出算）' : '内部不显示、不能审不能导出', step];
  }
  const who = OWNER[effStatus(j)] || '报审核';
  return [j.status === 'exception' ? '运维（先按异常处理）' : who, '已翻的车照常办，只动本车', U12.conclude(j)[0]];
}
const tsOf = v => { const t = v && (v instanceof Date ? v.getTime() : new Date(v).getTime()); return isNaN(t) ? 0 : t; };
// 读一类：集合没建回 { missing: true }，别的错抛
async function readCol(db, name, where) {
  try { return { rows: await readAll(db.collection(name).where(where || {})) }; }
  catch (err) { if (missingCol(err)) return { rows: [], missing: true }; throw err; }
}
async function oneById(db, name, id) {
  const g = await db.collection(name).where({ _id: String(id) }).limit(1).get();
  return ((g && g.data) || [])[0] || null;
}

// ① 多车申请写了一半
async function scanApplies(db, ctx) {
  const out = { rows: [], errs: [], missing: [], scanned: 0, bySub: {}, half: [], halfApplies: 0 };   // 2026-09-27 U13
  let ms;
  try { const r = await readCol(db, 'cust_stock_applies'); ms = r.rows; if (r.missing) out.missing.push('cust_stock_applies'); }
  catch (err) { out.errs.push(['①', '（整个集合）', 'cust_stock_applies', errText(err)]); return out; }
  let rvMissing = false, rrMissing = false;
  for (const m of ms) {
    out.scanned++;
    const subs = [], notFlipped = [], mismatch = [];
    const rid = String(m.reqId || String(m._id || '').replace(/^csa_/, ''));
    if (m.state === 'writing' || m.state === 'voiding') subs.push('①a');
    const cars = Array.isArray(m.cars) ? m.cars : [];
    let carErr = false;
    const pairs = [];   // 2026-09-27 U13：逐车留着给 ⑤
    if (cars.length !== Number(m.carTotal)) mismatch.push('车数 ' + cars.length + '≠carTotal ' + m.carTotal);
    for (const c of cars) {
      let j;
      try { j = ctx.jobById ? (ctx.jobById[String(c.jobId)] || null) : await oneById(db, 'customer_stock_jobs', c.jobId); }
      catch (err) { carErr = true; out.errs.push(['①', String(c.jobId || ''), 'customer_stock_jobs', errText(err)]); continue; }
      pairs.push([c, j]);
      const d = CUST.csCarDiff(m, c, j, rid);
      if (d.length) mismatch.push((j ? (j.code || c.jobId) : String(c.jobId || '')) + '：' + d.join('、'));
      if (j && j.status === 'applying' && m.state === 'accepted') notFlipped.push(j.code || String(j._id));
    }
    if (carErr) continue;
    if (notFlipped.length) subs.push('①b');
    if (mismatch.length) subs.push('①c');
    if (m.state === 'accepted' && m.noticeDone !== true) subs.push('①d');
    let rq = null, vIds = [];
    try { rq = await oneById(db, 'reqResults', rid); }
    catch (err) { if (!missingCol(err)) { out.errs.push(['①', rid, 'reqResults', errText(err)]); continue; } rrMissing = true; }   // 2026-09-27 U2：没建记缺失，不再默默当没有
    const stale = rq && rq.code === 'pending' && (Number(rq.atMs) || tsOf(rq.at)) < ctx.cutoff - 60000;
    if (rq && (rq.code === 'error' || rq.code === 'verify' || stale)) subs.push('①e');
    if (rq && rq.code === 'verify') {
      try { const v = await readCol(db, 'reqVerify', { rootReqId: rid, status: 'open' }); if (v.missing) rvMissing = true; vIds = v.rows.map(x => x.code || x._id); }
      catch (err) { out.errs.push(['①', rid, 'reqVerify', errText(err)]); continue; }
    }
    if (!subs.length) continue;
    subs.forEach(s => { out.bySub[s] = (out.bySub[s] || 0) + 1; });
    // 2026-09-27 U13（第十一轮落实单；Codex X18）：⑤ 已受理、有车没翻——整张逐车列
    if (notFlipped.length) {
      out.halfApplies++;
      const flipped = pairs.filter(x => x[1] && x[1].status !== 'applying').length;
      pairs.slice().sort((a, b) => (Number(a[0].seq) || 0) - (Number(b[0].seq) || 0)).forEach(x => {
        const c = x[0], j = x[1], h = halfCar(m, j, rq);
        out.half.push({ cells: [m.applyCode || '', m._id, j ? (j.code || '') : String(c.jobId || ''), c.seq || '', m.direction === 'out' ? '出库' : '入库', m.company || '', j ? stLabel(j) : '查不到',
          !j ? '查不到' : j.status === 'applying' ? '没翻' : '已翻', flipped + ' / ' + pairs.length, rq ? rq.code : '', h[0], h[1], h[2]] });
      });
    }
    // 等谁办（规格 §3）
    const who = [];
    if (subs.indexOf('①a') >= 0) who.push('客户接着提交或整张撤回；客户不在的运维整张撤回');
    if (subs.indexOf('①b') >= 0) who.push('客户接着提交；客户不在的报 Codex（逐车见 84-5）');   // 2026-09-27 U13
    if (subs.indexOf('①c') >= 0) who.push(m.state === 'accepted' ? '报 Codex' : '运维整张撤回');
    if (subs.indexOf('①d') >= 0) who.push('运维电话告知库管 / 签字人');
    if (subs.indexOf('①e') >= 0) who.push('客户转核实，另一位运维判');
    const codex = (subs.indexOf('①c') >= 0 && m.state === 'accepted');
    out.rows.push({ codex: codex, cells: [m.applyCode || '', m._id, m.direction === 'out' ? '出库' : '入库', m.company || '', m.state || '', m.carTotal, subs.join('、'), notFlipped.join('、'), mismatch.join('；'),
      m.noticeDone === true ? '是' : '否', rq ? rq.code : '', vIds.join('、'), who.join('；'), ymd(m.at)] });
  }
  if (rvMissing) out.missing.push('reqVerify');
  if (rrMissing) out.missing.push('reqResults');
  return out;
}

// ② 历史多车合并通知单：同一份文件挂在 ≥2 辆车上
function scanMerged(jobs) {
  const out = { rows: [], errs: [], missing: [], scanned: 0, groups: 0, cars: 0, bySub: {} };
  const byFile = {};
  jobs.filter(j => Number(j.carTotal) > 1).forEach(j => {
    out.scanned++;
    CUST.csNoticesOf(j).forEach(n => { const f = String((n && n.fileID) || ''); if (!f) return; (byFile[f] = byFile[f] || {})[String(j._id)] = { j: j, n: n }; });
  });
  Object.keys(byFile).forEach(f => {
    const g = byFile[f], ids = Object.keys(g);
    if (ids.length < 2) return;
    out.groups++; out.cars += ids.length;
    const totals = ids.map(id => Number(g[id].j.carTotal));
    ids.forEach(id => {
      const j = g[id].j, n = g[id].n, cur = CUST.csCurNotice(CUST.csNoticesOf(j));
      const subs = [];
      const genAt = tsOf(n.at);
      const appliedLater = (Array.isArray(j.versions) ? j.versions : []).some(v => v && v.status === 'applied' && tsOf(v.approveAt || v.at) > genAt);
      if (!cur || cur.fileID !== f || j.noticeGenerated === false || !!j.changePending || appliedLater) subs.push('②a');
      const canceledElse = ids.some(x => x !== id && g[x].j.status === 'canceled') && cur && cur.fileID === f && cur.status === 'active';
      if (totals.some(t => t !== ids.length) || canceledElse) subs.push('②b');
      if (cur && cur.fileID === f && ['wenxi_pending', 'keeper_confirm'].indexOf(effStatus(j)) >= 0) subs.push('②c');
      const bills = Array.isArray(j.wenxiBills) ? j.wenxiBills.length : 0;
      if (bills > 0 || j.status === 'completed') subs.push('②d');
      subs.forEach(s => { out.bySub[s] = (out.bySub[s] || 0) + 1; });
      out.rows.push({ cells: [tail12(f), j.applyCode || '', j.code || '', j.direction === 'out' ? '出库' : '入库', j.company || '', stLabel(j), '第 ' + (n.ver || 1) + ' 版 ' + (n.status || ''),
        cur ? '第 ' + (cur.ver || 1) + ' 版' : '无', subs.join('、'), bills] });
    });
  });
  return out;
}

// ③ 补账半截
async function scanRepair(db, jobById) {
  const out = { rows: [], errs: [], missing: [], scanned: 0, bySub: {} };
  let ds;
  try { const r = await readCol(db, 'diff_cases', { kind: '状态与台账不一致', bizType: 'custstock' }); ds = r.rows; if (r.missing) out.missing.push('diff_cases'); }
  catch (err) { out.errs.push(['③', '（整个集合）', 'diff_cases', errText(err)]); return out; }
  for (const d of ds) {
    out.scanned++;
    const j = jobById[String(d.bizId)] || null;
    if (!j) { out.errs.push(['③', String(d._id), 'customer_stock_jobs', '单 ' + d.bizId + ' 查不到']); continue; }
    let rows;
    try { rows = await readAll(db.collection('customer_stock_ledger').where({ jobId: String(j._id) })); }
    catch (err) { if (missingCol(err)) { if (out.missing.indexOf('customer_stock_ledger') < 0) out.missing.push('customer_stock_ledger'); } else out.errs.push(['③', String(d._id), 'customer_stock_ledger', errText(err)]); continue; }   // 2026-09-27 U2
    const lc = CUST.lineCheck(j, rows), notOk = lc.filter(l => l.state !== '齐');
    const rep = rows.filter(x => x && x.kind === 'repair').length, rev = rows.filter(x => x && x.kind === 'repairRev').length;
    const subs = [];
    if (d.repairRevertPending === true) subs.push('③a');
    if (d.status === 'review' && notOk.length) subs.push('③b');
    if ((rep || rev) && d.status !== 'closed') subs.push('③c');
    if ((d.status === 'open' || d.status === 'review') && notOk.length) subs.push('③d');
    if (!subs.length) continue;
    subs.forEach(s => { out.bySub[s] = (out.bySub[s] || 0) + 1; });
    out.rows.push({ cells: [d.code || '', d._id, j.code || '', j._id, j.direction === 'out' ? '出库' : '入库', j.company || '', d.status || '', d.repairRevertPending === true ? '是（' + (Array.isArray(d.revertIds) ? d.revertIds.length : 0) + ' 条）' : '否',
      rep, rev, notOk.length, j.ledgered === true ? '是' : '否', subs.join('、')] });
  }
  return out;
}

function section(head, part, sumLines) {
  let t = '﻿' + row(head);
  part.rows.forEach(r => { t += row(r.cells); });
  t += '\n没读出来\n' + row(['类别', '对象 _id', '读的集合', '报错原文']);
  part.errs.forEach(e => { t += row(e); });
  (part.missing || []).forEach(c => { t += row(['集合不存在', '', c, '不具备完整扫描条件']); });   // 2026-09-27 U2
  t += '\n本类汇总\n' + sumLines.map(x => row(x)).join('');
  return t;
}
const subLine = (part, keys) => keys.map(k => k + ' ' + (part.bySub[k] || 0)).join(' / ');

async function scan(db0, opt) {
  opt = opt || {};
  const cutoff = opt.now || Date.now();
  const start = Date.now(), pre = await SC.counts(db0, NEED), T = SC.track(db0), db = T.db;   // 2026-09-27 U2
  // 全部客户存货单读一次（① 逐车对、② 分组、③ 找单都用这一份，同一时点）
  let jobs = null, jobErr = null;
  let jobMissing = false;   // 2026-09-27 U2：单集合没建记缺失，不当读失败也不当 0 件
  try { jobs = await readAll(db.collection('customer_stock_jobs').where({})); } catch (err) { if (SC.missingCol(err)) { jobMissing = true; jobs = []; } else jobErr = errText(err); }
  const jobById = {}; (jobs || []).forEach(j => { jobById[String(j._id)] = j; });
  const p1 = jobs ? await scanApplies(db, { cutoff: cutoff, jobById: jobById }) : { rows: [], errs: [['①', '（整个集合）', 'customer_stock_jobs', jobErr]], missing: [], scanned: 0, bySub: {}, half: [], halfApplies: 0 };
  const p2 = jobs ? scanMerged(jobs) : { rows: [], errs: [['②', '（整个集合）', 'customer_stock_jobs', jobErr]], missing: [], scanned: 0, groups: 0, cars: 0, bySub: {} };
  const p3 = jobs ? await scanRepair(db, jobById) : { rows: [], errs: [['③', '（整个集合）', 'customer_stock_jobs', jobErr]], missing: [], scanned: 0, bySub: {} };
  let p4;
  try { p4 = await LEDGER.scan(db, { inner: true }); } catch (err) { p4 = { lines: [], errs: [{ code: '（整个集合）', id: 'customer_stock_jobs', err: errText(err) }], sum: { jobs: 0, badJobs: 0, badLines: 0, errJobs: 1, bySub: {} }, text: '﻿没跑完：' + errText(err) + '\n' }; }
  const files = {};
  files['84-1-多车申请.csv'] = section(['申请号', '主记录 _id', '方向', '客户公司', 'state', '车数', '子项', '没翻的车', '对不上的车及哪一项', 'noticeDone', 'reqResults.code', '核实件号', '等谁办', '提交日期'], p1,
    [['扫了', p1.scanned + ' 张'], ['命中', p1.rows.length + ' 张'], ['子项', subLine(p1, ['①a', '①b', '①c', '①d', '①e'])], ['没读出来', p1.errs.length + ' 条']]);
  files['84-2-合并通知单.csv'] = section(['文件末 12 位', '申请号', '按车单号', '方向', '客户公司', 'status', '这张在该车', '该车当前版', '子项', '闻喜库凭证条数'], p2,
    [['扫了', p2.scanned + ' 车'], ['合并通知单', p2.groups + ' 张 / ' + p2.cars + ' 车'], ['子项', subLine(p2, ['②a', '②b', '②c', '②d'])], ['没读出来', p2.errs.length + ' 条']]);
  files['84-3-补账半截.csv'] = section(['差异号', '差异 _id', '单号', '单 _id', '方向', '客户公司', '差异 status', 'repairRevertPending', 'repair 行数', 'repairRev 行数', '不齐行数', '单上已入账', '子项'], p3,
    [['扫了', p3.scanned + ' 件'], ['命中', p3.rows.length + ' 件'], ['子项', subLine(p3, ['③a', '③b', '③c', '③d'])], ['没读出来', p3.errs.length + ' 条']]);
  files['84-4-57b清单.csv'] = p4.text;
  // 2026-09-27 U13（第十一轮落实单；Codex X18）：⑤ 多车半翻逐车；读错、缺集合同 ①（同一次读）
  const halfNot = p1.half.filter(r => r.cells[7] === '没翻').length;
  files['84-5-多车半翻.csv'] = section(['申请号', '主记录 _id', '按车单号', '第几车', '方向', '客户公司', '车状态', '翻没翻', '已翻 / 共几车', 'reqResults.code', '责任人', '安全停止', '人工收尾'],
    { rows: p1.half, errs: p1.errs, missing: p1.missing }, [['半翻申请', p1.halfApplies + ' 张'], ['逐车', p1.half.length + ' 车'], ['没翻', halfNot + ' 车'], ['没读出来', p1.errs.length + ' 条']]);
  const errN = [p1.errs.length, p2.errs.length, p3.errs.length, p4.sum.errJobs];
  const codex = p1.rows.filter(r => r.codex).map(r => r.cells);
  // 2026-09-27 U2：扫完再数一次必要集合，出起止时刻、水位、四栏
  const post = await SC.counts(db0, NEED), end = Date.now();
  const miss = [...new Set([].concat(jobMissing ? ['customer_stock_jobs'] : [], p1.missing, p2.missing, p3.missing, p4.missing || []))];
  const errTotal = errN.reduce((a, b) => a + b, 0);
  const v = SC.verdict({ need: NEED, pre: pre, post: post, missing: miss, errTotal: errTotal, hits: p1.rows.length + p2.groups + p3.rows.length + p4.sum.badLines, water: T.water, start: start, end: end });
  let s = '84 历史只读扫描汇总\n脚本提交号,' + (opt.commit || '') + '\n\n';
  s += '① 多车申请,' + p1.rows.length + ' 张（' + subLine(p1, ['①a', '①b', '①c', '①d', '①e']) + '）\n';
  s += '② 合并通知单,' + p2.groups + ' 张 ' + p2.cars + ' 车（' + subLine(p2, ['②a', '②b', '②c', '②d']) + '）\n';
  s += '③ 补账半截,' + p3.rows.length + ' 件（' + subLine(p3, ['③a', '③b', '③c', '③d']) + '）\n';
  s += '④ 57b 清单,' + p4.sum.badLines + ' 行\n';
  s += '⑤ 多车半翻,' + p1.halfApplies + ' 张 ' + p1.half.length + ' 车（没翻 ' + halfNot + ' 车）\n';   // 2026-09-27 U13
  s += '没读出来,① ' + errN[0] + ' / ② ' + errN[1] + ' / ③ ' + errN[2] + ' / ④ ' + errN[3] + '，合计 ' + errN.reduce((a, b) => a + b, 0) + '\n';
  s += v.text;
  s += '\n报 Codex\n申请号,主记录 _id,客户公司,范围\n';
  codex.forEach(c => { s += row([c[0], c[1], c[3], '已受理的申请车对不上：' + c[8]]); });
  s += '\n交审核：84 ' + v.label + '  ' + SC.bj(start).slice(11) + '～' + SC.bj(end).slice(11) + '  ① ' + p1.rows.length + ' 张（' + subLine(p1, ['a', 'b', 'c', 'd', 'e'].map(x => '①' + x)) + '）② ' + p2.groups + ' 张 ' + p2.cars + ' 车 ③ ' + p3.rows.length + ' 件 ④ ' + p4.sum.badLines + ' 行 ⑤ ' + p1.halfApplies + ' 张 ' + halfNot + ' 车没翻  没读出来 ' + errN.reduce((a, b) => a + b, 0) + '  报 Codex ' + codex.length + ' 件\n';
  files['84-汇总.txt'] = '﻿' + s;
  return { p1, p2, p3, p4, errN, errTotal: errTotal, codex, files, cutoff, exit: v.exit, verdict: v };
}
module.exports = { scan };

if (require.main === module) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
  const dir = arg('--dir');
  const db = dir ? LEDGER.initDb(arg('--env')) : null;
  if (!db) { console.error('用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/halfdone_check.js --env <云环境 ID> --dir <输出目录>（密钥用数据库只读子账号，跑完停用）'); process.exit(1); }
  let commit = '';
  try { commit = require('child_process').execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim(); } catch (e) {}
  scan(db, { commit: commit }).then(r => {
    fs.mkdirSync(dir, { recursive: true });
    Object.keys(r.files).forEach(f => fs.writeFileSync(path.join(dir, f), r.files[f]));
    console.log(r.files['84-汇总.txt'].replace(/^﻿/, ''));
    process.exit(r.exit);   // 2026-09-27 U2
  }).catch(e => { console.error('没跑完，作废重跑：', e && (e.errMsg || e.message)); process.exit(2); });
}
