// d423 · 2026-09-27 代码：T5③（Codex 第十轮 §二.1）客户存货出库关闸只读扫描 tools/t5_outscan.js
// 桩库造四类各几件 + 入库单 / 已办完 / 已撤的不算：断言各类命中、处置列、通知库管 / 闻喜库两份清单、读失败进「没读出来」不当零、
// 集合不存在按 0 件、桩库跑完一条没变、源码无写调用、不出电话姓名 openid 文件全链、不设密钥打用法退出 1
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const db = require('wx-server-sdk').database();
const tool = require('../tools/t5_outscan.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6, lineId: 'x1' };
const NOW = Date.parse('2026-09-27T04:00:00Z');
const NT = (v, st) => ({ ver: v, status: st || 'active', fileID: 'cloud://env/export/notice-' + v + '-abcdef.xlsx', at: new Date(NOW - 7200000) });
function job(id, status, x) {
  return Object.assign({ _id: id, code: 'KH-CK-' + id, applyCode: 'KH-CK-' + id, carTotal: 1, company: A, companyKey: A, customerName: '测客户', customerOpenid: 'o-g', driverPhone: '10000000001', driverName: '测司机',
    direction: 'out', status: status, rows: [Object.assign({}, L1)], createdAt: new Date(NOW - 86400000) }, x || {});
}
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__missing = []; S.__throwNth = null;
  S.cust_stock_applies = [
    { _id: 'csa_w', applyCode: 'KH-CK-W', direction: 'out', company: A, state: 'writing', carTotal: 2, openid: 'o-g', at: new Date(NOW) },   // 1a
    { _id: 'csa_v', applyCode: 'KH-CK-V', direction: 'out', company: A, state: 'voiding', carTotal: 2 },                                    // 1a
    { _id: 'csa_a', applyCode: 'KH-CK-OK', direction: 'out', company: A, state: 'accepted', carTotal: 2 },                                   // 不算
    { _id: 'csa_i', applyCode: 'KH-RK-W', direction: 'in', company: A, state: 'writing', carTotal: 2 }                                      // 入库：不算
  ];
  S.customer_stock_jobs = [
    job('ap1', 'applying'),                                                                  // 1b
    job('ke1', 'keeper_export'),                                                             // 1c 没导通知单
    job('ke2', 'keeper_export', { notices: [NT(1, 'void')] }),                               // 1c 通知单作废了
    job('ex1', 'keeper_export', { notices: [NT(1)] }),                                       // 2
    job('ex2', 'exception', { prevState: 'keeper_export', notices: [NT(1, 'void'), NT(2)] }),  // 2（异常看 prevState，当前第 2 版）
    job('ex3', 'keeper_export', { exported: true, noticeFileID: 'cloud://env/export/old-style-00001.xlsx', exportTime: new Date(NOW - 3600000) }),   // 2（老样式通知单）
    job('wp1', 'wenxi_pending', { notices: [NT(1)] }),                                       // 3a
    job('wp2', 'exception', { prevState: 'wenxi_pending', notices: [NT(1)], pauseAgreed: { at: new Date(NOW) } }),   // 3a
    job('kc1', 'keeper_confirm', { notices: [NT(1)], wenxiBills: [{ ver: 1 }] }),            // 3b
    job('done', 'completed', { notices: [NT(1)] }), job('cx', 'canceled', { notices: [NT(1)] }), job('rj', 'rejected'),   // 不算
    job('in1', 'keeper_export', { direction: 'in', notices: [NT(1)] }), job('in2', 'wenxi_pending', { direction: 'in', notices: [NT(1)] }), job('in3', 'applying', { direction: 'in' }),   // 入库：不算
    job('dj', 'completed'), job('dk', 'completed', { direction: 'in' })
  ];
  S.diff_cases = [
    { _id: 'd1', code: 'CY-1', kind: '件数不符', bizType: 'custstock', bizId: 'dj', status: 'open' },       // 4a
    { _id: 'd2', code: 'CY-2', kind: '转人工', bizType: 'custstock', bizId: 'kc1', status: 'review' },     // 4a 转人工
    { _id: 'd3', code: 'CY-3', kind: '件数不符', bizType: 'custstock', bizId: 'dk', status: 'open' },       // 4b 入库
    { _id: 'd4', code: 'CY-4', kind: '件数不符', bizType: 'custstock', bizId: 'dj', status: 'closed' },     // 关了：不算
    { _id: 'd5', code: 'CY-5', kind: '件数不符', bizType: 'order', bizId: 'dj', status: 'open' }            // 不是客户存货：不算
  ];
}
const col = (p, i) => p.rows.map(r => r.cells[i]);
const rowBy = (p, i, v) => (p.rows.find(r => r.cells[i] === v) || {}).cells || [];
(async () => {
  console.log('\n【d423】T5③ 客户存货出库关闸只读扫描');
  seed();
  const before = JSON.stringify(S);
  const r = await tool.scan(db, { now: NOW, commit: 'test' });
  ok(JSON.stringify(S) === before, '★ 423-1 跑完桩库一条没变（只读）');
  ok(r.errTotal === 0, '423-2 没读出来 0（' + r.errN.join('/') + '）');
  ok(r.p1.rows.length === 5 && r.p1.bySub['1a'] === 2 && r.p1.bySub['1b'] === 1 && r.p1.bySub['1c'] === 2, '★ 423-3 历史半成品 5 件：申请写了一半 2、待提交 1、已受理没导（含通知单作废）2；入库、已受理的申请不算（' + col(r.p1, 1).concat(col(r.p1, 6)).filter(Boolean).join('、') + '）');
  ok(r.p2.rows.length === 3 && ['KH-CK-ex1', 'KH-CK-ex2', 'KH-CK-ex3'].every(c => rowBy(r.p2, 0, c).length) && /第 2 版/.test(rowBy(r.p2, 0, 'KH-CK-ex2')[4]) && /exception（keeper_export）/.test(rowBy(r.p2, 0, 'KH-CK-ex2')[3]), '★ 423-4 已导出通知单 3 张：异常看 prevState、带当前版次、老样式通知单也认');
  ok(r.p3.rows.length === 3 && r.p3.bySub['3a'] === 2 && r.p3.bySub['3b'] === 1 && rowBy(r.p3, 0, 'KH-CK-kc1')[5] === 1 && rowBy(r.p3, 0, 'KH-CK-wp2')[6] === '是', '★ 423-5 在途 3 车：待闻喜库 2（含异常）、待库管确认 1；带凭证条数、已同意暂停');
  ok(!['done', 'cx', 'rj', 'in1', 'in2', 'in3'].some(id => [r.p1, r.p2, r.p3].some(p => p.rows.some(x => x.cells.indexOf(id) >= 0))), '423-6 已办完、已撤、已驳回、入库单都不列');
  ok(r.p4.rows.length === 3 && r.p4.bySub['4a'] === 2 && r.p4.bySub['4b'] === 1 && !rowBy(r.p4, 0, 'CY-4').length && !rowBy(r.p4, 0, 'CY-5').length && /人工核对/.test(rowBy(r.p4, 0, 'CY-2')[8]), '★ 423-7 未核差异：open / review 的客户存货差异 3 件（出库 2、入库 1），关了的、别的业务不列；转人工的处置写人工核对');
  ok([r.p1, r.p2, r.p3, r.p4].every(p => p.rows.every(x => String(x.cells[x.cells.length - (p === r.p1 || p === r.p4 ? 2 : 1)] || '').length > 0)), '★ 423-8 每一行都有处置');
  const K = r.tellK.map(x => x[0]), W = r.tellW.map(x => x[0]);
  const both = ['KH-CK-ex1', 'KH-CK-ex2', 'KH-CK-ex3', 'KH-CK-wp1', 'KH-CK-wp2', 'KH-CK-kc1'];
  ok(both.every(c => K.indexOf(c) >= 0 && W.indexOf(c) >= 0), '★ 423-9 已导出、在途的每一单都进「通知库管」「通知闻喜库」两份（' + K.length + ' / ' + W.length + '）');
  ok(K.indexOf('KH-CK-dj') >= 0 && W.indexOf('KH-CK-dj') < 0 && K.indexOf('KH-CK-dk') < 0 && W.length === 6, '423-10 出库未核差异只通知库管；入库差异不进通知');
  const all = Object.keys(r.files).map(k => r.files[k]).join('\n');
  ok(!/10000000001|测客户|测司机|o-g|cloud:\/\//.test(all) && /abcdef\.xlsx/.test(r.files['t5-2-已导出通知单.csv']), '★ 423-11 七个文件里没有电话、姓名、openid、文件链接全文（只出末 12 位）');
  ok(Object.keys(r.files).length === 7 && Object.keys(r.files).every(k => r.files[k].charCodeAt(0) === 0xFEFF) && /扫描开始,20\d\d-/.test(r.files['t5-汇总.txt']) && /扫描结束,20\d\d-/.test(r.files['t5-汇总.txt']) && /交审核：T5③ 有差异待处置/.test(r.files['t5-汇总.txt']) && r.exit === 3, '423-12 七个文件带 BOM；汇总有扫描起止时刻、交审核那一行（有差异：有差异待处置、退出 3）');   // 2026-09-27 U2：不再印单个截止时点、有差异不出「过」
  // 读失败：进「没读出来」，不当零
  const fails = [
    ['客户存货整个读不出（四类都进）', { customer_stock_jobs: 'timeout (d423)' }, [0, 1, 2, 3]],
    ['申请主记录读错', { cust_stock_applies: 'timeout (d423)' }, [0]],
    ['差异读错', { diff_cases: 'timeout (d423)' }, [3]]
  ];
  for (const [name, th, idx] of fails) {
    seed(); S.__throwOn = th;
    const x = await tool.scan(db, { now: NOW });
    S.__throwOn = null;
    ok(idx.every(i => x.errN[i] > 0) && /交审核：T5③ 作废重跑/.test(x.files['t5-汇总.txt']) && /清单不全/.test(x.files['t5-通知库管.csv']) && /清单不全/.test(x.files['t5-通知闻喜库.csv']), '★ 423-13 ' + name + '：进没读出来（' + x.errN.join('/') + '），汇总作废重跑、两份通知清单标不全');
  }
  seed(); S.diff_cases.push({ _id: 'd9', code: 'CY-9', kind: '件数不符', bizType: 'custstock', bizId: 'gone', status: 'open' });
  const xg = await tool.scan(db, { now: NOW });
  ok(xg.errN[3] === 1 && /单 gone 查不到/.test(xg.files['t5-4-未核差异.csv']), '423-14 差异挂的单查不到：记没读出来，不当没有');
  // 2026-09-27 U2：集合没建不再按 0 件——不具备完整扫描条件、退出 2、汇总不出「过」字
  seed(); S.__missing = ['cust_stock_applies', 'diff_cases'];
  const xm = await tool.scan(db, { now: NOW });
  S.__missing = [];
  ok(xm.exit === 2 && /不具备完整扫描条件（集合不存在：cust_stock_applies、diff_cases）/.test(xm.files['t5-汇总.txt']) && !/过/.test(xm.files['t5-汇总.txt']) && /不适用签认.*,cust_stock_applies,签认人/.test(xm.files['t5-汇总.txt']), '423-15 申请主记录、差异集合没建：不具备完整扫描条件、退出 2、没有「过」字、留人工签认栏');
  // 翻页
  seed();
  for (let i = 0; i < 230; i++) S.customer_stock_jobs.push(job('z' + String(i).padStart(4, '0'), 'wenxi_pending', { notices: [NT(1)] }));
  const xp = await tool.scan(db, { now: NOW });
  ok(xp.p3.rows.length === 233 && xp.errTotal === 0, '423-16 超过 100 条翻页读全（在途 ' + xp.p3.rows.length + '）');
  // 2026-09-27 口径审 5cf7bc8 ③：停用中的通知单算已发出——进第 2 类（不落 1c）、在途车版次照列，都标停用中，两份通知清单都有
  seed();
  S.customer_stock_jobs.push(job('vd1', 'keeper_export', { notices: [NT(1, 'voiding')] }), job('vd2', 'wenxi_pending', { notices: [NT(2, 'voiding')] }));
  const xv = await tool.scan(db, { now: NOW });
  const kv = xv.files['t5-通知库管.csv'], wv = xv.files['t5-通知闻喜库.csv'];
  ok(rowBy(xv.p2, 0, 'KH-CK-vd1').length > 0 && !xv.p1.rows.some(x => x.cells.indexOf('vd1') >= 0) && /第 1 版 .*（停用中）/.test(rowBy(xv.p2, 0, 'KH-CK-vd1')[4]) && /第 2 版 .*（停用中）/.test(rowBy(xv.p3, 0, 'KH-CK-vd2')[4])
    && /KH-CK-vd1/.test(kv) && /KH-CK-vd1/.test(wv) && /KH-CK-vd2/.test(kv) && /KH-CK-vd2/.test(wv) && /等闻喜库确认停用/.test(rowBy(xv.p2, 0, 'KH-CK-vd1')[6]), '★ 423-19 停用中的通知单：进已导出（不当没导）、在途版次照列，标停用中，两份通知都有');
  // 源码只读、不设密钥退出 1
  const src = fs.readFileSync(path.join(__dirname, '../tools/t5_outscan.js'), 'utf8').replace(/\/\/[^\n]*/g, '');
  ok(!/\.(add|update|set|remove|delete)\s*\(/.test(src) && !/wx-server-sdk|cloudfunctions', 'api', 'index/.test(src), '★ 423-17 源码没有写库调用、不引云函数入口');
  const env = Object.assign({}, process.env); delete env.TENCENTCLOUD_SECRETID; delete env.TENCENTCLOUD_SECRETKEY;
  const x = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/t5_outscan.js'), '--env', 'x', '--dir', '/nonexistent/x'], { env: env, encoding: 'utf8' });
  ok(x.status === 1 && /用法/.test(x.stderr) && !/没跑完/.test(x.stderr), '423-18 不设密钥：打用法、退出码 1、没发请求（' + x.status + '）');
  console.log(bad ? '❌ d423 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d423 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
