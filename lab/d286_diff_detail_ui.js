// d286 · 2026-09-24 云会话代码：第 3-4 批 F8 / F9 页面——客户存货详情「差异事项」块实跑
// 内部：三方数并排、待处置 / 已关闭、处理人；库管点「处置 ›」半屏四选一 + 原因（退库 / 调整要写几件，没填齐点了不发）；
// 2026-10-04 C21 删差异复核：处置即结案，谁都没有「复核 ›」、页面不再发 reviewDiff（原复核那几条改口径保留）；客户只看岗位名和处理中 / 已处理，没有人名和三方数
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
  console.log('\n【d286】客户存货详情　差异事项块');
  seed();
  as('o-g'); const r0 = await api.main({ action: 'reportDiff', id: 'cs1', spec: SP, kind: '少', pieces: 2, note: '卸车少两件' });
  ok(r0.ok && S.diff_cases.length === 1 && D().status === 'open', '客户报差异：开一件（' + (r0.msg || 'ok') + '）');

  console.log('\n一　库管处置');
  let pg = await open('o-k', 'keeper');
  let d0 = (pg.data.cs.diffs || [])[0] || {};
  ok(d0.canResolve && d0.st === '待处置' && /闻喜库 9　库管 9　客户 7/.test(d0.src) && /少/.test(d0.t), '差异事项一行：规格 + 类型、三方数并排（客户点到 7）、待处置、可处置（' + JSON.stringify(d0) + '）');
  pg.dfAct({ currentTarget: { dataset: { i: 0 } } });
  ok(pg.data.dfOpen && pg.data.dfId === D()._id && !pg.data.dfRes, '点「处置 ›」：半屏展开，四选一未选');
  pg.dfSubmit(); await flush();
  ok(pg._calls.indexOf('resolveDiff') < 0, '没选处置、没写原因：点了不发');
  pg.dfPick({ currentTarget: { dataset: { t: '退库' } } }); pg.onDfWhy({ detail: { value: '复点确实少两件' } });
  pg.dfSubmit(); await flush();
  ok(pg._calls.indexOf('resolveDiff') < 0, '选了退库没写件数：点了不发');
  pg.onDfN({ detail: { value: '2' } }); pg.dfSubmit(); await flush(); await flush(); await flush();
  // 2026-10-04 C21：处置即结案（原「进待复核」）
  ok(D().status === 'closed' && !!D().closedAt && D().closedByOpenid === 'o-k' && D().result === '退库' && D().resultPieces === 2 && !pg.data.dfOpen, '写齐了：处置成「退库 2 件」，即结案（closed），半屏收起');
  ok(S.customer_stock_ledger.some(x => x.kind === 'diffCase' && x.direction === 'in' && x.pieces === 2), '台账追加一条差异流水（入 2 件）');
  pg = await open('o-k', 'keeper');
  d0 = pg.data.cs.diffs[0];
  // 2026-10-04 C21：处置人再看是「已关闭」，没有处置 / 复核（原「待复核、没有复核 ›」）
  ok(d0.st === '已关闭' && !d0.canResolve && !d0.canReview && !/复核|处置 ›/.test(d0.tail || '') && /人乙/.test(d0.who) && /退库：复点确实少两件/.test(d0.res), '处置人自己再看：已关闭、没有「处置 ›」「复核 ›」（' + JSON.stringify(d0) + '）');
  pg.dfAct({ currentTarget: { dataset: { i: 0 } } }); await flush();
  ok(!pg.data.dfOpen && pg._calls.indexOf('reviewDiff') < 0, '处置人点那一行：什么都不发');

  console.log('\n二　另一库管（2026-10-04 C21 删复核：没有复核这一步）');
  pg = await open('o-k2', 'keeper');
  d0 = pg.data.cs.diffs[0];
  // 2026-10-04 C21：另一库管看到的也是已关闭，不出「复核 ›」（原「另一库管：出复核 ›」）
  ok(!d0.canReview && !d0.canResolve && d0.st === '已关闭' && !/复核/.test(d0.tail || ''), '另一库管：已关闭，不出「复核 ›」也不出「处置 ›」');
  pg._sheet = 1; pg._ans = '';
  pg.dfAct({ currentTarget: { dataset: { i: 0 } } }); await flush(); await flush();
  // 2026-10-04 C21：点那一行不弹复核、不发 reviewDiff（原「退回重办不写原因：不发」）
  ok(D().status === 'closed' && pg._calls.indexOf('reviewDiff') < 0 && pg._calls.indexOf('resolveDiff') < 0, '点那一行（选退回、不写原因）：什么都不发，仍 closed');
  pg._ans = '件数写错了'; pg.dfAct({ currentTarget: { dataset: { i: 0 } } }); await flush(); await flush(); await flush();
  // 2026-10-04 C21：写了一句也退不回去（原「退回重办写了一句：回待处置」）
  ok(D().status === 'closed' && pg._calls.indexOf('reviewDiff') < 0 && !D().reviewNote, '选退回、写了一句：也不发，仍 closed、没有退回原因');
  pg = await open('o-k', 'keeper');
  pg.dfAct({ currentTarget: { dataset: { i: 0 } } });
  pg.dfPick({ currentTarget: { dataset: { t: '维持' } } }); pg.onDfWhy({ detail: { value: '复点 9 件没少' } });
  pg.dfSubmit(); await flush(); await flush(); await flush();
  // 2026-10-04 C21：没有退回重办，结案后处置人不能改处置（原「重办：改成维持」）
  ok(D().status === 'closed' && D().result === '退库' && !pg.data.dfOpen && pg._calls.indexOf('resolveDiff') < 0, '结案后处置人再点：不出处置框、不发，结果仍「退库」');
  pg = await open('o-k2', 'keeper');
  pg._sheet = 0; pg.dfAct({ currentTarget: { dataset: { i: 0 } } }); await flush(); await flush(); await flush();
  // 2026-10-04 C21：没有复核通过，结案在处置那一步；原单一个字没改、台账只一条差异流水（原「复核通过：关闭；原单一个字没改」）
  ok(D().status === 'closed' && !D().reviewer && pg._calls.indexOf('reviewDiff') < 0 && S.customer_stock_ledger.filter(x => x.kind === 'diffCase').length === 1 && S.customer_stock_jobs[0].diffOpen === undefined && S.customer_stock_jobs[0].rev === 2, '选通过：不发复核；处置时已关闭、台账只一条差异流水；原单一个字没改（不回写标记）');
  pg = await open('o-k2', 'keeper');
  d0 = pg.data.cs.diffs[0];
  ok(d0.st === '已关闭' && !d0.canResolve && !d0.canReview, '关闭后：已关闭，没有操作');
  // 2026-10-04 C21：库里旧的 review 记录按已结案——详情显示已关闭，不出处置 / 复核
  D().status = 'review';
  pg = await open('o-k2', 'keeper');
  d0 = pg.data.cs.diffs[0];
  ok(d0.st === '已关闭' && !d0.canResolve && !d0.canReview && !/处置|复核/.test(d0.tail || ''), '库里旧的 review：按已结案，已关闭、没有处置 / 复核按钮（' + JSON.stringify(d0) + '）');
  D().status = 'closed';   // 2026-10-04 C21：还原，下面客户看那段照原来的已结案数据跑

  console.log('\n三　客户看');
  pg = await open('o-g', 'guest');
  d0 = (pg.data.cs.diffs || [])[0] || {};
  const js = JSON.stringify(pg.data.cs.diffs || []);
  ok(d0.st && !d0.src && !d0.who && !d0.canResolve && !d0.canReview && !/人乙|人丙|人甲/.test(js), '客户：只有状态，没有三方数、人名、操作（' + js + '）');

  console.log(bad ? '\n❌ d286 有 ' + bad + ' 处不对' : '\n✅ d286 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
