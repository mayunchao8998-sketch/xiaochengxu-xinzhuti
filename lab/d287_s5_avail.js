// d287 · 2026-09-24 云会话代码：同步线云端 S5（1-1、2-1、2-2、6-1；规格-S5S7 §八、演练断言-同步线代码部分 §三 5-2～5-7）
// 可用 = 账面 − 待执行占用 − 已导出在途 − 冻结差异，三桶互斥；页面、提交校验、每日导出同一个函数（custstock.availOf，api / dailyExportMail 逐字一致）
// d258（设计草稿）里 S5 两条抄在这里；S6 那几条等 S6 落了连 d258 一起抄
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const CUST = require('../cloudfunctions/api/custstock.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '运城测试乙建材有限公司', SP = 'Φ20×12', SQ = 'Φ14×9000';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('bt', 'boss', { orgUnit: '公司领导' }),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('g2', 'guest', { company: A, companyKey: A, companyRole: 'staff' }), U('h', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 240, weight: 96 }];
  S.customer_stock_jobs = [];
}
const job = (id, st, w, x) => Object.assign({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: st, truck: 'T' + id, rows: [{ spec: SP, pieces: 30, weight: w }], wenxiBills: [], logs: [] }, x || {});
const bal = async who => { as(who); const r = await api.main({ action: 'custStockList' }); return r.ok ? r.data.balance : null; };
const row = (b, sp) => (b && b[sp || SP]) || {};
const five = x => [x.book, x.reserved, x.inTransit, x.frozen, x.avail].join(' / ');

(async () => {
  console.log('\n【d287】S5 可用四项 + 可用');

  console.log('\n一 · 三个互斥桶（d258 草稿 S5 两条）');
  seed();
  S.customer_stock_jobs = [job('e', 'keeper_export', 12), job('w', 'wenxi_pending', 5), job('c', 'keeper_confirm', 3)];
  let x = row(await bal('o-g'));
  ok(x.book === 96 && x.reserved === 12 && x.inTransit === 8 && x.frozen === 0 && x.avail === 76, '账面 96、待执行占用 12、已导出在途 8、冻结 0、可用 76（' + five(x) + '）');
  ok(x.weight === 76 && x.pieces === 240 - 90, '老字段 weight / pieces 就是可用（页面、hasEnough 读这两个不用改）（' + x.weight + ' / ' + x.pieces + '）');
  S.customer_stock_jobs[0].status = 'wenxi_pending';
  const y = row(await bal('o-g'));
  ok(y.avail === 76 && y.reserved === 0 && y.inTransit === 20, '一车从占用转在途：可用不再额外下降（' + five(y) + '）');
  const g2 = row(await bal('o-g2'));
  ok(g2.avail === 76, '同公司员工看同一份');
  const h = await bal('o-h');
  ok(h && !h[SP], '别家公司：看不到这家的规格');
  // 2026-09-25 审核 5p 第 45 条：只盯了「占用 → 在途」，补「在途 → 确认出库」这一步——走真的 confirmCustStock 写台账
  seed();
  S.customer_stock_jobs = [job('e', 'keeper_export', 12), job('w', 'wenxi_pending', 5), job('c', 'keeper_confirm', 3, { actualRows: [{ spec: SP, pieces: 30, weight: 3 }], wenxiBills: [{ fileID: 'cloud://lab/wenxi/KH-c/a.jpg' }] })];
  const b0 = row(await bal('o-g'));
  as('o-k'); const cf = await api.main({ action: 'confirmCustStock', id: 'c' });
  const b1 = row(await bal('o-g'));
  ok(cf.ok && b0.book === 96 && b0.inTransit === 8 && b1.book === 93 && b1.inTransit === 5 && b1.reserved === 12 && b1.avail === b0.avail && b1.avail === 76,
    '在途一车确认出库：账面 96→93、在途 8→5 同时减，可用 76 不变（不二次下降）（' + (cf.msg || 'ok') + '；' + five(b0) + ' → ' + five(b1) + '）');

  console.log('\n二 · 哪些进桶');
  seed();
  S.customer_stock_jobs = [job('x1', 'exception', 4, { prevState: 'keeper_export' }), job('x2', 'exception', 6, { prevState: 'wenxi_pending' }),
    job('n1', 'canceled', 10), job('n2', 'rejected', 10), job('n3', 'completed', 10), job('n4', 'exception', 10, { prevState: 'completed' }),
    job('i1', 'keeper_export', 50, { direction: 'in' }), job('i2', 'wenxi_pending', 50, { direction: 'in' })];
  x = row(await bal('o-g'));
  ok(x.reserved === 4 && x.inTransit === 6 && x.avail === 86, '异常按标之前那一步归桶（占用 4、在途 6）；取消 / 驳回 / 已完成不算；入库在办不进可用（' + five(x) + '）');

  console.log('\n三 · 冻结差异：挪桶不两边扣');
  seed();
  S.customer_stock_jobs = [job('e', 'keeper_export', 12), job('w', 'wenxi_pending', 8)];
  S.diff_cases = [{ _id: 'cy1', status: 'open', companyKey: A, bizId: 'w', frozen: { spec: SP, weight: 2, pieces: 5 } }];
  x = row(await bal('o-g'));
  ok(x.inTransit === 6 && x.frozen === 2 && x.avail === 76, '差异落在在途那张单上：从在途挪 2 吨进冻结，可用还是 76（' + five(x) + '）');
  // 2026-10-04 C21：删差异复核——已完成单上冻结 4 吨那件改成 open（还在冻）；另放一件库里旧的 review（按已结案，不冻）
  S.diff_cases.push({ _id: 'cy2', status: 'open', companyKey: A, bizId: 'old', frozen: { spec: SP, weight: 4, pieces: 10 } });
  S.diff_cases.push({ _id: 'cy5', status: 'review', companyKey: A, bizId: 'old', frozen: { spec: SP, weight: 5, pieces: 12 } });
  S.diff_cases.push({ _id: 'cy3', status: 'closed', companyKey: A, bizId: 'old', frozen: { spec: SP, weight: 9, pieces: 20 } });
  S.diff_cases.push({ _id: 'cy4', status: 'open', companyKey: B, bizId: 'old', frozen: { spec: SP, weight: 9, pieces: 20 } });
  x = row(await bal('o-g'));
  ok(x.frozen === 6 && x.avail === 72 && x.book === 96, '已完成单上的差异（open）冻结 4 吨：可用 72，账面不动；已关闭的、旧 review（C21 按已结案）、别家的不算（' + five(x) + '）');
  S.diff_cases[0].frozen.weight = 20;
  x = row(await bal('o-g'));
  ok(x.inTransit === 0 && x.frozen === 24 && x.avail === 60, '冻结比那张单还多：在途最多挪到 0，不出负数（' + five(x) + '）');

  console.log('\n四 · 提交校验同一个函数');
  seed();
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SQ, pieces: 40, weight: 104.12 }];
  S.customer_stock_jobs = [Object.assign(job('q1', 'keeper_export', 0), { rows: [{ spec: SQ, pieces: 9, weight: 23.427 }] })];
  S.diff_cases = [{ _id: 'cy9', status: 'open', companyKey: A, bizId: 'old', frozen: { spec: SQ, weight: 62.472, pieces: 24 } }];
  x = row(await bal('o-g'), SQ);
  ok(x.avail === 18.221 && x.pieces === 7, '可用 104.12 − 23.427 − 62.472 = 18.221 吨、7 件（' + five(x) + '）');
  as('o-g'); let r = await api.main({ action: 'submitCustStock', direction: 'out', truck: '晋测·B0001', rows: [{ spec: SQ, pieces: 8, weight: 20.824 }] });
  ok(!r.ok && /可用存货不足/.test(r.msg || ''), '提 8 件 20.824 吨：超可用，拒（' + r.msg + '）');
  as('o-g'); r = await api.main({ action: 'submitCustStock', direction: 'out', truck: '晋测·B0001', rows: [{ spec: SQ, pieces: 7, weight: 18.221 }] });
  ok(r.ok, '提 7 件 18.221 吨：正好，收（' + (r.msg || 'ok') + '）');

  console.log('\n五 · 内部岗不变、同一份');
  seed();
  as('o-k'); r = await api.main({ action: 'custStockList' });
  ok(r.ok && r.data.balance === null, '库管列表：balance 照旧 null（D7 / D4 内部四项等第 7 批）');
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  const fn = src.slice(src.indexOf('async function custAvailable('), src.indexOf('async function custAvailable(') + 1500);
  ok(/CUST\.availOf\(/.test(fn) && !/diffFrozenOf\(/.test(src), 'api 可用只调 custstock.availOf，旧的冻结汇总那一份删了（不两边都扣）');
  const a1 = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/custstock.js')), a2p = path.join(__dirname, '../cloudfunctions/dailyExportMail/custstock.js');
  ok(fs.existsSync(a2p) && Buffer.compare(a1, fs.readFileSync(a2p)) === 0, 'dailyExportMail 里有一份逐字一样的 custstock.js（S6 导出五列用）');
  const pure = CUST.availOf([{ direction: 'in', spec: SP, pieces: 10, weight: 5 }], [job('z', 'keeper_export', 1)], []);
  ok(pure[SP].avail === 4 && pure[SP].reserved === 1, '纯函数：不碰库，给导出直接用');

  console.log(bad ? '\n❌ d287 有 ' + bad + ' 处不对' : '\n✅ d287 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
