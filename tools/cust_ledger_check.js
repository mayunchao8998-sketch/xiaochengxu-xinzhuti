// 2026-09-26 审核 5bt 第 57 条（规格-57-补账逐行核齐 §5「线上已有的脏账」）：客户存货台账只读核对脚本——上线前、上线后各跑一次，清单交运维。
// 只读：本文件不许出现写库调用（d331 按源码核）。不进 cloudfunctions、不上传云端。
// 扫全部 status:'completed' 的客户存货单，逐行算台账净额（与云函数共用 cloudfunctions/api/custstock.js 的 lineCheck，不另写一份），
// 把「不齐」的行列成 CSV（UTF-8 带 BOM，Excel 直接开）；读台账出错的单单列一段，不当成齐、不当成空；末尾汇总。不含司机电话、个人姓名。
// 2026-09-27 第 84 条（规格-84 §1 ④、§2、§5；操作单要改的代码 §2a / §2b / §3）：
//  - 每行加「子项」（④a 多 / ④b 冲销不配对 / ④c 旧键非零 / ④d 批次异常；少 记「少」）和「真实规格」「批次号」两列（规格带 KH- 批次号的拆开）；
//  - 09-24 旧键补账流水单列一段：repairKey 不是新格式 repair_<单 _id>_L<16 位十六进制> 的 repair / repairRev；同键净额 0 标「旧键已配对」，
//    这些配对行不进 lineCheck（不再落成「多」），净额不为 0 的照「多」列、子项 ④c；lineCheck 本身不动；
//  - 旧批次差异流水（kind diffCase / diffCaseRev、spec 带 KH-RK- / KH-CK- 批次号）单列一段，子项 ④d；出库单 batchUnknown / batchFixed 也记 ④d；
//  - 翻页一律 orderBy('_id','asc')；diff_cases 读错计入「没读出来」（原来只在列里写「没读出来」、不计数）；
//  - 密钥显式传：环境变量 TENCENTCLOUD_SECRETID / TENCENTCLOUD_SECRETKEY 缺一个就打用法、退出码 1，不发任何请求
// 用法：node tools/cust_ledger_check.js --env <云环境 ID> --out <清单路径.csv>
//   依赖 @cloudbase/node-sdk 3.18.3（tools/package.json 写死、package-lock 已提交；装法 cd tools && npm ci），数据库只读子账号密钥放在上面两个环境变量里，跑完停用
// 2026-09-27 第 73 条 §一 条件 1：锁 SDK 版本 3.18.3
const path = require('path');
const fs = require('fs');
const CUST = require(path.join(__dirname, '..', 'cloudfunctions', 'api', 'custstock.js'));
// 2026-09-27 U2（第十一轮落实单）：集合没建判「不具备完整扫描条件」、开扫前扫完后条数对不上判「扫描期间有变动」，都退出 2、不出「过」字；有差异退出 3；口径见 scan_common.js
const SC = require('./scan_common.js');
const NEED = ['customer_stock_jobs', 'customer_stock_ledger', 'diff_cases'];

async function readAll(q) {
  let rows = [];
  for (let skip = 0; ; skip += 100) {
    const pg = await q.orderBy('_id', 'asc').skip(skip).limit(100).get();
    rows = rows.concat(pg.data || []);
    if ((pg.data || []).length < 100) break;
  }
  return rows;
}
const csv = v => { const s = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const errText = err => String((err && (err.errMsg || err.message)) || err);
// 2026-09-27 57b（规格-57b §1）：规格拆批次、旧键分组、未核清判定一律用 custstock.js 共用的 splitSpec / oldKeyGroups / holdOf（闸口、定时扫、本脚本同一份）
const BATCH_IN_SPEC = CUST.BATCH_IN_SPEC, splitSpec = CUST.splitSpec;
// 核心：给一个数据库对象（云开发 node-sdk 的 db，或演练桩），回 { lines, errs, oldKey, batchSpec, sum, text }
// 2026-09-27 U2：opt.inner 给 halfdone_check 调——不另数条数、不出结论，集合缺失交回 missing 由外层合并
async function scan(db0, opt) {
  opt = opt || {};
  const start = Date.now(), pre = opt.inner ? null : await SC.counts(db0, NEED), T = opt.inner ? null : SC.track(db0), db = T ? T.db : db0;
  const errs = [], missing = [];
  let jobs = [];
  try { jobs = await readAll(db.collection('customer_stock_jobs').where({ status: 'completed' })); }
  catch (err) { if (SC.missingCol(err)) missing.push('customer_stock_jobs'); else errs.push({ code: '（整个集合）', id: 'customer_stock_jobs', err: errText(err) }); }
  let openGap = {};
  try {
    const dc = await readAll(db.collection('diff_cases').where({ kind: '状态与台账不一致', status: 'open' }));
    dc.forEach(d => { openGap[String(d.bizId)] = String(d.code || d._id); });
  } catch (err) { openGap = null; if (SC.missingCol(err)) missing.push('diff_cases'); else errs.push({ code: '（差异清单）', id: 'diff_cases', err: errText(err) }); }
  const lines = [], oldKey = [], batchSpec = [], held = [];
  let badJobs = 0;
  for (const j of jobs) {
    let rows;
    try { rows = await readAll(db.collection('customer_stock_ledger').where({ jobId: String(j._id) })); }
    catch (err) { if (SC.missingCol(err)) { if (missing.indexOf('customer_stock_ledger') < 0) missing.push('customer_stock_ledger'); } else errs.push({ code: j.code, id: j._id, err: errText(err) }); continue; }
    const dir = j.direction === 'out' ? 'out' : 'in';
    const base = { code: j.code || '', id: j._id, dir: dir === 'out' ? '出库' : '入库', company: j.company || '' };
    // 09-24 旧键补账：按 repairKey 分组算净额（按原单方向记正）
    const ogk = CUST.oldKeyGroups(j, rows), og = ogk.groups, pairedIds = ogk.pairedIds;
    if (Object.keys(CUST.holdOf([j], rows, []).specs).length) held.push(String(j._id));
    Object.keys(og).forEach(k => {
      const g = og[k], paired = g.paired;
      g.rows.forEach(x => {
        const rev = x.kind === 'repair' ? g.rows.some(y => String(y._id) === String(x._id) + '_rev') : true;
        oldKey.push(Object.assign({}, base, { spec: x.spec || '', zone: x.zone || '', kind: x.kind, repairKey: k, rowId: x._id, pieces: x.pieces, weight: x.weight, diffCode: x.diffCode || '', rev: rev ? '是' : '否', paired: paired ? '旧键已配对' : '净额不为 0' }));
      });
    });
    const oldNonZero = Object.keys(og).some(k => !og[k].paired);
    // 旧批次差异流水（lineCheck 排除的 diffCase / diffCaseRev）
    rows.filter(x => x && (x.kind === 'diffCase' || x.kind === 'diffCaseRev') && BATCH_IN_SPEC.test(String(x.spec || ''))).forEach(x => {
      const sp = splitSpec(x.spec);
      batchSpec.push(Object.assign({}, base, { rowId: x._id, kind: x.kind, diffCode: x.diffCode || '', result: x.result || '', spec: x.spec, real: sp.real, batch: sp.batch, pieces: x.pieces, weight: x.weight,
        rev: x.kind === 'diffCase' ? (rows.some(y => String(y._id) === String(x._id) + '_rev') ? '是' : '否') : '—' }));
    });
    const batchBad = dir === 'out' && (j.batchUnknown === true || !!j.batchFixed);
    const bad = CUST.lineCheck(j, rows.filter(x => !pairedIds[String(x && x._id)])).filter(l => l.state !== '齐');
    if (!bad.length && !batchBad) continue;
    badJobs++;
    bad.forEach(l => {
      const oldHere = oldNonZero && l.extra;
      const sub = l.state === '冲销不配对' ? '④b' : oldHere ? '④c' : l.state === '多' ? '④a' : '少';
      const sp = splitSpec(l.spec);
      lines.push(Object.assign({}, base, { spec: l.spec, batch: l.batch, slot: l.slot,
        wantP: l.want.pieces, wantW: l.want.weight, haveP: l.have.pieces, haveW: l.have.weight, state: l.state, ledgered: j.ledgered === true ? '是' : '否',
        gap: openGap === null ? '没读出来' : (openGap[String(j._id)] || ''), sub: sub + (batchBad ? '、④d' : ''), real: sp.real, batchNo: sp.batch || l.batch }));
    });
    if (!bad.length) lines.push(Object.assign({}, base, { spec: '', batch: '', slot: '', wantP: '', wantW: '', haveP: '', haveW: '', state: j.batchUnknown === true ? '批次不明' : '已补认批次', ledgered: j.ledgered === true ? '是' : '否',
      gap: openGap === null ? '没读出来' : (openGap[String(j._id)] || ''), sub: '④d', real: '', batchNo: '' }));
  }
  const bySub = {}; lines.forEach(x => String(x.sub).split('、').forEach(s => { bySub[s] = (bySub[s] || 0) + 1; })); bySub['④d'] = (bySub['④d'] || 0) + batchSpec.length;
  const okey = { jobs: new Set(oldKey.map(x => x.id)).size, rows: oldKey.length, pairedKeys: new Set(oldKey.filter(x => x.paired === '旧键已配对').map(x => x.id + '|' + x.repairKey)).size };
  const bsp = { rows: batchSpec.length, companies: new Set(batchSpec.map(x => x.company)).size, notRev: batchSpec.filter(x => x.rev === '否').length };
  const sum = { jobs: jobs.length, held: held.length, badJobs: badJobs, badLines: lines.length, errJobs: errs.length, bySub: bySub, oldKey: okey, batchSpec: bsp };
  const n3 = v => v === '' ? '' : Number(v).toFixed(3);
  const head = ['单号', '单 _id', '方向', '客户公司', '规格', '批次', '货位', '原单件', '原单吨', '台账净件', '台账净吨', '状态', '单上已入账', '未关的「状态与台账不一致」差异', '子项', '真实规格', '批次号'];
  let text = '﻿' + head.join(',') + '\n';
  lines.forEach(x => { text += [x.code, x.id, x.dir, x.company, x.spec, x.batch, x.slot, x.wantP, n3(x.wantW), x.haveP, n3(x.haveW), x.state, x.ledgered, x.gap, x.sub, x.real, x.batchNo].map(csv).join(',') + '\n'; });
  text += '\n09-24 旧键补账流水\n单号,单 _id,方向,客户公司,规格,库区,kind,repairKey,流水 _id,件,吨,差异号,已冲回,配对\n';
  oldKey.forEach(x => { text += [x.code, x.id, x.dir, x.company, x.spec, x.zone, x.kind, x.repairKey, x.rowId, x.pieces, x.weight, x.diffCode, x.rev, x.paired].map(csv).join(',') + '\n'; });
  text += '\n旧批次差异流水（规格带批次号）\n流水 _id,kind,差异号,处置,单号,方向,客户公司,规格原文,真实规格,批次号,件,吨,已冲回\n';
  batchSpec.forEach(x => { text += [x.rowId, x.kind, x.diffCode, x.result, x.code, x.dir, x.company, x.spec, x.real, x.batch, x.pieces, x.weight, x.rev].map(csv).join(',') + '\n'; });
  text += '\n没读出来的单\n单号,单 _id,报错原文\n';
  errs.forEach(x => { text += [x.code, x.id, x.err].map(csv).join(',') + '\n'; });
  text += '\n汇总\n扫了,' + sum.jobs + ' 张\n不齐,' + sum.badJobs + ' 张\n不齐的行,' + sum.badLines + ' 行\n'
    + ['④a', '④b', '④c', '④d', '少'].map(k => k + ',' + (bySub[k] || 0) + ' 行').join('\n') + '\n'
    + '旧键补账,' + okey.jobs + ' 张 / ' + okey.rows + ' 条流水 / 已配对 ' + okey.pairedKeys + ' 对\n'
    + '带批次号的差异流水,' + bsp.rows + ' 条 / ' + bsp.companies + ' 家客户 / 未冲回 ' + bsp.notRev + ' 条\n'
    + '没读出来,' + sum.errJobs + ' 张\n'
    + '未核清（holdOf，同出库闸）,' + sum.held + ' 张\n';
  if (opt.inner) return { lines, errs, oldKey, batchSpec, sum, text, missing };
  // 2026-09-27 U2：扫完再数一次，出起止时刻、水位、四栏
  const post = await SC.counts(db0, NEED), end = Date.now();
  const v = SC.verdict({ need: NEED, pre: pre, post: post, missing: missing, errTotal: errs.length, hits: lines.length, water: T.water, start: start, end: end });
  text += v.text + '\n交审核：客户存货台账核对 ' + v.label + '\n';
  return { lines, errs, oldKey, batchSpec, sum, text, missing, exit: v.exit, verdict: v };
}
// 密钥显式传（不靠 SDK 自己读环境变量）；缺一个回 null，调用处打用法、退出码 1
function initDb(env) {
  const secretId = process.env.TENCENTCLOUD_SECRETID, secretKey = process.env.TENCENTCLOUD_SECRETKEY;
  if (!env || !secretId || !secretKey) return null;
  // 2026-09-27 U2：演练用只读适配器替身（d429 子进程跑真 CLI），不设这个环境变量照旧用 SDK
  const tcb = process.env.SCAN_TEST_SDK ? require(path.resolve(process.env.SCAN_TEST_SDK)) : require('@cloudbase/node-sdk');
  return tcb.init({ env: env, secretId: secretId, secretKey: secretKey }).database();
}
module.exports = { scan, readAll, initDb, splitSpec };

if (require.main === module) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
  const env = arg('--env'), out = arg('--out');
  const USAGE = '用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/cust_ledger_check.js --env <云环境 ID> --out <清单路径.csv>（密钥用数据库只读子账号，跑完停用）';
  const db = out ? initDb(env) : null;
  if (!db) { console.error(USAGE); process.exit(1); }
  scan(db).then(r => {
    fs.writeFileSync(out, r.text);
    console.log('扫了 ' + r.sum.jobs + ' 张，不齐 ' + r.sum.badJobs + ' 张 / ' + r.sum.badLines + ' 行，没读出来 ' + r.sum.errJobs + ' 张。清单：' + out);
    console.log(r.verdict.text + '\n交审核：客户存货台账核对 ' + r.verdict.label);
    process.exit(r.exit);   // 2026-09-27 U2
  }).catch(e => { console.error('没跑完，作废重跑：', e && (e.errMsg || e.message)); process.exit(2); });
}
