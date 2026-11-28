// d519 · 2026-10-03 V1-3 甲④（Codex 定 B）：export 新增白名单表 type='unitrecon'「本单位销售收款对账」，只给分公司 / 科室领导
//   a 放行：电商领导导出 → 一份表，只含本单位（电商）的 out / direct 单，合计金额到分
//   b 越权：公司领导 / 运维（不带单位；问163 起带合法单位可导，见 d3873）/ 业务 / 库管 / 采购 / 客户 / 脏角色 / 无单位范围 → 同一句拒，一份不上传
//   c 白名单：表头与单元格里没有 采购价、成本、毛利、资金成本、批次、供应商、入库时间、车牌；无公式、无隐藏列 / 隐藏表；别单位的客户和单号不出现
//   d 异常整次失败：一单金额认不出 → 整次拒、一份不上传；本单位无单 → 不出空表
//   e 原 finrecon 对分公司领导仍拒（A 不松）；dailyExportMail 不含 unitrecon（不对分公司领导发这张表）
//   反证（内存改一刀重跑）：M1 去掉角色门 → b 红；M2 不筛本单位 → a 红；M3 金额认不出不失败 → d 红；M4 夹带成本列 → c 红
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
const { stub, ROOT, S } = require('./load');
const MUT = process.env.D8036_REVERT ? { from: "CT.yuanOf(tot.un), '', CT.yuanOf(tot.inv), ''", to: "CT.yuanOf(tot.un), '', '', ''" } : null;
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const EXP = path.join(ROOT, 'cloudfunctions/export/index.js');
function loadEx(file) {
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
  const STUBS = { 'adm-zip': function () {}, jszip: {}, 'iconv-lite': { decode: x => String(x) } };
  const req = id => (id === 'wx-server-sdk' ? stub : Object.prototype.hasOwnProperty.call(STUBS, id) ? STUBS[id] : m.require(id));
  let src = fs.readFileSync(file, 'utf8');
  if (MUT) { (MUT.pairs || [[MUT.from, MUT.to]]).forEach(function (p) { if (src.indexOf(p[0]) < 0) { console.log('反证锚点没找到'); process.exit(3); } src = src.split(p[0]).join(p[1]); }); }
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const U = (id, oid, role, x) => Object.assign({ _id: id, _openid: oid, name: id, role, status: 'active', phoneVerified: true }, x || {});
const E = '贸易分公司', T = '天津分公司';   // 问1081-45-22：电商是撤销单位，其领导服务端不出数；本演练「按本单位收口的活单位领导」换成贸易分公司领导（无 bookAll），其余一字不动
const so = (id, unit, date, amt, w, extra) => Object.assign({ _id: id, mode: 'out', code: 'CK-' + id, saleCode: 'XS-' + id, date: date, orgUnit: unit, party: unit + '客户' + id, customerName: unit + '客户' + id, salesOpenid: 'o-s',
  payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', supplier: '建龙供应商X', batchNo: 'PC-9', truck: '晋A' + id,
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 3, salePrice: 4000, saleAmount: amt, costPrice: 3000, costAmount: 99999.99, truck: '晋A' + id }] }, extra || {});
function seed_unused(){}

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('be', 'o-be', 'boss', { orgUnit: E })];
  S.prices = [];
  const inv = (no, tot) => ({ saleInvoiceStatus: 'invoiced', saleInvoiceNo: no, saleInvoiceTotal: tot });
  S.orders = [
    so('A1', E, '2026-09-10', 1000, 1, inv('FP-001', 5000)),   // 一张票 5000 覆盖 A1、A2 两单
    so('A2', E, '2026-09-11', 4000, 1, inv('FP-001', 5000)),
    so('B1', E, '2026-09-12', 2000.5, 1, inv('FP-002', 2000.5)),
    so('C1', E, '2026-09-13', 700, 1)                           // 未开票不算
  ];
}
const RANGE = { start: '2026-09-01', end: '2026-09-30' };
async function main() {
  const ex = loadEx(EXP);
  const XLSX = require(path.join(__dirname, 'node_modules', 'xlsx'));
  seed(); S.__uploads = []; stub.__setOpenid('o-be');
  const r = await ex.main(Object.assign({}, RANGE, { type: 'unitrecon' }));
  const up = S.__uploads || [];
  ok('a0', r && r.ok === true && up.length === 1, '导出成功一份（' + JSON.stringify(r).slice(0, 80) + '）');
  const wb = XLSX.read(up[0].content, {});
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
  const hd = rows[1], tot = rows[rows.length - 1];
  const ci = hd.indexOf('开票金额(元)');
  ok('a1', ci >= 0 && tot[0] === '合计', '有开票金额列、末行是合计');
  const n = String(tot[ci] == null ? '' : tot[ci]).replace(/,/g, '');
  ok('a2', n !== '' && Number(n) === 7000.5, '合计开票金额＝两张票 5000.00＋2000.50＝7000.50，同票两单只算一次（实 ' + tot[ci] + '）');
  ok('a3', n !== '' && Number(n) !== 12000.5, '不是逐单累加的 12000.50，也不是空');
  const lines = rows.slice(2, rows.length - 1).map(x => String(x[ci]).replace(/,/g, ''));
  ok('a4', lines.filter(x => Number(x) === 5000).length === 2, '明细行每单仍各显示整票 5000.00（行口径不动）');
  console.log(bad ? '❌ d8036 ' + bad + ' 项不过' : '✅ d8036 全过');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.log('❌ 抛错 ' + e.stack); process.exit(1); });
