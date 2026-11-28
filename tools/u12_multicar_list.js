// 2026-09-27 U12（第十一轮落实单；Codex X9）：历史多车逐车列出——五把开关关着时每一车怎么安全办、还是停止放行。
//  范围：customer_stock_jobs 里同申请号、同公司（companyKey，和 api writeGate 同一口径）≥2 车的，或单上 carTotal>1 的，逐车一行。
//  通知单类别：noticeCars 为 1 的是单车单；有 noticeFileID、noticeCars 不是 1 的是合并单或旧单未标（合并开关关着导出会被拒，先逐车重新生成）；没有 noticeFileID 的是无。
//  处理结论按状态（exception 看 prevState）：见 CONC。「需要有人办」的车数算差异件数（退出 3）。
// 只读：本文件不许出现写库调用（d442 按源码核）。不进 cloudfunctions、不上传云端。不输出客户姓名、司机、电话、openid、文件链接全文。
// 读错进「没读出来」段；集合没建判不具备完整扫描条件；都退出 2、不出「过」字。口径见 scan_common.js
// 用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/u12_multicar_list.js --env <云环境 ID> --dir <输出目录>
//   密钥用数据库只读子账号，和 84 扫描同一把，跑完停用；依赖同 halfdone_check.js（cd tools && npm ci）
const path = require('path');
const fs = require('fs');
const LEDGER = require('./cust_ledger_check.js');
const SC = require('./scan_common.js');
const NEED = ['customer_stock_jobs'];
const readAll = LEDGER.readAll;

const csv = v => { const s = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const row = a => a.map(csv).join(',') + '\n';
const tail12 = s => String(s || '').slice(-12);
const coKey = j => typeof j.companyKey === 'string' ? j.companyKey : '';
const effStatus = j => j.status === 'exception' ? String(j.prevState || '') : String(j.status || '');
const stLabel = j => j.status === 'exception' ? 'exception（' + (j.prevState || '') + '）' : String(j.status || '');
const kindOf = j => !j.noticeFileID ? '无' : Number(j.noticeCars) === 1 ? '单车单' : '合并单或旧单未标';
// 处理结论：[结论, 需要有人办]
function conclude(j) {
  const s = effStatus(j), out = j.direction === 'out', k = kindOf(j);
  let c;
  if (s === 'completed') c = ['已办结不动', false];
  else if (s === 'canceled' || s === 'rejected') c = ['已终止不动', false];
  else if (s === 'applying') c = ['未受理，交 84 ① 多车申请那份处理', true];
  else if (s === 'pending_approval') c = ['审一车会连带同申请待审的兄弟车一起过，之后逐车生成、导出', true];
  else if (s === 'keeper_export') c = k === '单车单' ? ['可逐车导出', true] : k === '无' ? ['先逐车生成通知单', true] : ['逐车重新生成通知单后导出（拿这份单导出会被拒）', true];
  else if (s === 'wenxi_pending') c = [out ? '闻喜库按车上传只动本车；出库照记，停在待库管确认' : '闻喜库按车上传只动本车', true];
  else if (s === 'keeper_confirm') c = out ? ['停止放行（客户存货出库关着，库管确认被拒）', true] : ['库管按车确认，台账只记本车', true];
  else c = ['状态认不出，报审核', true];
  if (j.status === 'exception') c = ['先按异常处理，解除后：' + c[0], true];
  return c;
}

async function scan(db0, opt) {
  opt = opt || {};
  const start = Date.now(), pre = await SC.counts(db0, NEED), T = SC.track(db0), db = T.db;
  const errs = [], missing = [];
  let jobs = [];
  try { jobs = await readAll(db.collection('customer_stock_jobs').where({})); }
  catch (err) { if (SC.missingCol(err)) missing.push('customer_stock_jobs'); else errs.push(['（整个集合）', 'customer_stock_jobs', SC.errText(err)]); }
  const groups = {};
  jobs.forEach(j => { if (!j || !j.applyCode) return; const g = String(j.applyCode) + '\u0001' + coKey(j); (groups[g] = groups[g] || []).push(j); });
  const rows = [], byConc = {};
  let need = 0;
  Object.keys(groups).sort().forEach(g => {
    const cars = groups[g];
    if (cars.length < 2 && !(Number(cars[0].carTotal) > 1)) return;
    cars.sort((a, b) => (Number(a.carSeq) || 0) - (Number(b.carSeq) || 0) || String(a.code || '').localeCompare(String(b.code || '')));
    cars.forEach(j => {
      const c = conclude(j);
      if (c[1]) need++;
      byConc[c[0]] = (byConc[c[0]] || 0) + 1;
      rows.push([j.applyCode || '', j.code || '', j.direction === 'out' ? '出库' : '入库', j.company || '', stLabel(j), cars.length + ' / ' + (j.carTotal || ''), j.carSeq || '', kindOf(j), tail12(j.noticeFileID), c[0], c[1] ? '是' : '否']);
    });
  });
  const post = await SC.counts(db0, NEED), end = Date.now();
  const v = SC.verdict({ need: NEED, pre: pre, post: post, missing: missing, errTotal: errs.length, hits: need, water: T.water, start: start, end: end });
  let t = '﻿' + row(['申请号', '按车单号', '方向', '客户公司', '状态', '车数（库里 / 单上）', '第几车', '通知单类别', '文件末 12 位', '处理结论', '需要有人办']);
  rows.forEach(r => { t += row(r); });
  t += '\n没读出来\n' + row(['对象', '读的集合', '报错原文']);
  errs.forEach(e => { t += row(e); });
  missing.forEach(c => { t += row(['集合不存在', c, '不具备完整扫描条件']); });
  let s = 'U12 历史多车逐车清单汇总\n脚本提交号,' + (opt.commit || '') + '\n\n';
  s += '多车,' + rows.length + ' 车\n需要有人办,' + need + ' 车\n';
  Object.keys(byConc).forEach(k => { s += row([k, byConc[k] + ' 车']); });
  s += '没读出来,' + errs.length + '\n';
  s += v.text;
  s += '\n交审核：U12 ' + v.label + '  ' + SC.bj(start).slice(11) + '～' + SC.bj(end).slice(11) + '  多车 ' + rows.length + ' 车  需要有人办 ' + need + ' 车  没读出来 ' + errs.length + '\n';
  const files = { 'u12-多车逐车.csv': t, 'u12-汇总.txt': '﻿' + s };
  return { rows, need, byConc, errs, missing, files, exit: v.exit, verdict: v };
}
module.exports = { scan, conclude };

if (require.main === module) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
  const dir = arg('--dir');
  const db = dir ? LEDGER.initDb(arg('--env')) : null;
  if (!db) { console.error('用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/u12_multicar_list.js --env <云环境 ID> --dir <输出目录>（密钥用数据库只读子账号，跑完停用）'); process.exit(1); }
  let commit = '';
  try { commit = require('child_process').execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim(); } catch (e) {}
  scan(db, { commit: commit }).then(r => {
    fs.mkdirSync(dir, { recursive: true });
    Object.keys(r.files).forEach(f => fs.writeFileSync(path.join(dir, f), r.files[f]));
    console.log(r.files['u12-汇总.txt'].replace(/^﻿/, ''));
    process.exit(r.exit);
  }).catch(e => { console.error('没跑完，作废重跑：', e && (e.errMsg || e.message)); process.exit(2); });
}
