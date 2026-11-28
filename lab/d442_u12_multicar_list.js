// d442 · 2026-09-27 U12（第十一轮落实单；Codex X9）：历史多车逐车清单 tools/u12_multicar_list.js
// 桩库造各状态的多车：断言逐车列出、通知单类别、处理结论、需要有人办件数；单车单不列、同申请号别家公司不并组；
// 桩库跑完一条没变、不出电话姓名 openid 文件全链、集合缺失退出 2 不出「过」字、读错进「没读出来」、源码无写调用、不设密钥退出 1
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const db = require('wx-server-sdk').database();
const tool = require('../tools/u12_multicar_list.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙物流有限公司';
const F = k => 'cloud://env/export/notice-' + k + '-abcdef.xlsx';
function job(apply, seq, total, status, x) {
  return Object.assign({ _id: apply + '_' + seq, code: apply + '-' + seq, applyCode: apply, carSeq: seq, carTotal: total, company: A, companyKey: A, customerName: '测客户', customerOpenid: 'o-g',
    driverPhone: '10000000001', driverName: '测司机', direction: 'in', status: status }, x || {});
}
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__missing = []; S.__throwNth = null;
  S.customer_stock_jobs = [
    // 甲：3 车入库，合并单一份，第 1 车已逐车重生成（单车单）
    job('KH-RK-J', 1, 3, 'keeper_export', { noticeFileID: F('j1'), noticeCars: 1 }),
    job('KH-RK-J', 2, 3, 'keeper_export', { noticeFileID: F('jm'), noticeCars: 3 }),
    job('KH-RK-J', 3, 3, 'keeper_export', { noticeFileID: F('jm') }),                 // 旧单未标
    // 乙：3 车入库，半转
    job('KH-RK-Y', 1, 3, 'keeper_confirm', { noticeFileID: F('ym') }),
    job('KH-RK-Y', 2, 3, 'wenxi_pending', { noticeFileID: F('ym') }),
    job('KH-RK-Y', 3, 3, 'exception', { prevState: 'wenxi_pending', noticeFileID: F('ym') }),
    // 丙：2 车出库
    job('KH-CK-B', 1, 2, 'keeper_confirm', { direction: 'out', noticeFileID: F('bm') }),
    job('KH-CK-B', 2, 2, 'wenxi_pending', { direction: 'out', noticeFileID: F('bm') }),
    // 丁：2 车待审；戊：一车没生成、一车已办结；己：已终止、未受理
    job('KH-RK-D', 1, 2, 'pending_approval'), job('KH-RK-D', 2, 2, 'pending_approval'),
    job('KH-RK-W', 1, 2, 'keeper_export'), job('KH-RK-W', 2, 2, 'completed', { noticeFileID: F('w2'), noticeCars: 1 }),
    job('KH-RK-X', 1, 2, 'canceled'), job('KH-RK-X', 2, 2, 'applying'),
    // 只剩一车在库、单上 carTotal 2：照列
    job('KH-RK-L', 2, 2, 'rejected'),
    // 单车单：不列；同申请号别家公司各一车：不并组、不列
    job('KH-RK-S', 1, 1, 'keeper_export', { noticeFileID: F('s'), noticeCars: 1 }),
    job('KH-RK-Q', 1, 1, 'keeper_export', { noticeFileID: F('q') }), job('KH-RK-Q', 1, 1, 'keeper_export', { _id: 'q_b', company: B, companyKey: B, noticeFileID: F('qb') })
  ];
}
const by = (r, code) => r.rows.find(x => x[1] === code) || [];
(async () => {
  console.log('\n【d442】U12 历史多车逐车清单');
  seed();
  const before = JSON.stringify(S);
  const r = await tool.scan(db, { commit: 'test' });
  ok(JSON.stringify(S) === before, '★ 442-1 跑完桩库一条没变（只读）');
  ok(r.rows.length === 15 && !by(r, 'KH-RK-S-1').length && !by(r, 'KH-RK-Q-1').length, '★ 442-2 多车逐车 15 行；单车单、同申请号别家公司的单车不列（' + r.rows.length + '）');
  ok(by(r, 'KH-RK-J-1')[7] === '单车单' && by(r, 'KH-RK-J-2')[7] === '合并单或旧单未标' && by(r, 'KH-RK-J-3')[7] === '合并单或旧单未标' && by(r, 'KH-RK-W-1')[7] === '无', '★ 442-3 通知单类别：noticeCars 1 单车单；3 或没标记的合并单或旧单未标；没文件的无');
  ok(/可逐车导出/.test(by(r, 'KH-RK-J-1')[9]) && /逐车重新生成.*导出会被拒/.test(by(r, 'KH-RK-J-2')[9]) && /逐车重新生成/.test(by(r, 'KH-RK-J-3')[9]) && /先逐车生成/.test(by(r, 'KH-RK-W-1')[9]), '★ 442-4 待导出三种：单车单可导、合并/旧单先重生成、没单先生成');
  ok(/按车确认/.test(by(r, 'KH-RK-Y-1')[9]) && /只动本车/.test(by(r, 'KH-RK-Y-2')[9]) && /^先按异常处理，解除后：闻喜库按车上传只动本车$/.test(by(r, 'KH-RK-Y-3')[9]) && by(r, 'KH-RK-Y-3')[4] === 'exception（wenxi_pending）', '★ 442-5 入库在途：待库管确认按车确认、待闻喜库只动本车、异常先按异常处理再看 prevState');
  ok(/停止放行/.test(by(r, 'KH-CK-B-1')[9]) && /停在待库管确认/.test(by(r, 'KH-CK-B-2')[9]), '★ 442-6 出库：待库管确认停止放行、待闻喜库照记停在待库管确认');
  ok(/连带.*兄弟车/.test(by(r, 'KH-RK-D-1')[9]) && /已办结不动/.test(by(r, 'KH-RK-W-2')[9]) && /已终止不动/.test(by(r, 'KH-RK-X-1')[9]) && /已终止不动/.test(by(r, 'KH-RK-L-2')[9]) && /84 ①/.test(by(r, 'KH-RK-X-2')[9]), '442-7 待审写连带边界、办结和终止不动、未受理交 84 ①');
  ok(r.need === 12 && by(r, 'KH-RK-W-2')[10] === '否' && by(r, 'KH-RK-J-1')[10] === '是' && r.exit === 3, '★ 442-8 需要有人办 12 车（不含办结 1、终止 2），有差异退出 3（' + r.need + ' / ' + r.exit + '）');
  ok(r.rows.every(x => x[9]), '442-9 每一行都有处理结论');
  ok(by(r, 'KH-RK-L-2')[5] === '1 / 2' && by(r, 'KH-RK-J-2')[5] === '3 / 3' && by(r, 'KH-RK-J-2')[6] === 2, '442-10 车数列出库里几车 / 单上几车、第几车');
  const all = Object.keys(r.files).map(k => r.files[k]).join('\n');
  ok(!/10000000001|测客户|测司机|o-g|cloud:\/\//.test(all) && /abcdef\.xlsx/.test(r.files['u12-多车逐车.csv']), '★ 442-11 文件里没有电话、姓名、openid、文件链接全文（只出末 12 位）');
  ok(Object.keys(r.files).every(k => r.files[k].charCodeAt(0) === 0xFEFF) && /扫描开始,20\d\d-/.test(r.files['u12-汇总.txt']) && /交审核：U12 有差异待处置/.test(r.files['u12-汇总.txt']), '442-12 两个文件带 BOM；汇总有起止时刻和交审核那一行');
  // 读错
  seed(); S.__throwOn = { customer_stock_jobs: 'timeout (d442)' };
  const xe = await tool.scan(db, {});
  S.__throwOn = null;
  ok(xe.exit === 2 && xe.errs.length === 1 && /timeout \(d442\)/.test(xe.files['u12-多车逐车.csv']) && /交审核：U12 作废重跑/.test(xe.files['u12-汇总.txt']) && !/交审核：U12 过/.test(xe.files['u12-汇总.txt']), '★ 442-13 读错：进没读出来、作废重跑、退出 2');
  // 集合没建
  seed(); S.__missing = ['customer_stock_jobs'];
  const xm = await tool.scan(db, {});
  S.__missing = [];
  ok(xm.exit === 2 && /不具备完整扫描条件（集合不存在：customer_stock_jobs）/.test(xm.files['u12-汇总.txt']) && !/过/.test(xm.files['u12-汇总.txt']) && /不适用签认/.test(xm.files['u12-汇总.txt']), '★ 442-14 集合没建：不具备完整扫描条件、退出 2、没有「过」字、留签认栏');
  // 没有多车：过
  seed(); S.customer_stock_jobs = S.customer_stock_jobs.filter(j => j.carTotal === 1);
  const x0 = await tool.scan(db, {});
  ok(x0.exit === 0 && x0.rows.length === 0 && /交审核：U12 过/.test(x0.files['u12-汇总.txt']), '442-15 没有多车：读完无差异、退出 0');
  // 翻页
  seed();
  for (let i = 1; i <= 230; i++) S.customer_stock_jobs.push(job('KH-RK-P', i, 230, 'keeper_export', { noticeFileID: F('pm') }));
  const xp = await tool.scan(db, {});
  ok(xp.rows.length === 245 && xp.errs.length === 0, '442-16 超过 100 条翻页读全（' + xp.rows.length + '）');
  // 源码只读、不设密钥退出 1
  const src = fs.readFileSync(path.join(__dirname, '../tools/u12_multicar_list.js'), 'utf8').replace(/\/\/[^\n]*/g, '');
  ok(!/\.(add|update|set|remove|delete)\s*\(/.test(src) && !/wx-server-sdk|cloudfunctions/.test(src), '★ 442-17 源码没有写库调用、不引云函数');
  const env = Object.assign({}, process.env); delete env.TENCENTCLOUD_SECRETID; delete env.TENCENTCLOUD_SECRETKEY; delete env.SCAN_TEST_SDK;
  const x = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/u12_multicar_list.js'), '--env', 'x', '--dir', '/nonexistent/x'], { env: env, encoding: 'utf8' });
  ok(x.status === 1 && /用法/.test(x.stderr) && !/没跑完/.test(x.stderr), '442-18 不设密钥：打用法、退出码 1（' + x.status + '）');
  console.log(bad ? '❌ d442 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d442 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
