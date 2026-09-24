// d286 · 2026-09-24 云会话代码：第 3-4 批 F8 / F9 页面——客户存货详情「差异事项」块实跑
// 内部：三方数并排、待处置 / 待复核、处理人；库管点「处置 ›」半屏四选一 + 原因（退库 / 调整要写几件，没填齐点了不发）；
// 处置人自己看不到「复核 ›」；另一库管复核：退回重办要写一句、通过才关；客户只看岗位名和处理中 / 已处理，没有人名和三方数
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(res => setTimeout(res, 40));
const A = '山西测试甲钢铁有限公司', SP = 'Φ14×9000';
async function open(who, role) {
  as(who); const me = (await api.main({ action: 'me' })).data.user;
  global.wx.setStorageSync('user_role', role);
  const calls = [];
  const pg = mkPage('pages/detail/index.js', { me: me, modal: o => { if (pg._ans !== undefined) o.success && o.success({ confirm: true, content: pg._ans }); }, alert() {},
    call: async (a, d) => { calls.push(a); as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg._calls = calls;
  global.wx.showActionSheet = o => { if (pg._sheet !== undefined) o.success && o.success({ tapIndex: pg._sheet }); };
  pg.onLoad({ cs: 'cs1' }); pg.onShow(); await flush(); await flush();
  return pg;
}
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '人甲', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-k', _openid: 'o-k', name: '人乙', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '仓储部' },
    { _id: 'u-k2', _openid: 'o-k2', name: '人丙', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '仓储部' },
    { _id: 'u-g', _openid: 'o-g', name: '客户丁', role: 'guest', status: 'active', phoneVerified: true, company: A, companyKey: A, companyRole: 'owner' }];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-RK-T', customerOpenid: 'o-g', _openid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: true, exported: true, truck: '晋测·A0001',
    rows: [{ spec: SP, pieces: 9, weight: 23.4 }], actualRows: [{ spec: SP, pieces: 9, weight: 23.4 }],
    wenxiBills: [{ ver: 1, current: true, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], rows: [{ spec: SP, pieces: 9 }], by: '闻喜库', at: new Date() }], logs: [], rev: 2 }];
  S.customer_stock_ledger = [{ customerOpenid: 'o-g', companyKey: A, direction: 'in', spec: SP, pieces: 9, weight: 23.4, jobId: 'cs1' }];
  S.counters = []; S.oplogs = []; S.orders = []; S.plans = []; S.diff_cases = []; S.reqResults = [];
}
const D = () => S.diff_cases[0] || {};

(async () => {
  console.log('\n【d286】客户存货详情 · 差异事项块');
  seed();
  as('o-g'); const r0 = await api.main({ action: 'reportDiff', id: 'cs1', spec: SP, kind: '少', pieces: 2, note: '卸车少两件' });
  ok(r0.ok && S.diff_cases.length === 1 && D().status === 'open', '客户报差异：开一件（' + (r0.msg || 'ok') + '）');

  console.log('\n一 · 库管处置');
  let pg = await open('o-k', 'keeper');
  let d0 = (pg.data.cs.diffs || [])[0] || {};
  ok(d0.canResolve && d0.st === '待处置' && /闻喜库 9 · 库管 9 · 客户 7/.test(d0.src) && /少/.test(d0.t), '差异事项一行：规格 + 类型、三方数并排（客户点到 7）、待处置、可处置（' + JSON.stringify(d0) + '）');
  pg.dfAct({ currentTarget: { dataset: { i: 0 } } });
  ok(pg.data.dfOpen && pg.data.dfId === D()._id && !pg.data.dfRes, '点「处置 ›」：半屏展开，四选一未选');
  pg.dfSubmit(); await flush();
  ok(pg._calls.indexOf('resolveDiff') < 0, '没选处置、没写原因：点了不发');
  pg.dfPick({ currentTarget: { dataset: { t: '退库' } } }); pg.onDfWhy({ detail: { value: '复点确实少两件' } });
  pg.dfSubmit(); await flush();
  ok(pg._calls.indexOf('resolveDiff') < 0, '选了退库没写件数：点了不发');
  pg.onDfN({ detail: { value: '2' } }); pg.dfSubmit(); await flush(); await flush(); await flush();
  ok(D().status === 'review' && D().result === '退库' && D().resultPieces === 2 && !pg.data.dfOpen, '写齐了：处置成「退库 2 件」，进待复核，半屏收起');
  ok(S.customer_stock_ledger.some(x => x.kind === 'diffCase' && x.direction === 'in' && x.pieces === 2), '台账追加一条差异流水（入 2 件）');
  pg = await open('o-k', 'keeper');
  d0 = pg.data.cs.diffs[0];
  ok(d0.st === '待复核' && !d0.canResolve && !d0.canReview && /人乙/.test(d0.who) && /退库：复点确实少两件/.test(d0.res), '处置人自己再看：待复核、没有「复核 ›」（' + JSON.stringify(d0) + '）');
  pg.dfAct({ currentTarget: { dataset: { i: 0 } } }); await flush();
  ok(!pg.data.dfOpen && pg._calls.indexOf('reviewDiff') < 0, '处置人点那一行：什么都不发');

  console.log('\n二 · 另一库管复核');
  pg = await open('o-k2', 'keeper');
  d0 = pg.data.cs.diffs[0];
  ok(d0.canReview && !d0.canResolve, '另一库管：出「复核 ›」');
  pg._sheet = 1; pg._ans = '';
  pg.dfAct({ currentTarget: { dataset: { i: 0 } } }); await flush(); await flush();
  ok(D().status === 'review' && pg._calls.indexOf('reviewDiff') < 0, '退回重办不写原因：不发');
  pg._ans = '件数写错了'; pg.dfAct({ currentTarget: { dataset: { i: 0 } } }); await flush(); await flush(); await flush();
  ok(D().status === 'open' && D().reviewNote === '件数写错了', '退回重办写了一句：回待处置');
  pg = await open('o-k', 'keeper');
  pg.dfAct({ currentTarget: { dataset: { i: 0 } } });
  pg.dfPick({ currentTarget: { dataset: { t: '维持' } } }); pg.onDfWhy({ detail: { value: '复点 9 件没少' } });
  pg.dfSubmit(); await flush(); await flush(); await flush();
  ok(D().status === 'review' && D().result === '维持', '重办：改成维持');
  pg = await open('o-k2', 'keeper');
  pg._sheet = 0; pg.dfAct({ currentTarget: { dataset: { i: 0 } } }); await flush(); await flush(); await flush();
  ok(D().status === 'closed' && D().reviewer === '人丙' && S.customer_stock_jobs[0].diffOpen === undefined && S.customer_stock_jobs[0].rev === 2, '复核通过：关闭；原单一个字没改（不回写标记）');
  pg = await open('o-k2', 'keeper');
  d0 = pg.data.cs.diffs[0];
  ok(d0.st === '已关闭' && !d0.canResolve && !d0.canReview, '关闭后：已关闭，没有操作');

  console.log('\n三 · 客户看');
  pg = await open('o-g', 'guest');
  d0 = (pg.data.cs.diffs || [])[0] || {};
  const js = JSON.stringify(pg.data.cs.diffs || []);
  ok(d0.st && !d0.src && !d0.who && !d0.canResolve && !d0.canReview && !/人乙|人丙|人甲/.test(js), '客户：只有状态，没有三方数、人名、操作（' + js + '）');

  console.log(bad ? '\n❌ d286 有 ' + bad + ' 处不对' : '\n✅ d286 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
