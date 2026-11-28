// d357 · 2026-09-27 代码：第 84 条 历史只读扫描（规格-84；操作单要改的代码 §2a / §2b / §3）
// 桩库造四类各几件 + 读失败：断言各子项命中、「没读出来」计数、退出码语义、集合不存在按 0 件、桩库跑完一条没变、源码无写调用、
// 旧键补账（三种样子 + 新键）、旧批次差异流水、不设密钥打用法退出 1
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const db = require('wx-server-sdk').database();
const CUST = require('../cloudfunctions/api/custstock.js');
const tool = require('../tools/halfdone_check.js');
const LED = require('../tools/cust_ledger_check.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6, lineId: 'x1' };
const NOW = Date.parse('2026-09-27T04:00:00Z');
// 多车申请主记录 + 车（车对得上主记录，csCarDiff 为空）
function apply(id, state, x) {
  const rid = 'r' + id, ac = 'KH-CK-' + id;
  const cars = [1, 2].map(i => ({ seq: i, jobId: 'j' + id + i, truck: '晋测' + id + i, vehicleId: 'v' + id + i }));
  const m = Object.assign({ _id: 'csa_' + rid, reqId: rid, applyCode: ac, direction: 'out', company: A, companyKey: A, customerName: '测客户', openid: 'o-g', carTotal: 2, cars: cars, state: state, noticeDone: state === 'accepted', at: new Date(NOW - 86400000) }, x || {});
  const jobs = cars.map(c => ({ _id: c.jobId, applyId: m._id, applyCode: ac, code: ac + '-' + c.seq, carSeq: c.seq, carTotal: 2, vehicleId: c.vehicleId, truck: c.truck, reqId: rid, company: A, companyKey: A, customerOpenid: 'o-g', driverPhone: '10000000001',
    direction: 'out', status: state === 'accepted' ? 'keeper_export' : 'applying', rows: [Object.assign({}, L1)] }));
  return { m, jobs };
}
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__missing = []; S.__throwNth = null;
  const ok1 = apply('A0', 'accepted');
  const a = apply('A1', 'writing');                                       // ①a
  const b = apply('B1', 'accepted'); b.jobs[1].status = 'applying';        // ①b
  const c = apply('C1', 'accepted'); c.jobs[1].truck = '晋测改过';          // ①c（accepted → 报 Codex）
  const c2 = apply('C2', 'writing'); c2.m.cars = c2.m.cars.slice(0, 1);    // ①a + ①c（车数对不上）
  const d = apply('D1', 'accepted', { noticeDone: false });                // ①d
  const e = apply('E1', 'accepted');                                       // ①e（reqResults verify + 核实件）
  const e2 = apply('E2', 'accepted');                                      // ①e（pending 过 60 秒）
  const e3 = apply('E3', 'accepted');                                      // pending 没过 60 秒：不算
  const all = [ok1, a, b, c, c2, d, e, e2, e3];
  S.cust_stock_applies = all.map(x => x.m);
  S.customer_stock_jobs = [].concat.apply([], all.map(x => x.jobs));
  S.reqResults = [{ _id: 'rE1', code: 'verify', atMs: NOW - 3600000 }, { _id: 'rE2', code: 'pending', atMs: NOW - 120000 }, { _id: 'rE3', code: 'pending', atMs: NOW - 10000 }, { _id: 'rA0', code: 'ok' }];
  S.reqVerify = [{ _id: 'v1', code: 'HX-1', rootReqId: 'rE1', status: 'open' }, { _id: 'v2', code: 'HX-0', rootReqId: 'rE1', status: 'closed' }];
  // ② 合并通知单：M 组两车同一文件
  const mg = (id, seq, x) => { const o = Object.assign({ _id: id, applyCode: 'KH-CK-M', carSeq: seq, carTotal: 2, company: A, companyKey: A, direction: 'out', status: 'keeper_export',
    notices: [{ ver: 1, status: 'active', fileID: 'cloud://env/export/merged-0001.xlsx', at: new Date(NOW - 7200000) }], noticeGenerated: true, wenxiBills: [], rows: [L1] }, x || {}); o.code = o.applyCode + '-' + seq; return o; };
  S.customer_stock_jobs.push(
    mg('m1', 1, { status: 'wenxi_pending' }),                                                            // ②c
    mg('m2', 2, { status: 'exception', prevState: 'keeper_confirm', wenxiBills: [{ ver: 1 }] }),          // ②c + ②d
    mg('n1', 1, { applyCode: 'KH-CK-N', notices: [{ ver: 1, status: 'void', fileID: 'cloud://env/export/merged-0002.xlsx', at: new Date(NOW - 7200000) }, { ver: 2, status: 'active', fileID: 'cloud://env/export/solo-n1.xlsx' }] }),   // ②a（当前版已不是这张）
    mg('n2', 2, { applyCode: 'KH-CK-N', notices: [{ ver: 1, status: 'active', fileID: 'cloud://env/export/merged-0002.xlsx', at: new Date(NOW - 7200000) }], changePending: { kind: 'apply' } }),   // ②a（有改单在等）
    mg('p1', 1, { applyCode: 'KH-CK-P', carTotal: 3, notices: [{ ver: 1, status: 'active', fileID: 'cloud://env/export/merged-0003.xlsx', at: new Date(NOW - 7200000) }] }),   // ②b（组里 2 车，carTotal 3）
    mg('p2', 2, { applyCode: 'KH-CK-P', carTotal: 3, notices: [{ ver: 1, status: 'active', fileID: 'cloud://env/export/merged-0003.xlsx', at: new Date(NOW - 7200000) }] }),
    mg('s1', 1, { applyCode: 'KH-CK-S', notices: [{ ver: 1, status: 'active', fileID: 'cloud://env/export/solo-s1.xlsx' }] }),   // 各自一份：不算合并
    mg('s2', 2, { applyCode: 'KH-CK-S', notices: [{ ver: 1, status: 'active', fileID: 'cloud://env/export/solo-s2.xlsx' }] }));
  // ③ 补账半截 + ④
  const done = (id, x) => Object.assign({ _id: id, code: 'KH-RK-' + id, company: A, customerOpenid: 'o-g', driverPhone: '10000000001', direction: 'in', status: 'completed', rows: [L1], actualRows: [L1] }, x || {});
  S.customer_stock_jobs.push(done('q1'), done('q2'), done('q3'), done('q4'), done('ok9', { ledgered: true }),
    done('k1'), done('k2'), done('k3', { zone: 'A3' }), done('k4'), done('b1', { direction: 'out', batchUnknown: true }), done('b2'));
  const orig = (jid, x) => Object.assign({ _id: 'o_' + jid, jobId: jid, direction: 'in', spec: L1.spec, pieces: 64, weight: 25.6 }, x || {});
  const newKey = jid => CUST.repairLines(S.customer_stock_jobs.find(j => j._id === jid))[0].repairKey;
  S.customer_stock_ledger = [
    orig('ok9'),
    { _id: 'q1a', jobId: 'q1', direction: 'in', spec: L1.spec, pieces: 30, weight: 12 },                    // q1 少（③d）
    orig('q2'), { _id: 'q2r', jobId: 'q2', direction: 'in', spec: L1.spec, pieces: 64, weight: 25.6, kind: 'repair', repairKey: 'x' },   // q2 有补账没关（③c）+ 多
    orig('q4'),
    // 旧键：(i) 原单行没原确认、旧补账没冲回 → 少 + 多（④c）
    { _id: 'repair_k1_in_0', jobId: 'k1', direction: 'in', spec: L1.spec, pieces: 64, weight: 25.6, kind: 'repair', repairKey: 'repair_k1_in' },
    // (ii) 旧补账 + 旧冲回已配对、净 0 → 旧键已配对，不算多；原确认在
    orig('k2'), { _id: 'repair_k2_in_0', jobId: 'k2', direction: 'in', spec: L1.spec, pieces: 64, weight: 25.6, kind: 'repair', repairKey: 'repair_k2_in' },
    { _id: 'repair_k2_in_0_rev', jobId: 'k2', direction: 'out', spec: L1.spec, pieces: 64, weight: 25.6, kind: 'repairRev', repairKey: 'repair_k2_in' },
    // (iii) 单上有库区：旧补账带 zone、旧冲回没 zone——同键净 0，也算已配对
    orig('k3'), { _id: 'repair_k3_in_0', jobId: 'k3', direction: 'in', spec: L1.spec, zone: 'A3', pieces: 64, weight: 25.6, kind: 'repair', repairKey: 'repair_k3_in' },
    { _id: 'repair_k3_in_0_rev', jobId: 'k3', direction: 'out', spec: L1.spec, pieces: 64, weight: 25.6, kind: 'repairRev', repairKey: 'repair_k3_in' },
    // 新键补账（不进旧键段）
    { _id: 'nk4', jobId: 'k4', direction: 'in', spec: L1.spec, pieces: 64, weight: 25.6, kind: 'repair', repairKey: 'NEWKEY_k4' },
    // 旧批次差异流水（47 前样式）+ 它的冲回 + 47 后样式
    orig('b2'), { _id: 'dc1', jobId: 'b2', direction: 'out', spec: 'Φ20×12 KH-RK-20260920-001', pieces: 2, weight: 0.8, kind: 'diffCase', diffCode: 'CY-9', result: '退库' },
    { _id: 'dc1_rev', jobId: 'b2', direction: 'in', spec: 'Φ20×12 KH-RK-20260920-001', pieces: 2, weight: 0.8, kind: 'diffCaseRev', diffCode: 'CY-9' },
    { _id: 'dc2', jobId: 'b2', direction: 'out', spec: 'Φ20×12', pieces: 1, weight: 0.4, kind: 'diffCase', diffCode: 'CY-10' }
  ];
  S.customer_stock_ledger.forEach(x => { if (x.repairKey === 'NEWKEY_k4') x.repairKey = newKey('k4'); });
  S.diff_cases = [
    { _id: 'dq1', code: 'CY-1', kind: '状态与台账不一致', bizType: 'custstock', bizId: 'q1', status: 'open' },
    { _id: 'dq2', code: 'CY-2', kind: '状态与台账不一致', bizType: 'custstock', bizId: 'q2', status: 'review' },
    { _id: 'dq3', code: 'CY-3', kind: '状态与台账不一致', bizType: 'custstock', bizId: 'q3', status: 'open', repairRevertPending: true, revertIds: ['a', 'b'] },
    { _id: 'dq4', code: 'CY-4', kind: '状态与台账不一致', bizType: 'custstock', bizId: 'q4', status: 'closed' },
    { _id: 'dx', code: 'CY-X', kind: '别的差异', bizType: 'custstock', bizId: 'q1', status: 'open' }
  ];
}
const cellsOf = (part, i) => part.rows.map(r => r.cells[i]);
const rowBy = (part, i, v) => (part.rows.find(r => r.cells[i] === v) || {}).cells || [];
(async () => {
  console.log('\n【d357】84 历史只读扫描');
  seed();
  const before = JSON.stringify(S);
  const r = await tool.scan(db, { now: NOW, commit: 'test' });
  ok(JSON.stringify(S) === before, '★ 84-1 跑完桩库一条没变（只读）');
  ok(r.errTotal === 0, '84-2 没读出来 0（' + r.errN.join('/') + '）');
  const p1 = r.p1;
  ok(p1.scanned === 9 && p1.rows.length === 7, '★ 84-3 ① 扫 9 张、命中 7 张（没毛病的、pending 没过 60 秒的不列）（命中 ' + cellsOf(p1, 0).join('、') + '）');
  ok(/①a/.test(rowBy(p1, 0, 'KH-CK-A1')[6]) && /①b/.test(rowBy(p1, 0, 'KH-CK-B1')[6]) && rowBy(p1, 0, 'KH-CK-B1')[7] === 'KH-CK-B1-2', '84-4 ①a 半张、①b 没翻的车列出车号');
  ok(/①c/.test(rowBy(p1, 0, 'KH-CK-C1')[6]) && /truck/.test(rowBy(p1, 0, 'KH-CK-C1')[8]) && /①a、①c/.test(rowBy(p1, 0, 'KH-CK-C2')[6]) && /车数 1≠carTotal 2/.test(rowBy(p1, 0, 'KH-CK-C2')[8]), '★ 84-5 ①c 列出对不上的车和哪一项（truck / 车数）');
  ok(/①d/.test(rowBy(p1, 0, 'KH-CK-D1')[6]) && /①e/.test(rowBy(p1, 0, 'KH-CK-E1')[6]) && rowBy(p1, 0, 'KH-CK-E1')[11] === 'HX-1' && /①e/.test(rowBy(p1, 0, 'KH-CK-E2')[6]) && !rowBy(p1, 0, 'KH-CK-E3').length, '84-6 ①d 通知没发完；①e verify 带核实件号、pending 过 60 秒算、没过不算');
  ok(r.codex.length === 1 && r.codex[0][0] === 'KH-CK-C1' && /报 Codex/.test(rowBy(p1, 0, 'KH-CK-C1')[12]) && /整张撤回/.test(rowBy(p1, 0, 'KH-CK-C2')[12]), '84-7 等谁办：已受理车对不上的报 Codex，writing 的运维整张撤回');
  const p2 = r.p2;
  ok(p2.groups === 3 && p2.cars === 6, '★ 84-8 ② 找出 3 张合并通知单 6 车（各自一份的不算）（' + p2.groups + ' / ' + p2.cars + '）');
  const m2 = rowBy(p2, 2, 'KH-CK-M-2');
  ok(/②c/.test(rowBy(p2, 2, 'KH-CK-M-1')[8]) && /②c/.test(m2[8]) && /②d/.test(m2[8]) && /exception（keeper_confirm）/.test(m2[5]) && m2[9] === 1, '84-9 ②c 已到现场（异常看 prevState）、②d 已办带凭证条数');
  ok(/②a/.test(rowBy(p2, 2, 'KH-CK-N-1')[8]) && /②a/.test(rowBy(p2, 2, 'KH-CK-N-2')[8]) && /②b/.test(rowBy(p2, 2, 'KH-CK-P-1')[8]), '84-10 ②a 混版（当前版换了 / 有改单）、②b 缺车');
  ok(!/cloud:\/\//.test(r.files['84-2-合并通知单.csv']) && /merged-0001\.xlsx|0001\.xlsx/.test(r.files['84-2-合并通知单.csv']), '84-11 文件只出末 12 位，不出链接全文');
  const p3 = r.p3;
  ok(p3.scanned === 4 && /③d/.test(rowBy(p3, 0, 'CY-1')[12]) && /③b/.test(rowBy(p3, 0, 'CY-2')[12]) && /③c/.test(rowBy(p3, 0, 'CY-2')[12]) && /③a/.test(rowBy(p3, 0, 'CY-3')[12]) && !rowBy(p3, 0, 'CY-4').length, '★ 84-12 ③ 只扫「状态与台账不一致」；③a 待冲回、③b 复核中不齐、③c 补过账没关、③d 不齐；关了的不列');
  // ④
  const p4 = r.p4;
  const sub = code => p4.lines.filter(x => x.code === code).map(x => x.sub + ':' + x.state);
  ok(sub('KH-RK-k1').some(s => /④c/.test(s)) && sub('KH-RK-k1').some(s => /少/.test(s)), '★ 84-13 ④c 旧键没冲回：原单行「少」、旧补账那条「多」标 ④c（' + sub('KH-RK-k1').join(' ') + '）');
  ok(!sub('KH-RK-k2').length && !sub('KH-RK-k3').length, '★ 84-14 旧键已配对（含带库区、冲回没库区那种）不算「多」、不进不齐的行');
  const ok2 = p4.oldKey.filter(x => x.id === 'k2'), ok3 = p4.oldKey.filter(x => x.id === 'k3');
  ok(ok2.length === 2 && ok2.every(x => x.paired === '旧键已配对') && ok3.length === 2 && ok3.every(x => x.paired === '旧键已配对') && p4.oldKey.filter(x => x.id === 'k1').every(x => x.paired === '净额不为 0') && !p4.oldKey.some(x => x.id === 'k4'),
    '84-15 旧键补账段：k1、k2、k3 的流水都列，k2、k3 标旧键已配对，新键 k4 不列');
  ok(p4.batchSpec.length === 2 && p4.batchSpec.every(x => x.real === 'Φ20×12' && x.batch === 'KH-RK-20260920-001') && p4.batchSpec.find(x => x.rowId === 'dc1').rev === '是', '★ 84-16 旧批次差异流水：47 前那条和它的冲回列出、拆出真实规格和批次号，47 后那条不列');
  ok(sub('KH-RK-b1').some(s => /④d/.test(s)), '84-17 出库批次不明的单记 ④d');
  ok(!/10000000001|测客户|o-g/.test(Object.keys(r.files).map(k => r.files[k]).join('\n')), '★ 84-18 五个文件里没有司机电话、客户姓名、openid');
  ok(Object.keys(r.files).length === 6 && Object.keys(r.files).every(k => r.files[k].charCodeAt(0) === 0xFEFF) && /扫描开始,20\d\d-/.test(r.files['84-汇总.txt']) && /扫描结束,20\d\d-/.test(r.files['84-汇总.txt']) && /交审核：84 有差异待处置/.test(r.files['84-汇总.txt']) && r.exit === 3, '84-19 六个文件带 BOM（2026-09-27 U13 加 84-5）；汇总有扫描起止时刻、交审核那一行（有差异：有差异待处置、退出 3）');   // 2026-09-27 U2
  ok(r.files['84-1-多车申请.csv'].indexOf('本类汇总') > 0 && r.files['84-3-补账半截.csv'].indexOf('没读出来') > 0, '84-20 每份三段：清单、没读出来、本类汇总');

  // 读失败：各类进「没读出来」，不当空
  const fails = [
    ['① reqResults 读错', () => { S.__throwOn = { reqResults: 'timeout (d357)' }; }, 0],
    ['① reqVerify 读错', () => { S.__throwOn = { reqVerify: 'timeout (d357)' }; }, 0],
    ['③ 台账读错（③ 和 ④ 都进）', () => { S.__throwNth = null; S.__throwOn = { customer_stock_ledger: 'timeout (d357)' }; }, 2],
    ['③ diff_cases 读错（③ 和 ④ 都进）', () => { S.__throwOn = { diff_cases: 'timeout (d357)' }; }, 2]
  ];
  for (const [name, f, idx] of fails) {
    seed(); f();
    const x = await tool.scan(db, { now: NOW });
    S.__throwOn = null;
    ok(x.errTotal > 0 && x.errN[idx] > 0 && /交审核：84 作废重跑/.test(x.files['84-汇总.txt']), '★ 84-21 ' + name + '：进没读出来（' + x.errN.join('/') + '），汇总写作废重跑');
  }
  seed(); S.__throwOn = { diff_cases: 'timeout (d357)' };
  const l4 = await LED.scan(db);
  S.__throwOn = null;
  ok(l4.sum.errJobs === 1, '84-22 cust_ledger_check 读 diff_cases 出错计入没读出来（原来只写在列里、不计数）');
  seed(); S.__throwOn = { customer_stock_jobs: 'timeout (d357)' };
  const xj = await tool.scan(db, { now: NOW });
  S.__throwOn = null;
  ok(xj.errN[0] > 0 && xj.errN[1] > 0 && xj.errN[2] > 0 && xj.errN[3] > 0, '84-23 客户存货整个读不出：四类都记没读出来');
  // 2026-09-27 U2：集合没建不再按 0 件——不具备完整扫描条件、退出 2、汇总不出「过」字
  seed(); S.__missing = ['cust_stock_applies', 'reqVerify'];
  const xm = await tool.scan(db, { now: NOW });
  S.__missing = [];
  ok(xm.exit === 2 && /不具备完整扫描条件（集合不存在：cust_stock_applies/.test(xm.files['84-汇总.txt']) && !/过/.test(xm.files['84-汇总.txt']) && /集合不存在,,cust_stock_applies,不具备完整扫描条件/.test(xm.files['84-1-多车申请.csv']), '84-24 cust_stock_applies 没建：不具备完整扫描条件、退出 2、没有「过」字');
  // 翻页：超过 100 条也读全（orderBy _id）
  seed();
  const n0 = S.customer_stock_jobs.filter(j => Number(j.carTotal) > 1).length;
  for (let i = 0; i < 230; i++) S.customer_stock_jobs.push({ _id: 'z' + String(i).padStart(4, '0'), status: 'keeper_export', carTotal: 2, direction: 'in', company: A, notices: [{ ver: 1, status: 'active', fileID: 'cloud://env/z' + i }] });
  const xp = await tool.scan(db, { now: NOW });
  ok(xp.p2.scanned === n0 + 230 && xp.errTotal === 0, '84-25 客户存货 ' + (n0 + 230) + ' 条多车翻页读全（' + xp.p2.scanned + '）、没读出来 0');
  // 源码只读、不设密钥退出 1
  for (const f of ['../tools/halfdone_check.js', '../tools/cust_ledger_check.js']) {
    const src = fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\/\/[^\n]*/g, '');
    ok(!/\.(add|update|set|remove|delete)\s*\(/.test(src), '★ 84-26 ' + path.basename(f) + ' 源码没有写库调用');
  }
  ok(/orderBy\('_id', 'asc'\)/.test(fs.readFileSync(path.join(__dirname, '../tools/cust_ledger_check.js'), 'utf8')), '84-27 翻页带 orderBy(_id)');
  for (const f of ['halfdone_check.js', 'cust_ledger_check.js']) {
    const env = Object.assign({}, process.env); delete env.TENCENTCLOUD_SECRETID; delete env.TENCENTCLOUD_SECRETKEY;
    const x = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools', f), '--env', 'x', f === 'halfdone_check.js' ? '--dir' : '--out', '/nonexistent/x'], { env: env, encoding: 'utf8' });
    ok(x.status === 1 && /用法/.test(x.stderr) && !/没跑完/.test(x.stderr), '84-28 ' + f + ' 不设密钥：打用法、退出码 1、没发请求（' + x.status + '）');
  }
  console.log(bad ? '❌ d357 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d357 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
