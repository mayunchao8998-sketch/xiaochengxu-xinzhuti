// d293 · 2026-09-24 云会话代码：客户存货页 D7 / D2 / D4（预览 D7 v2、D1D2、D4）实跑
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 40));
const A = '山西测试甲钢铁有限公司', SP = 'Φ14×9000';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('k', 'keeper'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 40, weight: 104.12, batch: 'KH-RK-0918-1', zone: 'A-01', date: '2026-09-18', truck: '晋测·R1', code: 'KH-RK-0918-1' }];
  const j = (id, dir, st, p) => ({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g', companyKey: A, company: A, direction: dir, status: st, truck: '晋测·' + id, rows: [{ spec: SP, pieces: p, weight: Number((p * 2.603).toFixed(3)) }], wenxiBills: [], logs: [], rev: 1, createTime: new Date() });
  S.customer_stock_jobs = [j('o1', 'out', 'keeper_export', 9), j('i1', 'in', 'wenxi_pending', 8), j('x1', 'out', 'exception', 2)];
  S.customer_stock_jobs[2].prevState = 'keeper_export';
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
}
async function open(who, role) {
  as(who); const me = (await api.main({ action: 'me' })).data.user;
  global.wx.setStorageSync('user_role', role);
  const calls = [];
  global.wx.getRandomValues = o => { const b = require('crypto').randomBytes(o.length); o.success({ randomValues: new Uint8Array(b).buffer }); };
  const pg = mkPage('pages/custstock/index.js', { me: me, alert() {}, modal() {},
    call: async (a, d) => { calls.push([a, d]); as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg._calls = calls; pg.selectComponent = () => null;
  pg.onLoad({}); pg.onShow(); await flush(); await flush();
  return pg;
}

(async () => {
  console.log('\n【d293】客户存货页 · D7 / D2 / D4');

  console.log('\n一 · D7 我的存货');
  seed();
  let pg = await open('o-g', 'guest');
  ok(pg.data.sum && pg.data.sum.inbound === '20.824 吨 · 1 车' && pg.data.sum.toExport === '23.427 吨 · 1 车' && pg.data.sum.inTransit === '没有', '三格：入库中、待导出、在途（没有的写「没有」）（' + JSON.stringify(pg.data.sum) + '）');
  const b = pg.data.balance[0] || {};
  ok(b.book === '104.120' && b.weight === '75.487' && b.lock === true, '账面 104.120 · 可用 75.487（占用 + 异常占着），琥珀');
  pg.openLedger({ currentTarget: { dataset: { spec: SP } } }); await flush();
  ok(pg.data.ledOpen && pg.data.ledger.length === 1 && pg.data.ledger[0].w === '+104.120' && pg.data.ledger[0].slot === 'A-01' && !/KH-RK-0918-1\b.*batch/.test(JSON.stringify(pg.data.ledger)), '点规格：台账流水按规格，入 +104.120 · A-01');

  console.log('\n二 · D2 再加一辆车 → 摘要 → 确认提交');
  pg.setData({ direction: 'in', truck: '晋测·A0001', driver: '司机一', driverPhone: '10000000001', rows: [{ spec: SP, pieces: '9', weight: '23.427' }] });
  pg.addCar();
  pg.carInput({ currentTarget: { dataset: { c: 0, f: 'truck' } }, detail: { value: '晋测·A0002' } });
  pg.carInput({ currentTarget: { dataset: { c: 0, f: 'driver' } }, detail: { value: '司机二' } });
  pg.carRowInput({ currentTarget: { dataset: { c: 0, i: 0, f: 'spec' } }, detail: { value: SP } });
  pg.carRowInput({ currentTarget: { dataset: { c: 0, i: 0, f: 'pieces' } }, detail: { value: '8' } });
  pg.carRowInput({ currentTarget: { dataset: { c: 0, i: 0, f: 'weight' } }, detail: { value: '20.824' } });
  pg.submit(); await flush();
  const sm = pg.data.summary || {};
  ok(pg.data.summaryShow && sm.cars === 2 && sm.trucks[1].truck === '晋测·A0002' && sm.total === '44.251' && !pg._calls.some(c => c[0] === 'submitCustStock'), '摘要：两辆车、合计 44.251 吨，还没提交');
  pg.confirmSummary(); await flush(); await flush(); await flush();
  const sub = pg._calls.filter(c => c[0] === 'submitCustStock');
  const jobs = S.customer_stock_jobs.filter(j => j.applyCode);
  ok(sub.length === 1 && Array.isArray(sub[0][1].trucks) && sub[0][1].trucks.length === 2 && jobs.length === 2 && jobs[0].applyCode === jobs[1].applyCode, '确认提交：一张申请两车（trucks[]），服务端拆成两张按车单');
  ok(!pg.data.summaryShow && !(pg.data.cars || []).length, '交上了：摘要收起、第 2 辆车清掉');

  console.log('\n三 · D4 库管七格');
  seed();
  pg = await open('o-k', 'keeper');
  const c = pg.data.counts || {};
  ok(c.outExport === 1 && c.inWenxi === 1 && c.exception === 1, '七格计数（' + JSON.stringify(c) + '）');
  pg.pickCell({ currentTarget: { dataset: { c: 'exception' } } });
  ok(pg.data.cell === 'exception' && pg.data.jobs.length === 1 && pg.data.jobs[0]._id === 'x1', '点「异常」：只看异常那一张');
  pg.pickCell({ currentTarget: { dataset: { c: 'exception' } } });
  ok(!pg.data.cell && pg.data.jobs.length === 3, '再点一次：回全部');

  console.log('\n四 · D1 出库确认半屏');
  const seedD1 = () => {
    seed();
    S.customer_stock_ledger = [
      { companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 9, weight: 23.427, batch: 'KH-RK-0918-1', zone: 'A-01', date: '2026-09-18' },
      { companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 9, weight: 23.427, batch: 'KH-RK-0922-1', zone: 'A-02', date: '2026-09-22' }];
    S.customer_stock_jobs = [{ _id: 'c1', code: 'KH-CK-T-1', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: 'keeper_confirm', exported: true, truck: '晋测·C1',
      rows: [{ spec: SP, pieces: 9, weight: 23.427 }], actualRows: [{ spec: SP, pieces: 9, weight: 23.427 }], wenxiBills: [{ ver: 1, current: true, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] }], logs: [], rev: 3, createTime: new Date() }];
  };
  seedD1();
  pg = await open('o-k', 'keeper');
  pg.confirm({ currentTarget: { dataset: { id: 'c1' } } }); await flush(); await flush();
  ok(pg.data.d1Open && pg.data.d1Mode === 'sugg' && pg.data.d1Sugg.length === 1 && pg.data.d1Sugg[0].batch === 'KH-RK-0918-1' && pg.data.d1Opts.length === 2, '确认出账半屏：默认按建议（0918 批 23.427），可选两个批次');
  pg.d1Submit(); await flush(); await flush(); await flush();
  ok(S.customer_stock_ledger.some(x => x.jobId === 'c1' && x.batch === 'KH-RK-0918-1') && !S.customer_stock_jobs[0].batchChanged, '按建议确认：一个字不用填，扣 0918 批');
  seedD1();
  pg = await open('o-k', 'keeper');
  pg.confirm({ currentTarget: { dataset: { id: 'c1' } } }); await flush(); await flush();
  pg.d1Pick({ currentTarget: { dataset: { m: 'edit' } } });
  pg.onD1W({ currentTarget: { dataset: { i: 0 } }, detail: { value: '' } }); pg.onD1W({ currentTarget: { dataset: { i: 1 } }, detail: { value: '23.427' } });
  pg.d1Submit(); await flush(); await flush(); await flush();
  const J1 = S.customer_stock_jobs[0];
  ok(J1.status === 'completed' && S.customer_stock_ledger.some(x => x.jobId === 'c1' && x.batch === 'KH-RK-0922-1') && J1.batchChanged && J1.batchNoReason, '改批次、不选原因：照样确认，扣 0922 批，挂「库管未写原因」');
  seedD1();
  pg = await open('o-k', 'keeper');
  pg.confirm({ currentTarget: { dataset: { id: 'c1' } } }); await flush(); await flush();
  pg.d1Pick({ currentTarget: { dataset: { m: 'unknown' } } });
  pg.d1Submit(); await flush(); await flush(); await flush();
  ok(S.customer_stock_ledger.some(x => x.jobId === 'c1' && x.batch === '批次不明') && S.customer_stock_jobs[0].batchUnknown === true, '批次不明：照记车和吨数');

  console.log(bad ? '\n❌ d293 有 ' + bad + ' 处不对' : '\n✅ d293 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
