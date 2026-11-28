// d331 · 2026-09-26 本机代码：审核 5bt 第 57 条——tools/cust_ledger_check.js 只读核对脚本（规格-57 §5）：
// 用 lab 桩当数据库跑一遍：齐的单不列、不齐的逐行列出状态字、读台账出错的单单列不当齐、只读（源码里没有写库调用、跑完库里一条没变）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const db = require('wx-server-sdk').database();
const tool = require('../tools/cust_ledger_check.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
(async () => {
  console.log('\n【d331】57 只读核对脚本');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const job = (id, rows, x) => Object.assign({ _id: id, code: 'KH-' + id, direction: 'in', status: 'completed', company: A, customerOpenid: 'o-g', driverPhone: '13800000001', actualRows: rows, rows: rows }, x || {});
  const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6 };
  S.customer_stock_jobs = [job('ok1', [L1], { ledgered: true }), job('few', [L1]), job('err', [L1]), job('todo', [L1], { status: 'keeper_confirm' })];
  S.customer_stock_ledger = [{ _id: 'x1', jobId: 'ok1', direction: 'in', spec: L1.spec, pieces: 64, weight: 25.6 }, { _id: 'x2', jobId: 'few', direction: 'in', spec: L1.spec, pieces: 30, weight: 12 }];
  S.diff_cases = [{ _id: 'dfew', code: 'CY-1', kind: '状态与台账不一致', status: 'open', bizId: 'few' }];
  const snap = JSON.stringify(S);
  const P = Object.getPrototypeOf(db.collection('x')), g0 = P.get;
  P.get = async function () { if (this.name === 'customer_stock_ledger' && this.w && this.w.jobId === 'err') { const e = new Error('database request timeout (d331)'); e.errCode = -501001; throw e; } return g0.call(this); };
  const r = await tool.scan(db);
  P.get = g0;
  ok(r.sum.jobs === 3 && r.lines.length === 1 && r.lines[0].code === 'KH-few' && r.lines[0].state === '少' && r.lines[0].gap === 'CY-1', '★ 57-t1 只扫已完成的单；齐的不列，不齐的逐行列（少、带差异号）（' + JSON.stringify(r.lines) + '）');
  ok(r.errs.length === 1 && r.errs[0].code === 'KH-err' && !r.lines.some(x => x.code === 'KH-err'), '★ 57-t2 读台账出错的单单列一段，不当齐、不当空');
  ok(r.text.charCodeAt(0) === 0xFEFF && /汇总/.test(r.text) && /没读出来,1 张/.test(r.text) && !/13800000001/.test(r.text), '57-t3 CSV 带 BOM、末尾汇总、不含司机电话');
  ok(JSON.stringify(S) === snap, '★ 57-t4 跑完库里一条没变（只读）');
  const src = fs.readFileSync(path.join(__dirname, '../tools/cust_ledger_check.js'), 'utf8').replace(/\/\/[^\n]*/g, '');
  ok(!/\.(add|update|set|remove)\s*\(/.test(src), '57-t5 源码里没有写库调用（add / update / set / remove）');
  // 审核 5co 并进 57：每日导出的客户存货表读台账失败 → 失败关闭（不出一张全 0 的表）
  const { load } = require('./load');
  const core = load('cloudfunctions/dailyExportMail/exportCore.js');
  S.__throwOn = { customer_stock_ledger: 'database request timeout (d331)' };
  let thrown = false; try { await core.buildCustStockBook('2026-09-26 18:00'); } catch (e) { thrown = true; }
  S.__throwOn = null;
  const okBook = await core.buildCustStockBook('2026-09-26 18:00').then(x => !!x && x.count >= 0, () => false);
  ok(thrown && okBook, '★ 57-t6 每日导出客户存货表：读台账出错就不出表（抛给调用处记「没导出」），读得到照常出');
  console.log(bad ? '\n❌ d331 有 ' + bad + ' 处不对' : '\n✅ d331 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
