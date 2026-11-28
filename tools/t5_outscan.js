// 2026-09-27 T5③（Codex 第十轮 §二.1；落实单 T5）：客户存货出库关闸前后各跑一次的只读扫描，四类一次跑完、同一截止时点。
//  1 历史半成品：出库申请写了一半（cust_stock_applies writing / voiding）、单还在 applying、已受理还没导通知单（keeper_export 无当前通知单）
//  2 已导出的通知单：出库单当前通知单有效、车还没到闻喜库（keeper_export）
//  3 在途车辆：wenxi_pending / keeper_confirm（exception 看 prevState）
//  4 未核差异：diff_cases bizType custstock、status open / review
// 已经发出去的文件不会因关入口自动失效：2、3 两类另出「通知库管」「通知闻喜库」两份清单，逐单核单停放或换单。
// 只读：本文件不许出现写库调用（d423 按源码核）。不进 cloudfunctions、不上传云端。不输出客户姓名、司机、电话、openid、文件链接全文。
// 任何一次读出错都进该类「没读出来」段，不当空、不当齐。
// 2026-09-27 U2：集合没建判「不具备完整扫描条件」、开扫前扫完后条数对不上判「扫描期间有变动，需停写后重跑」，都退出 2、不出「过」字；有差异退出 3；起止时刻、各集合水位、四栏见 scan_common.js
// 用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/t5_outscan.js --env <云环境 ID> --dir <输出目录>
//   密钥用数据库只读子账号，和 84 扫描同一把，跑完停用；依赖同 halfdone_check.js（cd tools && npm ci）
const path = require('path');
const fs = require('fs');
const CUST = require(path.join(__dirname, '..', 'cloudfunctions', 'api', 'custstock.js'));
const LEDGER = require('./cust_ledger_check.js');
const SC = require('./scan_common.js');
const NEED = ['customer_stock_jobs', 'cust_stock_applies', 'diff_cases'];   // 2026-09-27 U2：必要集合
const readAll = LEDGER.readAll;

const csv = v => { const s = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const row = a => a.map(csv).join(',') + '\n';
const errText = err => String((err && (err.errMsg || err.message)) || err);
const missingCol = err => Number(err && (err.errCode !== undefined ? err.errCode : err.code)) === -502005 || /-502005|collection not exist|DATABASE_COLLECTION_NOT_EXIST/i.test(errText(err));
const ymd = d => { try { const x = new Date(d); return isNaN(x) ? '' : new Date(x.getTime() + 8 * 3600000).toISOString().slice(0, 10); } catch (e) { return ''; } };
const tail12 = s => String(s || '').slice(-12);
const effStatus = j => j.status === 'exception' ? String(j.prevState || '') : String(j.status || '');
const stLabel = j => j.status === 'exception' ? 'exception（' + (j.prevState || '') + '）' : String(j.status || '');
const dirText = j => j.direction === 'out' ? '出库' : '入库';
async function readCol(db, name, where) {
  try { return { rows: await readAll(db.collection(name).where(where || {})) }; }
  catch (err) { if (missingCol(err)) return { rows: [], missing: true }; throw err; }
}
const part = () => ({ rows: [], errs: [], missing: [], bySub: {} });
const hit = (p, sub, cells) => { p.bySub[sub] = (p.bySub[sub] || 0) + 1; p.rows.push({ sub: sub, cells: cells }); };
// 2026-09-27 口径审 5cf7bc8 ③：停用中（voiding）的通知单也算已发出、还没确认失效——不当「没导通知单」，版次照列、标停用中
const curOf = j => { const c = CUST.csCurNotice(CUST.csNoticesOf(j)); return c && (c.status === 'active' || c.status === 'voiding') ? c : null; };
const verText = n => n ? '第 ' + (n.ver || 1) + ' 版 …' + tail12(n.fileID) + (n.status === 'voiding' ? '（停用中）' : '') : '无';

async function scan(db0, opt) {
  opt = opt || {};
  const cutoff = opt.now || Date.now();
  const start = Date.now(), pre = await SC.counts(db0, NEED), T = SC.track(db0), db = T.db;   // 2026-09-27 U2
  const p1 = part(), p2 = part(), p3 = part(), p4 = part();
  let jobs = null;
  try { const r = await readCol(db, 'customer_stock_jobs'); jobs = r.rows; if (r.missing) [p1, p2, p3, p4].forEach(p => p.missing.push('customer_stock_jobs')); }
  catch (err) { [['1', p1], ['2', p2], ['3', p3], ['4', p4]].forEach(x => x[1].errs.push([x[0], '（整个集合）', 'customer_stock_jobs', errText(err)])); }
  const jobById = {}; (jobs || []).forEach(j => { jobById[String(j._id)] = j; });
  const outs = (jobs || []).filter(j => j && j.direction === 'out');

  // 1 历史半成品
  try {
    const r = await readCol(db, 'cust_stock_applies', { direction: 'out' });
    if (r.missing) p1.missing.push('cust_stock_applies');
    r.rows.filter(m => m.state === 'writing' || m.state === 'voiding').forEach(m => hit(p1, '1a', ['申请写了一半', m.applyCode || '', m._id, m.company || '', m.state, m.carTotal, '', '申请写了一半，运维可整张撤回', ymd(m.at)]));
  } catch (err) { p1.errs.push(['1', '（整个集合）', 'cust_stock_applies', errText(err)]); }
  if (jobs) outs.forEach(j => {
    const st = effStatus(j);
    if (st === 'applying') hit(p1, '1b', ['单停在待提交', j.applyCode || '', j._id, j.company || '', stLabel(j), j.carTotal || 1, j.code || '', '停放；开闸后客户接着提交或撤回', ymd(j.createdAt || j.at)]);
    else if (st === 'keeper_export' && !curOf(j)) hit(p1, '1c', ['已受理没导通知单', j.applyCode || '', j._id, j.company || '', stLabel(j), j.carTotal || 1, j.code || '', '停放；库管不导通知单，开闸后照常', ymd(j.createdAt || j.at)]);
  });
  // 2 已导出的通知单（车还没到闻喜库）
  const tellK = [], tellW = [];
  if (jobs) outs.forEach(j => {
    const n = curOf(j);
    if (!n || effStatus(j) !== 'keeper_export') return;
    const todo = n.status === 'voiding' ? '等闻喜库确认停用；没装车的不装' : '核单停放：这张通知单先不装车；开闸后照原单办或库管换单';   // 2026-09-27 审核 5gv 定稿
    hit(p2, '2', [j.code || '', j._id, j.company || '', stLabel(j), verText(n), ymd(n.at), todo]);
    tellK.push([j.code || '', j.company || '', '已导出未到闻喜库', verText(n), todo]);
    tellW.push([j.code || '', j.company || '', '已导出未到闻喜库', verText(n), todo]);
  });
  // 3 在途车辆
  if (jobs) outs.forEach(j => {
    const st = effStatus(j);
    if (st !== 'wenxi_pending' && st !== 'keeper_confirm') return;
    const n = curOf(j), bills = Array.isArray(j.wenxiBills) ? j.wenxiBills.length : 0;
    const todo = st === 'wenxi_pending' ? '闻喜库核单：还没装车的先不装；已装车、已出库的照实回传，不当拒绝' : '库管核单：货已出闻喜库，事实照记；确认关着，开闸后再确认，不当拒绝';   // 2026-09-27 审核 5gv 定稿（T5⑤ 已发生的事实留存）
    hit(p3, st === 'wenxi_pending' ? '3a' : '3b', [j.code || '', j._id, j.company || '', stLabel(j), verText(n), bills, j.pauseAgreed ? '是' : '否', todo]);
    tellK.push([j.code || '', j.company || '', st === 'wenxi_pending' ? '在途·待闻喜库' : '在途·待库管确认', verText(n), todo]);
    tellW.push([j.code || '', j.company || '', st === 'wenxi_pending' ? '在途·待闻喜库' : '在途·待库管确认', verText(n), todo]);
  });
  // 4 未核差异
  try {
    const r = await readCol(db, 'diff_cases', { bizType: 'custstock' });
    if (r.missing) p4.missing.push('diff_cases');
    r.rows.filter(d => d.status === 'open' || d.status === 'review').forEach(d => {
      const j = jobById[String(d.bizId)] || null;
      if (jobs && !j) { p4.errs.push(['4', String(d._id), 'customer_stock_jobs', '单 ' + d.bizId + ' 查不到']); return; }
      const out = !!(j && j.direction === 'out');
      const todo = d.kind === '转人工' ? '库管人工核对后关差异' : (out ? '库管核对差异' : '库管核对后关差异');
      hit(p4, out ? '4a' : '4b', [d.code || '', d._id, d.kind || '', d.status, j ? (j.code || '') : '', j ? dirText(j) : '', j ? (j.company || '') : '', j ? stLabel(j) : '', todo, ymd(d.createdAt || d.at)]);
      if (out) tellK.push([j.code || '', j.company || '', '未核差异 ' + (d.code || d._id), '', todo]);
    });
  } catch (err) { p4.errs.push(['4', '（整个集合）', 'diff_cases', errText(err)]); }

  const errN = [p1.errs.length, p2.errs.length, p3.errs.length, p4.errs.length];
  const errTotal = errN.reduce((a, b) => a + b, 0);
  const subLine = (p, keys) => keys.map(k => k + ' ' + (p.bySub[k] || 0)).join(' / ');
  const section = (head, p, sum) => {
    let t = '﻿' + row(head);
    p.rows.forEach(r => { t += row(r.cells); });
    t += '\n没读出来\n' + row(['类别', '对象 _id', '读的集合', '报错原文']);
    p.errs.forEach(e => { t += row(e); });
    p.missing.forEach(c => { t += row(['集合不存在', '', c, '不具备完整扫描条件']); });   // 2026-09-27 U2
    return t + '\n本类汇总\n' + row(['命中', p.rows.length + ' 件']) + row(['子项', sum]) + row(['没读出来', p.errs.length + ' 条']);
  };
  const tell = (list, who) => {
    let t = '﻿' + row(['单号', '客户公司', '哪一类', '当前通知单', '要' + who + '做的']);
    list.forEach(x => { t += row(x); });
    if (errTotal) t += '\n' + row(['清单不全', '没读出来 ' + errTotal + ' 条，补跑齐之前不能当已通知完']);
    return t;
  };
  const files = {};
  files['t5-1-历史半成品.csv'] = section(['哪种', '申请号', '_id', '客户公司', '状态', '车数', '按车单号', '处置', '日期'], p1, subLine(p1, ['1a', '1b', '1c']));
  files['t5-2-已导出通知单.csv'] = section(['按车单号', '_id', '客户公司', '状态', '当前通知单', '导出日期', '处置'], p2, subLine(p2, ['2']));
  files['t5-3-在途车辆.csv'] = section(['按车单号', '_id', '客户公司', '状态', '当前通知单', '闻喜库凭证条数', '已同意暂停', '处置'], p3, subLine(p3, ['3a', '3b']));
  files['t5-4-未核差异.csv'] = section(['差异号', '_id', '差异类别', '差异状态', '单号', '方向', '客户公司', '单状态', '处置', '日期'], p4, subLine(p4, ['4a', '4b']));
  files['t5-通知库管.csv'] = tell(tellK, '库管');
  files['t5-通知闻喜库.csv'] = tell(tellW, '闻喜库');
  // 2026-09-27 U2：扫完再数一次必要集合，出起止时刻、水位、四栏
  const post = await SC.counts(db0, NEED), end = Date.now();
  const miss = [...new Set([].concat(p1.missing, p2.missing, p3.missing, p4.missing))];
  const v = SC.verdict({ need: NEED, pre: pre, post: post, missing: miss, errTotal: errTotal, hits: p1.rows.length + p2.rows.length + p3.rows.length + p4.rows.length, water: T.water, start: start, end: end });
  let s = 'T5③ 客户存货出库关闸只读扫描汇总\n脚本提交号,' + (opt.commit || '') + '\n\n';
  s += '1 历史半成品,' + p1.rows.length + ' 件（' + subLine(p1, ['1a', '1b', '1c']) + '）\n';
  s += '2 已导出通知单,' + p2.rows.length + ' 件\n';
  s += '3 在途车辆,' + p3.rows.length + ' 车（' + subLine(p3, ['3a', '3b']) + '）\n';
  s += '4 未核差异,' + p4.rows.length + ' 件（' + subLine(p4, ['4a', '4b']) + '）\n';
  s += '通知库管,' + tellK.length + ' 条\n通知闻喜库,' + tellW.length + ' 条\n';
  s += '没读出来,1 ' + errN[0] + ' / 2 ' + errN[1] + ' / 3 ' + errN[2] + ' / 4 ' + errN[3] + '，合计 ' + errTotal + '\n';
  s += v.text;
  s += '\n交审核：T5③ ' + v.label + '  ' + SC.bj(start).slice(11) + '～' + SC.bj(end).slice(11) + '  半成品 ' + p1.rows.length + ' 已导出 ' + p2.rows.length + ' 在途 ' + p3.rows.length + ' 差异 ' + p4.rows.length + '  通知库管 ' + tellK.length + ' 闻喜库 ' + tellW.length + '  没读出来 ' + errTotal + '\n';
  files['t5-汇总.txt'] = '﻿' + s;
  return { p1, p2, p3, p4, tellK, tellW, errN, errTotal, files, cutoff, exit: v.exit, verdict: v };
}
module.exports = { scan };

if (require.main === module) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
  const dir = arg('--dir');
  const db = dir ? LEDGER.initDb(arg('--env')) : null;
  if (!db) { console.error('用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/t5_outscan.js --env <云环境 ID> --dir <输出目录>（密钥用数据库只读子账号，跑完停用）'); process.exit(1); }
  let commit = '';
  try { commit = require('child_process').execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim(); } catch (e) {}
  scan(db, { commit: commit }).then(r => {
    fs.mkdirSync(dir, { recursive: true });
    Object.keys(r.files).forEach(f => fs.writeFileSync(path.join(dir, f), r.files[f]));
    console.log(r.files['t5-汇总.txt'].replace(/^﻿/, ''));
    process.exit(r.exit);   // 2026-09-27 U2
  }).catch(e => { console.error('没跑完，作废重跑：', e && (e.errMsg || e.message)); process.exit(2); });   // 2026-09-27 U2
}
