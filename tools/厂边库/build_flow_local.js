// 问1303-01 路线 B：本机只读重算三本账的出入库流水表。
// 数据：fetch_raw_books.py 落的原始集合 JSON（只读云端取来）；代码：线上同一份 cloudfunctions/dailyExportMail/exportCore.js
// （格式函数 exportfmt.js 由它自己 require，不另写第二套）。不连云端、不写云端。
// 用法：node tools/厂边库/build_flow_local.js <raw目录> <输出目录> <起始日期> <结束日期> [self,cs,hq]
const fs = require('fs'), path = require('path');
const ROOT = process.env.BOOKS_REPO || path.join(__dirname, '..', '..');
process.env.NODE_PATH = [path.join(ROOT, 'lab/node_modules'), path.join(ROOT, 'lab/vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require(path.join(ROOT, 'lab/load.js'));
const XLSX = require('xlsx-js-style');
const [raw, out, start, end, booksArg] = process.argv.slice(2);
const books = (booksArg || 'self,cs,hq').split(',');
const S = L.S;
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
['orders', 'prices', 'users', 'plans', 'diff_cases'].forEach(c => { S[c] = JSON.parse(fs.readFileSync(path.join(raw, c + '.json'), 'utf8'), (k, v) => (v && typeof v === 'object' && Object.keys(v).length === 1 && v.$date !== undefined) ? new Date(v.$date) : v); });   // databasequery 把 Date 序列化成 {$date:毫秒}，还原成 Date 才与线上同序
L.stub.getTempFileURL = async o => ({ fileList: (o.fileList || []).map(f => ({ fileID: f, status: 0 })) });
const rel = 'cloudfunctions/dailyExportMail/exportCore.js';
const MBrel = 'cloudfunctions/dailyExportMail/mailbook.js';
(async () => {
  const core = L.load(rel);
  const MB = require(path.join(ROOT, MBrel));
  fs.mkdirSync(out, { recursive: true });
  for (const b of books) {
    const cfg = MB.set(b);
    const ws = await core.buildFlowSheet(start, end, '定时任务');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '出入库流水表');
    const f = path.join(out, 'flow-' + cfg.tag + '-' + end.replace(/-/g, '') + '.xlsx');
    fs.writeFileSync(f, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
    const g = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    console.log(b + '：' + g.length + ' 行 → ' + f);
  }
})().catch(e => { console.error(e); process.exit(1); });
