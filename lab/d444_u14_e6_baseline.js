// d444 · 2026-09-27 U14（第十一轮落实单；Codex X20）：E6 同一水位基线 tools/e6_baseline.js + 总表只读快照 tools/sheet_snapshot.py
// 桩库 + 注入总表：对齐时差异 0 退出 0；两遍之间改内容（条数不变）、加条、总表中途改动都作废退出 2；库存按规格、单号锚点（缺单、吨件金额、缺凭证）、
// 预付、客户存货（可用为负、未核清、归属不明）各出差异；作废单和截至日之后的单不算；只读、不出敏感信息、源码无写调用、不设密钥退出 1；
// 另用 openpyxl 造一份小总表跑 sheet_snapshot.py：续行继承单号、作废跳过、读不出的行进 unreadable、缺页记页不存在
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const db = require('wx-server-sdk').database();
const tool = require('../tools/e6_baseline.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const P = ['cloud://env/p1.jpg'];
function ord(code, mode, ticket, date, items, x) {
  return Object.assign({ _id: code, code: code, mode: mode, ticketNo: ticket, date: date, items: items, photos: P, verified: true,
    plate: '晋M12345', driverPhone: '10000000009', supplier: '测试供货单位', buyer: '测试购货单位' }, x || {});
}
const it = (spec, pieces, weight, salePrice) => ({ spec: spec, pieces: pieces, weight: weight, salePrice: salePrice || 0 });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__missing = []; S.__throwNth = null;
  S.orders = [
    ord('RK-1', 'in', 'SFN001', '2026-09-20', [it('φ14x9000mm', 10, 20)]),
    ord('RK-2', 'in', 'SFN002', '2026-09-21', [it('Φ16×9000', 8, 18.5)]),
    ord('CK-1', 'out', 'SJTH-001', '2026-09-22', [it('Φ14×9000', 4, 8, 3500)]),
    ord('ZF-1', 'direct', 'SJTH-002', '2026-09-22', [it('Φ18×9000', 5, 12, 3600)]),
    ord('RK-X', 'in', 'SFN009', '2026-09-22', [it('Φ14×9000', 99, 99)], { voided: true })
  ];
  S.customer_stock_jobs = [];
  S.customer_stock_ledger = [];
  S.diff_cases = [];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [{ date: '2026-09-01', amount: 4800000 }, { date: '', amount: 999 }] }];
}
const sheet0 = () => ({ file: '厂边库总表.xlsx', sha256: 'abcdef0123456789aa', mtime: '2026-09-27 08:00:00', unreadable: [], prepaid: 4800000,
  in_rows: [{ row: 2, ticket: 'SFN001', date: '2026-09-20', spec: 'Φ14×9000', pieces: 10, weight: 20, price: 3300 }, { row: 3, ticket: 'SFN002', date: '2026-09-21', spec: 'Φ16×9000', pieces: 8, weight: 18.5, price: 3300 }],
  out_rows: [{ row: 2, ticket: 'SJTH-001', date: '2026-09-22', type: '出库', spec: 'Φ14×9000', pieces: 4, weight: 8, price: 3500 },
    { row: 3, ticket: 'SJTH-002', date: '2026-09-22', type: '直发', spec: 'Φ18×9000', pieces: 5, weight: 12, price: 3600 }] });
const has = (r, re) => r.diffs.filter(d => re.test(d[0]));
(async () => {
  console.log('\n【d444】U14 E6 同一水位基线');
  seed();
  const before = JSON.stringify(S);
  const r = await tool.scan(db, { sheet: sheet0(), commit: 'test', src: { mini: 'api/index.js 123456789abc' } });
  ok(JSON.stringify(S) === before, '★ 444-1 跑完桩库一条没变（只读）');
  ok(r.exit === 0 && r.diffs.length === 0 && r.errs.length === 0 && /交审核：E6 过/.test(r.files['e6-汇总.txt']), '★ 444-2 两边对齐：差异 0、没读出来 0、退出 0（' + r.exit + ' / ' + r.diffs.map(d => d[0] + ' ' + d[1]).join('；') + '）');
  const s0 = r.files['e6-汇总.txt'];
  ok(/取数截至（稳定窗口）,20\d\d-\d\d-\d\d \d\d:\d\d:\d\d ～ 20\d\d-/.test(s0) && /来源版本,小程序 api\/index\.js 123456789abc；脚本提交号 test；总表 厂边库总表\.xlsx sha256 abcdef012345 修改于 2026-09-27 08:00:00/.test(s0), '★ 444-3 汇总写取数截至（稳定窗口起止）和来源版本（小程序、脚本提交号、总表 sha 前 12 位和修改时刻）');
  ok(/\n1,orders,20\d\d-[^\n]*,5,[0-9a-f]{12}\n/.test(s0) && /\n2,orders,20\d\d-[^\n]*,5,[0-9a-f]{12}\n/.test(s0) && /各集合水位/.test(s0), '444-4 两遍各集合首末读取时刻、条数、指纹都写出来');
  ok(/不比的项,采购金额/.test(s0) && /见 84 ① \/ ⑤/.test(s0), '444-5 写明采购金额不比、已受理未翻不算占用的去处');
  ok(Object.keys(r.files).every(k => r.files[k].charCodeAt(0) === 0xFEFF), '444-6 三个文件带 BOM');
  // 两遍之间改内容、条数不变
  seed();
  const xc = await tool.scan(db, { sheet: sheet0(), between: async () => { S.orders[1].items[0].weight = 18.6; } });
  ok(xc.exit === 2 && /两遍读数不一致（orders），需停写后重跑/.test(xc.files['e6-汇总.txt']) && /交审核：E6 作废重跑/.test(xc.files['e6-汇总.txt']) && !/交审核：E6 过/.test(xc.files['e6-汇总.txt']), '★ 444-7 两遍之间改了一条、条数不变：两遍读数不一致，作废退出 2');
  seed();
  const xa = await tool.scan(db, { sheet: sheet0(), between: async () => { S.diff_cases.push({ _id: 'dc-new', status: 'closed' }); } });
  ok(xa.exit === 2 && /两遍读数不一致（diff_cases）/.test(xa.files['e6-汇总.txt']) && /扫描期间有变动，需停写后重跑（diff_cases 0→1）/.test(xa.files['e6-汇总.txt']), '★ 444-8 两遍之间加了一条：指纹和前后条数都报，作废退出 2');
  seed();
  const xs = await tool.scan(db, { sheet: sheet0(), sheetShaAfter: () => 'ffff' });
  ok(xs.exit === 2 && /总表在扫描期间有改动，需关表后重跑/.test(xs.files['e6-汇总.txt']), '★ 444-9 总表跑前跑后 sha 不同：作废退出 2');
  // 差异各项
  seed();
  S.orders[1].items[0].weight = 18.4;   // RK-2 比总表少 0.1 吨
  S.orders[0].photos = [];               // RK-1 没照片
  S.orders.push(ord('RK-3', 'in', '', '2026-09-22', [it('Φ20×9000', 1, 2)]));   // 没填单号
  S.orders.push(ord('CK-2', 'out', 'SJTH-003', '2026-09-23', [it('Φ14×9000', 1, 2, 3500)]));   // 总表缺单
  const sh = sheet0();
  sh.out_rows[0].price = 3400;   // SJTH-001 单价不同
  sh.in_rows.push({ row: 4, ticket: 'SFN005', date: '2026-09-22', spec: 'Φ22×9000', pieces: 2, weight: 4.4, price: 3300 });   // 小程序缺单
  sh.in_rows.push({ row: 5, ticket: 'SFN006', date: '2026-10-02', spec: 'Φ22×9000', pieces: 9, weight: 9, price: 3300 });   // 截至日之后
  const d = await tool.scan(db, { sheet: sh, until: '2026-09-30' });
  const inv = has(d, /^库存按规格$/);
  ok(inv.some(x => x[1] === 'Φ16×9000' && x[4] === -0.1 && x[7] === '是' && x[8] === '库管') && inv.some(x => x[1] === 'Φ22×9000' && x[4] === -4.4 && x[5] === -2), '★ 444-10 库存按规格：少 0.1 吨、小程序缺的规格列出差吨差件，影响可用量「是」、责任人库管');
  ok(!inv.some(x => x[1] === 'Φ14×9000' && Math.abs(x[4]) > 50) && !d.diffs.some(x => /SFN009|SFN006/.test(x[1])), '★ 444-11 作废单、截至日之后的总表行都不算');
  ok(has(d, /吨件金额不符/).some(x => x[1] === 'SFN002' && x[4] === -0.1) && has(d, /吨件金额不符/).some(x => x[1] === 'SJTH-001' && x[6] === 800 && x[4] === 0), '★ 444-13 单号锚点：入库 SFN002 差 0.1 吨；出库 SJTH-001 吨件一致、金额差 800 元');
  ok(has(d, /总表缺单/).some(x => x[1] === 'SJTH-003' && x[4] === 2) && has(d, /小程序缺单/).some(x => x[1] === 'SFN005' && x[4] === -4.4), '★ 444-14 缺单：小程序有总表没有、总表有小程序没有各一条');
  ok(has(d, /缺凭证（小程序没传照片）/).some(x => x[1] === 'RK-1') && has(d, /缺凭证（小程序没填单号）/).some(x => x[1] === 'RK-3'), '★ 444-15 缺凭证：没照片、没单号各列出');
  ok(d.exit === 3 && /交审核：E6 有差异待处置/.test(d.files['e6-汇总.txt']) && d.diffs.every(x => x[9] === '待填' && x[8]), '★ 444-16 有差异退出 3；每条都有责任人、处置 / 隔离状态待填');
  // 规格写法不同照样对上
  seed(); const dn = await tool.scan(db, { sheet: sheet0() });
  ok(!dn.diffs.some(x => /Φ14/.test(x[1]) || /SFN001/.test(x[1])), '★ 444-17 规格 φ14x9000mm 和 Φ14×9000 按同一编码对上');
  // 预付
  seed(); const sp = sheet0(); sp.prepaid = 6100000;
  const dp = await tool.scan(db, { sheet: sp });
  ok(has(dp, /^预付$/).some(x => x[6] === -1300000 && x[8] === '物采'), '★ 444-18 预付：批次合计 480 万对总表 610 万，差 −130 万（空日期批次不算）');
  seed(); S.millstock = [{ _id: 'CONFIG', fundLimit: 4800000 }];
  ok(!has(await tool.scan(db, { sheet: sheet0() }), /^预付$/).length, '444-19 没有批次按 fundLimit 算');
  // 客户存货
  seed();
  const L = (id, co, oid, dir, spec, w, p) => ({ _id: id, companyKey: co, customerOpenid: oid, direction: dir, spec: spec, weight: w, pieces: p });
  S.customer_stock_ledger = [L('l1', A, 'o-a', 'in', 'Φ14×9000', 10, 5), L('l2', '', 'o-secret-p', 'in', 'Φ16×9000', 3, 2), L('l3', A, 'o-a', 'in', 'Φ18×9000', 6, 3)];
  S.customer_stock_jobs = [
    { _id: 'j1', code: 'KH-CK-1', company: A, companyKey: A, customerOpenid: 'o-a', customerName: '测客户', driverPhone: '10000000008', direction: 'out', status: 'keeper_export', rows: [{ spec: 'Φ14×9000', weight: 12, pieces: 6 }] },
    { _id: 'j2', code: 'KH-CK-2', company: A, companyKey: A, customerOpenid: 'o-a', direction: 'out', status: 'wenxi_pending', rows: [{ spec: 'Φ18×9000', weight: 2, pieces: 1 }] }];
  S.diff_cases = [
    { _id: 'dc1', code: 'CY-1', bizType: 'custstock', kind: '状态与台账不一致', status: 'open', companyKey: A, customerOpenid: 'o-a', bizId: 'j2', spec: 'Φ18×9000', realSpec: 'Φ18×9000' },
    { _id: 'dc2', code: 'CY-2', bizType: 'custstock', kind: '状态与台账不一致', status: 'open', companyKey: '', customerOpenid: '', bizId: 'jx', spec: 'Φ16×9000', realSpec: 'Φ16×9000' },
    { _id: 'dc3', code: 'CY-3', bizType: 'order', kind: '其他', status: 'open', companyKey: A }];
  const dk = await tool.scan(db, { sheet: sheet0() });
  const cr = dk.custRows;
  ok(has(dk, /可用为负/).some(x => x[1] === A + ' Φ14×9000' && x[4] === -2) && cr.some(x => x[0] === A && x[1] === 'Φ14×9000' && x[2] === 10 && x[4] === 12), '★ 444-20 客户存货：账面 10、占用 12，可用 −2 列差异；明细列账面 / 占用 / 在途 / 冻结 / 可用');
  ok(has(dk, /未核清/).some(x => x[1] === A + ' Φ18×9000') && cr.some(x => x[1] === 'Φ18×9000' && x[5] === 2 && x[9] === '是'), '★ 444-21 本家「状态与台账不一致」指着的规格按未核清列差异');
  ok(has(dk, /归属不明的差异/).some(x => x[1] === 'CY-2') && has(dk, /未核清/).some(x => x[1] === '个人客户 #1 Φ16×9000') && !has(dk, /归属不明/).some(x => x[1] === 'CY-3'), '★ 444-22 归属不明的差异单列一类，并让涉及规格按未核清；订单类差异不算客户存货');
  S.diff_cases[0].bizId = 'j-gone';
  const dg = await tool.scan(db, { sheet: sheet0() });
  ok(dg.custRows.filter(x => x[0] === A).every(x => x[9] === '是') && !has(dg, /可用为负/).length, '★ 444-22b 差异指着的单找不到：这家所有规格都按未核清（同 api custHoldOf）');
  ok(/总表无客户存货页/.test(dk.files['e6-差异清单.csv']) && /客户,规格,账面吨/.test(dk.files['e6-客户存货.csv']), '444-23 写明总表无客户存货页、只列小程序侧');
  const all = Object.keys(dk.files).map(k => dk.files[k]).join('\n') + Object.keys(d.files).map(k => d.files[k]).join('\n');
  ok(!/o-secret-p|o-a\b|10000000008|10000000009|测客户|晋M12345|测试供货单位|测试购货单位|cloud:\/\//.test(all), '★ 444-24 文件里没有 openid、电话、客户姓名、车牌、供货 / 购货单位、照片链接');
  // 读错、集合没建、总表读不出
  seed(); S.__throwOn = { diff_cases: 'timeout (d444)' };
  const xe = await tool.scan(db, { sheet: sheet0() }); S.__throwOn = null;
  ok(xe.exit === 2 && xe.errs.length === 2 && /timeout \(d444\)/.test(xe.files['e6-差异清单.csv']) && /没读出来,2/.test(xe.files['e6-汇总.txt']), '★ 444-25 读错：两遍都进没读出来，作废退出 2');
  seed(); S.__missing = ['millstock'];
  const xm = await tool.scan(db, { sheet: sheet0() }); S.__missing = [];
  ok(xm.exit === 2 && /不具备完整扫描条件（集合不存在：millstock）/.test(xm.files['e6-汇总.txt']) && !/交审核：E6 过/.test(xm.files['e6-汇总.txt']), '★ 444-26 集合没建：不具备完整扫描条件、退出 2');
  seed(); const su = sheet0(); su.unreadable = [{ sheet: '出库表', row: 9, ticket: 'SJTH-9', why: '规格、件数或重量读不出' }];
  const xu = await tool.scan(db, { sheet: su });
  ok(xu.exit === 2 && /出库表 第 9 行/.test(xu.files['e6-差异清单.csv']) && /没读出来,1/.test(xu.files['e6-汇总.txt']), '★ 444-27 总表有读不出的行：进没读出来，作废退出 2（未知差异不写成 0）');
  seed(); const x0 = await tool.scan(db, {});
  ok(x0.exit === 2 && /没给总表/.test(x0.files['e6-差异清单.csv']), '444-28 没给总表：作废退出 2');
  // 翻页
  seed();
  const sp2 = sheet0();
  for (let i = 1; i <= 230; i++) { S.orders.push(ord('RK-P' + i, 'in', 'SFP' + i, '2026-09-23', [it('Φ25×9000', 1, 2)])); sp2.in_rows.push({ row: 10 + i, ticket: 'SFP' + i, date: '2026-09-23', spec: 'Φ25×9000', pieces: 1, weight: 2 }); }
  const xp = await tool.scan(db, { sheet: sp2 });
  ok(xp.exit === 0 && xp.passes[1].water.orders.rows === 235, '444-29 超过 100 条翻页读全、对齐退出 0（' + xp.passes[1].water.orders.rows + '）');
  // 源码只读、不设密钥退出 1
  const src = ['e6_baseline.js', 'h4_shadow.js', 'scan_common.js'].map(f => fs.readFileSync(path.join(__dirname, '../tools', f), 'utf8').replace(/\/\/[^\n]*/g, '').replace(/createHash\('sha256'\)\.update\(/g, '')).join('\n');
  ok(!/\.(add|update|set|remove|delete)\s*\(/.test(src) && !/wx-server-sdk/.test(src), '★ 444-30 源码没有写库调用、不引 wx-server-sdk');
  const py = fs.readFileSync(path.join(__dirname, '../tools/sheet_snapshot.py'), 'utf8');
  ok(/data_only=True, read_only=True/.test(py) && !/\.save\(|\.value\s*=[^=]|\.cell\([^)]*value=|\.append\(/.test(py.replace(/res\['unreadable'\]\.append|unreadable\.append|out\.append/g, '')), '444-31 总表只读（read_only、没有 save、没有写格）');
  const env = Object.assign({}, process.env); delete env.TENCENTCLOUD_SECRETID; delete env.TENCENTCLOUD_SECRETKEY; delete env.SCAN_TEST_SDK;
  const x = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/e6_baseline.js'), '--env', 'x', '--xlsx', '/nonexistent.xlsx', '--dir', '/nonexistent/x'], { env: env, encoding: 'utf8' });
  ok(x.status === 1 && /用法/.test(x.stderr) && !/没跑完/.test(x.stderr), '444-32 不设密钥：打用法、退出码 1（' + x.status + '）');
  // sheet_snapshot.py：造一份小总表
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd444-'));
  const xf = path.join(tmp, 't.xlsx'), xf2 = path.join(tmp, 't2.xlsx');
  const mk = cp.spawnSync('python3', ['-c', [
    'import openpyxl,sys', 'wb=openpyxl.Workbook(); a=wb.active; a.title="入库表"',
    'a.append(["本方单号","建龙发货单号","日期"]+[""]*11)',
    'a.append(["RK-1","SFN001","2026-09-20","","","Φ14×9000","","",10,20,3300,"","","正常"])',
    'a.append(["RK-1","","2026-09-20","","","Φ16×9000","","",2,4,3300,"","","正常"])',
    'a.append(["RK-2","SFN002","2026-09-21","","","Φ16×9000","","",5,9,3300,"","","作废"])',
    'a.append(["RK-3","SFN003","2026-09-21","","","","","",5,9,3300,"","","正常"])',
    'b=wb.create_sheet("出库表"); b.append(["h"]*19)',
    'b.append(["CK-1","SJTH-001","2026-09-22","出库","","","","Φ14×9000","","",4,8,3500,"","","","","","正常"])',
    'c=wb.create_sheet("资金与额度"); c["B4"]=4800000', 'wb.save(sys.argv[1])',
    'del wb["资金与额度"]', 'wb.save(sys.argv[2])'].join('\n'), xf, xf2], { encoding: 'utf8' });
  const snap = f => { const s = cp.spawnSync('python3', [path.join(__dirname, '../tools/sheet_snapshot.py'), f], { encoding: 'utf8' }); return s.status === 0 ? JSON.parse(s.stdout) : { err: s.stderr }; };
  const j1 = mk.status === 0 ? snap(xf) : { err: mk.stderr };
  ok(j1.in_rows && j1.in_rows.length === 2 && j1.in_rows[1].ticket === 'SFN001' && j1.in_rows[1].spec === 'Φ16×9000' && !j1.in_rows.some(x => x.ticket === 'SFN002'), '★ 444-33 快照：续行继承上一行单号、作废行跳过（' + JSON.stringify(j1.err || j1.in_rows.map(x => x.ticket)) + '）');
  ok(j1.unreadable && j1.unreadable.length === 1 && j1.unreadable[0].row === 5 && j1.out_rows.length === 1 && j1.out_rows[0].type === '出库' && j1.prepaid === 4800000 && /^[0-9a-f]{64}$/.test(j1.sha256), '★ 444-34 快照：规格空的行进 unreadable；出库带类型；B4 读出；带 sha256');
  const j2 = snap(xf2);
  ok(j2.unreadable && j2.unreadable.some(u => u.sheet === '资金与额度' && /页不存在/.test(u.why)) && j2.prepaid === null, '444-35 快照：缺页记页不存在、预付为空');
  const u = cp.spawnSync('python3', [path.join(__dirname, '../tools/sheet_snapshot.py')], { encoding: 'utf8' });
  ok(u.status === 1 && /用法/.test(u.stderr), '444-36 快照不给文件：打用法、退出 1');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(bad ? '❌ d444 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d444 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
