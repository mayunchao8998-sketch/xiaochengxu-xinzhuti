// 2026-09-27 U14（第十一轮落实单；Codex X20）：H4 影子对比——每天固定截至同一时点，只读对比金额、吨、件、在途 / 冻结 / 可用、缺凭证。
//  取数和 E6 同一个 scan（停写后稳定水位：两遍读数一致、前后条数一致、总表没被改动，不拿不同时刻各集合硬凑零差异）。
//  结果存 <root>/YYYYMMDD/，只追加：文件用 wx 打开，同名已存在就另起 -2、-3，绝不覆盖；有效日登记 <root>/有效日.csv 也只追加。
//  有效日：跑完、读数全、差异 0（退出 0）才计；有差异待签认（退出 3）当天不计，签认后另跑一次；没跑完、读不全（退出 2）或当天没跑，不计并触发 H5。
//  汇总写「有效日计 N/7」（从最近一天往前连续的有效日，最多数到 7）和缺跑的日期。只读：本文件不许出现写库调用（d445 按源码核）。
// 用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/h4_shadow.js --env <云环境 ID> --xlsx <总表.xlsx> [--root _上线备份/影子同步] [--day YYYYMMDD]
const path = require('path');
const fs = require('fs');
const LEDGER = require('./cust_ledger_check.js');
const E6 = require('./e6_baseline.js');
const SC = require('./scan_common.js');

const bjDay = t => SC.bj(t).slice(0, 10).replace(/-/g, '');
const dash = d => d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8);
const dayMs = d => Date.parse(dash(d) + 'T00:00:00Z');
const csv = v => { const s = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const row = a => a.map(csv).join(',') + '\n';

// 只追加写：同名已有就另起 -2、-3……，回实际写的文件名
function putNew(dir, name, text) {
  const ext = path.extname(name), base = name.slice(0, name.length - ext.length);
  for (let i = 1; i < 1000; i++) {
    const f = i === 1 ? name : base + '-' + i + ext;
    try { fs.writeFileSync(path.join(dir, f), text, { flag: 'wx' }); return f; }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  throw new Error('同名文件太多：' + name);
}
function readLog(root) {
  let t = '';
  try { t = fs.readFileSync(path.join(root, '有效日.csv'), 'utf8'); } catch (e) { return []; }
  return t.replace(/^﻿/, '').split('\n').slice(1).filter(Boolean).map(l => { const a = l.split(','); return { day: a[0], valid: a[1] === '是', exit: a[2] }; });
}
// 从 day 往前连续有效日（最多 7）；最近 7 天里没跑的日子
function tally(log, day) {
  const valid = {}, ran = {};
  log.forEach(x => { ran[x.day] = 1; if (x.valid) valid[x.day] = 1; });
  let n = 0;
  for (let i = 0; i < 7; i++) { const d = bjDay(dayMs(day) - 8 * 3600000 - i * 86400000); if (valid[d]) n++; else break; }
  const miss = [];
  for (let i = 1; i < 7; i++) { const d = bjDay(dayMs(day) - 8 * 3600000 - i * 86400000); if (!ran[d]) miss.push(d); }
  return { n, miss: miss.reverse() };
}

async function run(db, opt) {
  const day = opt.day, root = opt.root, dir = path.join(root, day);
  fs.mkdirSync(dir, { recursive: true });
  let r = null, fail = '';
  try { r = await E6.scan(db, opt.e6 || {}); } catch (e) { fail = String((e && (e.errMsg || e.message)) || e); }
  const exit = r ? r.exit : 2;
  const valid = exit === 0;
  const written = [];
  if (r) Object.keys(r.files).forEach(f => written.push(putNew(dir, f.replace(/^e6-/, 'h4-'), r.files[f])));
  const logPath = path.join(root, '有效日.csv');
  const why = valid ? '跑完、读数全、差异 0' : exit === 3 ? '有差异待签认（' + r.diffs.length + ' 条），签认后另跑' : '没跑完或读不全：' + (fail || r.verdict.why.join('；')) + '，触发 H5';
  const head = fs.existsSync(logPath) ? '' : '﻿' + row(['日期', '有效日', '退出码', '说明', '写入文件', '登记时刻']);
  fs.appendFileSync(logPath, head + row([day, valid ? '是' : '否', exit, why, written.join(' '), SC.bj(Date.now())]));
  const t = tally(readLog(root), day);
  let s = '﻿H4 影子对比 ' + day + '\n' + row(['结论', why]) + row(['有效日计', t.n + '/7']) + row(['最近 7 天缺跑', t.miss.length ? t.miss.join(' ') : '无']);
  if (!valid && exit === 2) s += row(['H5', '当天不算有效日，按 H5 处理']);
  s += row(['本次文件', written.join(' ')]);
  s += '\n交审核：H4 第 ' + day + ' 天  ' + (valid ? '跑完、读数全、差异 0' : exit === 3 ? '差异 ' + r.diffs.length + ' 条待签认' : '作废重跑') + '（有效日计 ' + t.n + '/7）\n';
  const sum = putNew(dir, 'h4-当日结论.txt', s);
  return { exit, valid, day, dir, written: written.concat([sum]), tally: t, text: s.replace(/^﻿/, ''), e6: r };
}
module.exports = { run, tally, readLog, putNew };

if (require.main === module) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
  const xlsx = arg('--xlsx'), day = arg('--day') || bjDay(Date.now()), root = arg('--root') || path.join(__dirname, '..', '_上线备份', '影子同步');
  const db = xlsx && /^\d{8}$/.test(day) ? LEDGER.initDb(arg('--env')) : null;
  if (!db) { console.error('用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/h4_shadow.js --env <云环境 ID> --xlsx <总表.xlsx> [--root _上线备份/影子同步] [--day YYYYMMDD]（密钥用数据库只读子账号，跑完停用）'); process.exit(1); }
  let e6o;
  try { e6o = E6.cliOpt(xlsx, dash(day)); }   // 总表读不出也照样登记当天（作废、触发 H5），不留空白日
  catch (e) { e6o = { until: dash(day), sheet: { in_rows: [], out_rows: [], prepaid: null, unreadable: [{ sheet: '（整份）', row: 0, ticket: '', why: SC.errText(e) }] } }; }
  Promise.resolve().then(() => run(db, { day: day, root: root, e6: e6o })).then(r => { console.log(r.text); process.exit(r.exit); })
    .catch(e => { console.error('没跑完，作废重跑：', e && (e.errMsg || e.message)); process.exit(2); });
}
