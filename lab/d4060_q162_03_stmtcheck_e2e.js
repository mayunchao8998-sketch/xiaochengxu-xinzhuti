// d4060 · 问205-18 问162-03 对账单逐行对（端到端，本地桩）：岗位闸、单位范围领导挡住、业务经理只对自己的客户、库管不取价、
//   客户识别、记入差异只记录且幂等、识别类型 stmt 且不吃旧类型、warehouseRecon 对公司领导放开而业务经理仍拒、停写闸、文件目录闸。
// 样本：客户「甲公司」10-01 两车——晋A1 Φ25 30 吨（含 Φ20 20 吨，闻喜库填 19.5）、晋A2 Φ16 10 吨（价 3600，对方写 3500）；另有别人的单 晋A3。
// 反证：Q162_UNDO=<k> 重跑，撤掉对应修复必须有断言变红（k：role／unit／scope／price／once／file）。末行「结果：…」。
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const stub = require('./stubs/wx-server-sdk.js');
const IDX = path.join(__dirname, '..', 'cloudfunctions/settle/index.js');
const IDX_BAK = fs.readFileSync(IDX, 'utf8');
const UNDO = process.env.Q162_UNDO || '';
const MUTS = {
  role: [["stmtRecon: ['boss', 'sales'], stmtLog: ['boss', 'sales']", "stmtRecon: ['boss', 'sales', 'purchase', 'guest'], stmtLog: ['boss', 'sales', 'purchase', 'guest']"], ["|| u.role === 'keeper' || u.role === 'sales'); }", "|| u.role === 'keeper' || u.role === 'sales' || u.role === 'purchase'); }"]],
  unit: [["if (!me || !stmtFull(me)) return { ok: false, msg: '这项对账只给公司级账号' };", ""]],
  scope: [["return mine && String(o.salesOpenid || '') === mine;", "return true;"]],
  price: [["const seePrice = role !== 'keeper';", "const seePrice = true;"]],
  once: [["if (old && old.data) { await db.collection('recon_exceptions').doc(id).update({ data: { lastSeenAt: db.serverDate() } }).catch(function () {}); continue; }", ""]],
  file: [["stmtRecon: ['ship/', 'settle/'], stmtLog: ['ship/', 'settle/']", "stmtRecon: ['ship/', 'settle/', 'payproof/'], stmtLog: ['ship/', 'settle/', 'payproof/']"]]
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
const STMT = xl([['甲公司 10 月对账单'], HEAD, ['2026-10-01', '晋A1', 'Φ25', 30, 3500], ['', '', 'Φ20', 20, 3500], ['2026-10-01', '晋A2', 'Φ16', 10, 3500], ['', '合计', 'Φ25', 60, '']]);
const bill = (truck, rows) => ({ truck, shipDate: '2026-10-01', billNo: 'D' + truck, rows });
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__missing = []; S.__newGate = 'on'; S.__env = 'cloud-test';
  S.users = [U('k', 'keeper'), U('b', 'boss'), U('ub', 'boss', { orgUnit: '集采分公司' }), U('ue', 'boss', { orgUnit: '电商分公司' }), U('ubb', 'boss', { orgUnit: '物资贸易总部' }), U('s', 'sales'), U('s2', 'sales'), U('a', 'admin'), U('p', 'purchase'), U('g', 'guest'), U('w', 'wenxi')];
  S.orders = [
    { _id: 'o1', mode: 'out', showCode: 'C001', date: '2026-10-01', party: '甲公司', salesOpenid: 'o-s', items: [{ spec: 'Φ25', weight: 30, salePrice: 3500, truck: '晋A1' }, { spec: 'Φ20', weight: 20, salePrice: 3500, truck: '晋A1' }], warehouseBills: [bill('晋A1', [{ spec: 'Φ25', weight: 30 }, { spec: 'Φ20', weight: 19.5 }])] },
    { _id: 'o2', mode: 'out', showCode: 'C002', date: '2026-10-01', party: '甲公司', salesOpenid: 'o-s', items: [{ spec: 'Φ16', weight: 10, salePrice: 3600, truck: '晋A2' }], warehouseBills: [bill('晋A2', [{ spec: 'Φ16', weight: 10 }])] },
    { _id: 'o3', mode: 'out', showCode: 'C003', date: '2026-10-01', party: '甲公司', salesOpenid: 'o-s2', items: [{ spec: 'Φ12', weight: 8, salePrice: 3500, truck: '晋A3' }], warehouseBills: [bill('晋A3', [{ spec: 'Φ12', weight: 8 }])] }
  ];
  S.recon_exceptions = []; S.oplogs = []; S.switches = [];
  stub.downloadFile = async () => ({ fileContent: STMT });
}
const call = (oid, ev) => { as(oid); return settle.main(Object.assign({ fileID: FID, _fv: 2 }, ev)); };
const say = r => r && (r.ok ? 'ok' : r.msg);
(async () => {
  console.log('\n【d4060】问162-03 对账单逐行对（端到端）');
  base();
  // 一、岗位闸
  for (const [id, want] of [['k', true], ['b', true], ['s', true], ['a', true], ['p', false], ['g', false], ['w', false], ['ub', false]]) {
    const r = await call('o-' + id, { action: 'stmtRecon', customer: '甲公司' });
    ok(!!r.ok === want, 'stmtRecon ' + id + (want ? ' 放行' : ' 拒') + '：' + say(r));
  }
  // 二、数
  let rk = await call('o-k', { action: 'stmtRecon' });
  ok(rk.ok && rk.party === '甲公司', '库管：从表头认出客户「甲公司」：' + say(rk));
  ok(rk.seePrice === false && rk.priceCol === false && rk.rows.every(x => x.diffP === undefined), '库管不看价：无价差列、行里不带 diffP');
  ok(rk.cells.every(c => c.k !== '价差（行）'), '库管：数格里没有价差格');
  ok(rk.rows.map(x => x.key + ':' + x.status).sort().join(',') === '2026-10-01|晋A1|Φ20:ton,2026-10-01|晋A3|Φ12:less', '库管：差异行 = Φ20 吨差 + 晋A3 对方少（价差不判）：' + rk.rows.map(x => x.key + ':' + x.status));
  const rb = await call('o-b', { action: 'stmtRecon' });
  const pr = rb.rows.filter(x => x.status === 'price')[0];
  ok(rb.seePrice === true && rb.priceCol === true && pr && pr.diffP === '−100.00', '领导：看到价差 −100.00：' + (pr && pr.diffP));
  ok(rb.cells.filter(c => c.k === '差异合计（行）')[0].v === '3' && rb.cells.filter(c => c.k === '吨差合计（吨）')[0].v === '−7.500', '领导：差异 3 行、吨差合计 −7.500');
  ok(rb.rows.every(x => x.prov && x.prov.order !== undefined && (x.status === 'less' || x.prov.line >= 1)), '每行带出处（单号、对方行号；对方少的行没有对方行号）');
  ok(/吨差合计 −7\.500 吨/.test(rb.sum) && rb.sum.indexOf('甲公司') === 0, '程序句：' + rb.sum);
  const rs = await call('o-s', { action: 'stmtRecon' });
  ok(rs.ok && rs.rows.filter(x => x.status === 'less').length === 0 && rs.rows.every(x => x.key.indexOf('晋A3') < 0), '业务经理 s：看不到别人的单（晋A3 不在系统侧）');
  const rs2 = await call('o-s2', { action: 'stmtRecon' });
  ok(rs2.ok && rs2.rows.filter(x => x.status === 'more').length === 3 && rs2.rows.filter(x => x.status === 'less').length === 1, '业务经理 s2：只有 晋A3 一单，对方三行都是多、系统那一行对方少：' + say(rs2));
  // 三、客户识别
  S.users.push(U('s3', 'sales'));
  const r3 = await call('o-s3', { action: 'stmtRecon' });
  ok(!r3.ok && /没有出库单|没认出/.test(r3.msg), '业务经理 s3 没有任何单：' + say(r3));
  stub.downloadFile = async () => ({ fileContent: xl([['某某对账单'], HEAD, ['2026-10-01', '晋A1', 'Φ25', 30, 3500]]) });
  const r4 = await call('o-k', { action: 'stmtRecon' });
  ok(!r4.ok && r4.msg === '没认出这份对账单是哪家客户的', '表头和文件名都没有客户名：' + say(r4));
  const r5 = await call('o-k', { action: 'stmtRecon', name: '甲公司对账.xlsx' });
  ok(r5.ok && r5.party === '甲公司', '文件名里有客户名也认');
  const r6 = await call('o-k', { action: 'stmtRecon', customer: '乙公司' });
  ok(!r6.ok && /没有出库单/.test(r6.msg), '传了没有出库的客户：' + say(r6));
  stub.downloadFile = async () => ({ fileContent: xl([['甲公司'], ['a', 'b'], [1, 2]]) });
  const r7 = await call('o-k', { action: 'stmtRecon' });
  ok(!r7.ok && /四列/.test(r7.msg), '表头缺列：' + say(r7));
  stub.downloadFile = async () => ({ fileContent: STMT });
  // 四、单位范围领导、文件目录
  const ru = await call('o-ue', { action: 'stmtRecon', customer: '甲公司' });
  ok(!ru.ok, '单位范围领导：拒（' + say(ru) + '）');
  const rf = await call('o-b', { action: 'stmtRecon', _rawFiles: true, fileID: 'cloud://cloud-test.bucket/payproof/x.xlsx', customer: '甲公司' });
  ok(!rf.ok, '文件不在 ship／settle 目录：拒（' + say(rf) + '）');
  // 五、记入差异
  base(); const orders0 = JSON.stringify(S.orders);
  const l1 = await call('o-b', { action: 'stmtLog' });
  ok(l1.ok && l1.n === 3, '记入差异：3 行：' + say(l1) + ' n=' + l1.n);
  ok(S.recon_exceptions.length === 3 && S.recon_exceptions.every(x => x.status === 'logged' && x.kind === 'stmtDiff'), '写的是 logged／stmtDiff，不进待办');
  ok(JSON.stringify(S.orders) === orders0, '只记录：订单一字未动');
  const l2 = await call('o-b', { action: 'stmtLog' });
  ok(l2.ok && l2.n === 0 && S.recon_exceptions.length === 3, '再记一次：不多写（幂等）');
  ok(S.oplogs.length >= 1, '留了 oplog');
  const l3 = await call('o-p', { action: 'stmtLog' });
  ok(!l3.ok, '物采不能记');
  const l4 = await call('o-b', { action: 'stmtLog', ids: ['2026-10-01|晋A3|Φ12'] });
  ok(l4.ok && l4.n === 0, '按行选记：已记过的不重复');
  // 六、识别类型
  base();
  const sn = await call('o-k', { action: 'sniff' });
  ok(sn.ok && sn.kind === 'stmt', 'sniff 对账单：' + (sn.kind || say(sn)));
  const snb = await call('o-b', { action: 'sniff' });
  ok(!snb.ok, '通用 sniff 对领导仍拒（不放宽）：' + say(snb));
  const sb2 = await call('o-b', { action: 'stmtSniff' });
  ok(sb2.ok && sb2.kind === 'stmt', '领导走 stmtSniff 认出对账单');
  const ss2 = await call('o-s', { action: 'stmtSniff' });
  ok(ss2.ok && ss2.kind === 'stmt', '业务经理走 stmtSniff');
  const sp2 = await call('o-p', { action: 'stmtSniff' });
  ok(!sp2.ok, '物采不能 stmtSniff');
  const su2 = await call('o-ue', { action: 'stmtSniff' });
  ok(!su2.ok, '单位范围领导（电商分公司）不能 stmtSniff');
  // 问753（问524／526／449 本部同集采）：集采、本部领导走 stmtSniff 认得出（数据范围在 stmtRun 钉死本单位），原「单位范围领导不能」只对非寄存单位的领导成立
  const su3 = await call('o-ub', { action: 'stmtSniff' });
  ok(su3.ok && su3.kind === 'stmt', '集采领导走 stmtSniff 认出对账单：' + say(su3));
  const su4 = await call('o-ubb', { action: 'stmtSniff' });
  ok(su4.ok && su4.kind === 'stmt', '本部领导走 stmtSniff 认出对账单（同集采）：' + say(su4));
  const snp = await call('o-p', { action: 'sniff' });
  ok(snp.ok && snp.kind === 'stmt', '物采 sniff 照旧可用');
  const snc = await call('o-g', { action: 'sniff' });
  ok(!snc.ok, '客户 sniff 仍拒');
  stub.downloadFile = async () => ({ fileContent: xl([['结算单'], ['发货通知单号', '日期', '车号', '规格', '吨位', '含税单价'], ['FH1', '2026-10-01', '晋A1', 'Φ25', 30, 3500]]) });
  const sn2 = await call('o-k', { action: 'sniff' });
  ok(sn2.ok && sn2.kind !== 'stmt', '带发货通知单号的旧表仍按旧类型：' + sn2.kind);
  stub.downloadFile = async () => ({ fileContent: xl([['出库明细'], ['x']], '出库明细') });
  const sn3 = await call('o-k', { action: 'sniff' });
  ok(sn3.ok && sn3.kind === 'warehouseRecon', '台账 sheet 仍认 warehouseRecon');
  stub.downloadFile = async () => ({ fileContent: STMT });
  // 七、warehouseRecon 权限
  const w1 = await call('o-s', { action: 'warehouseRecon' });
  ok(!w1.ok && /库管|运维/.test(w1.msg), '业务经理 warehouseRecon 仍拒：' + say(w1));
  const w2 = await call('o-ue', { action: 'warehouseRecon' });
  ok(!w2.ok, '单位范围领导 warehouseRecon 拒：' + say(w2));
  const w3 = await call('o-b', { action: 'warehouseRecon' });
  ok(!/仅限/.test(w3.msg || ''), '公司领导 warehouseRecon 不被角色拦（后面因表不对报别的）：' + say(w3));
  const w4 = await call('o-p', { action: 'warehouseRecon' });
  ok(!w4.ok && /仅限/.test(w4.msg), '物采 warehouseRecon 仍拒');
  // 七之二、识别卡数格、导出差异表
  const pk = await call('o-b', { action: 'stmtSniff' });
  ok(pk.ok && pk.stmtN >= 3 && /^\d{4}-\d\d-\d\d$/.test(pk.dateMin) && pk.dateMax >= pk.dateMin && typeof pk.priceCol === 'boolean', '识别卡数格：行数、起止日期、单价列有无：' + say(pk));
  let up = null; stub.uploadFile = async (o) => { up = o; return { fileID: 'cloud://lab/' + o.cloudPath }; };
  const ex1 = await call('o-b', { action: 'stmtExport' });
  ok(ex1.ok && /对账差异\.xlsx$/.test(ex1.fileName) && up && /^exports\//.test(up.cloudPath), '导出差异表：领导可导，文件进 exports/：' + say(ex1));
  const exRows = XLSX.read(up.fileContent, { type: 'buffer' }); const aoa = XLSX.utils.sheet_to_json(exRows.Sheets['差异'], { header: 1 });
  ok(aoa[1].indexOf('价差（元/吨）') >= 0 && aoa.length === 2 + 3, '领导的导出带价差列、只有 3 个差异行（含一致行不导）：' + JSON.stringify(aoa[1]));
  up = null; const ex2 = await call('o-k', { action: 'stmtExport' });
  const aoa2 = XLSX.utils.sheet_to_json(XLSX.read(up.fileContent, { type: 'buffer' }).Sheets['差异'], { header: 1 });
  ok(ex2.ok && aoa2[1].indexOf('价差（元/吨）') < 0, '库管的导出没有价差列');
  const ex3 = await call('o-p', { action: 'stmtExport' });
  ok(!ex3.ok, '物采不能导出');
  // 八、停写闸
  base(); S.switches = [{ _id: 'entry', paused: true }];
  const g1 = await call('o-b', { action: 'stmtLog' });
  ok(!g1.ok && /维护/.test(g1.msg) && S.recon_exceptions.length === 0, '全停时 stmtLog 不写：' + say(g1));
  const g2 = await call('o-b', { action: 'stmtRecon' });
  ok(g2.ok, '全停时 stmtRecon（只读）照常');
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过') + '（' + n + ' 条断言）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
