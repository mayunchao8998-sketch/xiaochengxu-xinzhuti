// d415 · 2026-09-27 代码：T6（Codex 第十轮 §二.4，71 两处尾项）
// binderStatus：binder_marks 读失败回「暂查不到」，不说「还没标装订 / 已装订：否」；集合没建（-502005）才按没标。
// planDraft 司机电话：历史读失败提示「司机电话暂未取到，请重试或补齐」、电话空着、其余照留；车号或司机名缺、同打码多个全号都不猜
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const asst = require(path.join(AI, 'assistant.js'));
const data = require(path.join(AI, 'data.js'));
const PII = require(path.join(AI, 'pii.js'));
const env = { orders: data.orders, prices: data.prices, plans: data.plans, priceDocs: () => data.all('prices', {}) };
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const YM = today().slice(0, 7), SP = 'Φ12×9000';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const meOf = o => S.users.find(u => u._openid === o);
const ans = (o, intent, args) => asst.answer(meOf(o), intent, args || {}, today(), env);
const PH = '13812345678', PH2 = '13899995678', MK = PII.maskPhone(PH);
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__missing = []; S.__throwNth = null;
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('s', 'sales'), U('g', 'guest', { company: '甲', companyKey: '甲', companyRole: 'owner' })];
  S.orders = [{ _id: 'O1', mode: 'out', date: YM + '-05', voided: false, items: [] }];
  S.plans = []; S.binder_marks = []; S.prices = [];
}
const plan = (id, truckNo, driver, ph, who) => ({ _id: id, salesOpenid: who || 'o-s', status: 'approved', createTime: new Date(), trucks: [{ truckNo, driver, driverPhone: ph, rows: [] }], rows: [] });
const draftArgs = x => Object.assign({ rows: [{ spec: SP, pieces: 2, weight: 5 }], truckNo: '晋A12345', driver: '老王', driverPhone: MK, projectName: '项目' }, x || {});
(async () => {
  console.log('\n【d415】T6 · AI 两处尾项');
  ok(MK === '138****5678' && PII.maskPhone(PH2) === MK, '前提：两个号打码一样（' + MK + '）');

  console.log('\n装订状态');
  base(); S.__throwOn = { binder_marks: 'database request timeout' };
  let r = await ans('o-k', 'binderStatus', { ym: YM });
  ok(/暂查不到/.test(r.text) && !/还没标|已装订/.test(r.text) && !r.table, '★ 415-1 binder_marks 读失败：回「暂查不到」，不说还没标、不出「已装订：否」表（' + r.text + '）');
  base(); S.__missing = ['binder_marks'];
  r = await ans('o-k', 'binderStatus', { ym: YM });
  ok(/还没标装订/.test(r.text) && r.table && r.table[0].已装订 === '否', '415-2 集合还没建（-502005）：按没标（' + r.text + '）');
  base(); S.binder_marks = [{ _id: 'm1', ym: YM, type: 'out', marked: true, count: 1 }];
  r = await ans('o-k', 'binderStatus', { ym: YM });
  ok(/出库单已装订/.test(r.text) && r.table[0].已装订 === '是', '415-3 对照：读得到照常报已装订（' + r.text + '）');

  console.log('\n草稿司机电话');
  base(); S.plans = [plan('P1', '晋A12345', '老王', PH)];
  r = await ans('o-s', 'planDraft', draftArgs());
  ok(r.draft.driverPhone === PH && !/暂未取到/.test(r.text), '415-4 对照：车号 + 司机名都对上、只一个全号 → 代填（' + r.text + '）');
  base(); S.plans = [plan('P1', '晋A12345', '老王', PH)]; S.__throwOn = { plans: 'database request timeout' };
  r = await ans('o-s', 'planDraft', draftArgs());
  ok(r.draft.driverPhone === '' && /司机电话暂未取到，请重试或补齐/.test(r.text), '★ 415-5 历史电话读失败：电话空着、明说没取到（' + r.text + '）');
  ok(r.draft.truckNo === '晋A12345' && r.draft.driver === '老王' && r.draft.rows.length === 1 && r.draft.rows[0].spec === SP && r.draft.projectName === '项目', '★ 415-6 读失败时车号、司机、规格、项目照留');
  base(); S.plans = [plan('P1', '晋A12345', '老王', PH)]; S.__throwOn = { plans: 'database request timeout' };
  r = await ans('o-a', 'planDraft', draftArgs());
  ok(r.draft.driverPhone === '' && /暂未取到/.test(r.text), '415-7 运维同样：读失败明说没取到（' + r.text + '）');
  base(); S.plans = [plan('P1', '晋A12345', '老王', PH), plan('P2', '晋A12345', '老王', PH2)];
  r = await ans('o-s', 'planDraft', draftArgs());
  ok(r.draft.driverPhone === '' && !/暂未取到/.test(r.text), '★ 415-8 同打码对上两个不同全号：不猜，空着（' + (r.draft.driverPhone || '空') + '）');
  base(); S.plans = [plan('P1', '晋A12345', '老王', PH), plan('P2', '晋A12345', '老王', PH)];
  r = await ans('o-s', 'planDraft', draftArgs());
  ok(r.draft.driverPhone === PH, '415-9 对照：多条记录但是同一个全号 → 照填');
  base(); S.plans = [plan('P1', '晋A12345', '老王', PH)];
  r = await ans('o-s', 'planDraft', draftArgs({ driver: '' }));
  ok(r.draft.driverPhone === '', '★ 415-10 没给司机名：不按车号猜历史电话');
  base(); S.plans = [plan('P1', '晋A12345', '老王', PH)];
  r = await ans('o-s', 'planDraft', draftArgs({ truckNo: '' }));
  ok(r.draft.driverPhone === '', '★ 415-11 没给车号：不按司机名猜历史电话');
  base(); S.plans = [plan('P1', '晋A12345', '', PH)];
  r = await ans('o-s', 'planDraft', draftArgs());
  ok(r.draft.driverPhone === '', '★ 415-12 历史那车没记司机名：对不上名，不填（原来空名当对上）');
  base(); S.plans = [plan('P1', '晋A12345', '老王', PH, 'o-x')];
  r = await ans('o-s', 'planDraft', draftArgs());
  ok(r.draft.driverPhone === '', '415-13 别人名下的计划：业务经理拿不到（隔离照旧）');
  base(); S.plans = [plan('P1', '晋A12345', '老王', PH)]; S.__throwOn = { plans: 'database request timeout' };
  r = await ans('o-g', 'planDraft', draftArgs());
  ok(r.draft.driverPhone === MK && !/暂未取到/.test(r.text), '415-14 客户照旧留打码号（提交时服务端代填），不查历史');

  console.log('\n' + (bad ? '❌ d415 有 ' + bad + ' 处不对' : '✅ d415 全部通过') + '（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
