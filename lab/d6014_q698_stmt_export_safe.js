// d6014 · 问698-4：settle 对账差异表导出（stmtExport）公式注入防护——文本格以 = + - @ 开头的，落盘前补前导单引号
//   样本：车号「=晋A1」「@晋A3」（对方表同写）。反证：Q698_UNDO=<k>（w：导出不走 writeXlsx；s：safeCellText 只防 =）必须红。末行「结果：…」。
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const stub = require('./stubs/wx-server-sdk.js');
const IDX = path.join(__dirname, '..', 'cloudfunctions/settle/index.js');
const IDX_BAK = fs.readFileSync(IDX, 'utf8');
const UNDO = process.env.Q698_UNDO || '';
const MUTS = {
  w: [["const buf2 = writeXlsx(wb2);", "const buf2 = XLSX.write(wb2, { type: 'buffer', bookType: 'xlsx' });"]],
  s: [["/^[=+\\-@]/.test(v) ? \"'\" + v : v; }\nfunction writeXlsx", "/^[=]/.test(v) ? \"'\" + v : v; }\nfunction writeXlsx"]]
};
if (UNDO) {
  if (!MUTS[UNDO]) { console.log('未知反证：' + UNDO); process.exit(2); }
  let s = IDX_BAK, hit = 0;
  MUTS[UNDO].forEach(a => { if (s.indexOf(a[0]) >= 0) { s = s.replace(a[0], a[1]); hit++; } });
  if (!hit) { console.log('撤修锚点没找到：' + UNDO); process.exit(2); }
  fs.writeFileSync(IDX, s);
}
process.on('exit', () => { if (UNDO) fs.writeFileSync(IDX, IDX_BAK); });
const settle = load('cloudfunctions/settle/index.js');
const XLSX = require('xlsx');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, uid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const FID = 'cloud://cloud-test.bucket/settle/stmt.xlsx';
function xl(aoa, name) { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name || 'Sheet1'); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); }
const HEAD = ['日期', '车号', '规格', '吨位', '单价'];
const STMT = xl([['甲公司 10 月对账单'], HEAD, ['2026-10-01', '=晋A1', 'Φ25', 30, 3500], ['', '', 'Φ20', 20, 3500], ['2026-10-01', '晋A2', 'Φ16', 10, 3500], ['', '合计', 'Φ25', 60, '']]);
const bill = (truck, rows) => ({ truck, shipDate: '2026-10-01', billNo: 'D' + truck, rows });
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__missing = []; S.__newGate = 'on'; S.__env = 'cloud-test';
  S.users = [U('k', 'keeper'), U('b', 'boss'), U('ub', 'boss', { orgUnit: '集采分公司' }), U('s', 'sales'), U('s2', 'sales'), U('a', 'admin'), U('p', 'purchase'), U('g', 'guest'), U('w', 'wenxi')];
  S.orders = [
    { _id: 'o1', mode: 'out', showCode: 'C001', date: '2026-10-01', party: '甲公司', salesOpenid: 'o-s', items: [{ spec: 'Φ25', weight: 30, salePrice: 3500, truck: '=晋A1' }, { spec: 'Φ20', weight: 20, salePrice: 3500, truck: '=晋A1' }], warehouseBills: [bill('=晋A1', [{ spec: 'Φ25', weight: 30 }, { spec: 'Φ20', weight: 19.5 }])] },
    { _id: 'o2', mode: 'out', showCode: 'C002', date: '2026-10-01', party: '甲公司', salesOpenid: 'o-s', items: [{ spec: 'Φ16', weight: 10, salePrice: 3600, truck: '晋A2' }], warehouseBills: [bill('晋A2', [{ spec: 'Φ16', weight: 10 }])] },
    { _id: 'o3', mode: 'out', showCode: 'C003', date: '2026-10-01', party: '甲公司', salesOpenid: 'o-s2', items: [{ spec: 'Φ12', weight: 8, salePrice: 3500, truck: '@晋A3' }], warehouseBills: [bill('@晋A3', [{ spec: 'Φ12', weight: 8 }])] }
  ];
  S.recon_exceptions = []; S.oplogs = []; S.switches = [];
  stub.downloadFile = async () => ({ fileContent: STMT });
}
const call = (oid, ev) => { as(oid); return settle.main(Object.assign({ fileID: FID, _fv: 2 }, ev)); };
const say = r => r && (r.ok ? 'ok' : r.msg);
(async () => {
  console.log('\n【d6014】问698-4 stmtExport 公式注入防护');
  base();
  let up = null; stub.uploadFile = async (o) => { up = o; return { fileID: 'cloud://lab/' + o.cloudPath }; };
  const ex = await call('o-b', { action: 'stmtExport' });
  ok(ex.ok && up, '领导导出差异表成功：' + say(ex));
  const wb = XLSX.read(up.fileContent, { type: 'buffer' });
  const ws = wb.Sheets['差异'];
  const cells = Object.keys(ws).filter(k => k[0] !== '!').map(k => ws[k]);
  const strs = cells.filter(c => c.t === 's').map(c => String(c.v));
  ok(strs.length > 5, '差异表有文本格（' + strs.length + ' 个）');
  ok(!strs.some(v => /^[=+\-@]/.test(v)), '没有任何文本格以 = + - @ 开头');
  ok(strs.indexOf("'=晋A1") >= 0 || strs.some(v => v.indexOf("'=晋A1") === 0), '车号「=晋A1」导出为「\'=晋A1」');
  ok(strs.some(v => v.indexOf("'@晋A3") === 0), '车号「@晋A3」导出为「\'@晋A3」');
  const nums = cells.filter(c => c.t === 'n').map(c => c.v);
  ok(nums.length > 0, '数字格仍是数字（' + nums.length + ' 个）');
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过') + '（' + n + ' 条断言）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
