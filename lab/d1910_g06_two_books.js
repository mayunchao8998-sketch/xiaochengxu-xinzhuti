// d1910 · 2026-10-16 G06 两账打架：同一单账面（先进先出）与整规格（加权平均进价）毛利严格反向才提示；只提示不拦批准。
//   手算样本同 d1860：A 40@1000、B 25@900、C 60@1010（加权成本 984.8）；另 25@900＋60@1010（977.65）与 12/70/5 余量悬殊三层。
const { load, S, as } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', E = '电商分公司';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now());
const ago = d => bj(Date.now() - d * 86400e3);
const IN = (id, code, date, w, pr, x, spec) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [Object.assign({ spec: spec || SPEC, weight: w, settled: true }, pr ? { costPrice: pr } : {})] }, x || {});
const BASE = () => [IN('A', 'A', ago(30), 40, 1000), IN('B', 'B', ago(20), 25, 900), IN('C', 'C', ago(10), 60, 1010)];
const DUP = () => IN('D', 'A', ago(9), 1, 500, null, 'Φ16×9000');   // 同单号 → 逐单口径
const near = (a, b) => Math.abs(a - b) < 1e-6;
const seedUsers = () => [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'se', _openid: 'o-se', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const plan = (id, status, w, pr, t, x) => {
  const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
  return Object.assign({ _id: id, schemeCode: 'FA-' + id, status, _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部',
    customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'credit',
    rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }], totalWeight: w, logs: [],
    createTime: t === undefined ? new Date(Date.parse('2026-10-15T01:00:00Z') + 0) : t }, x || {});
};
const T = m => new Date(Date.parse('2026-10-15T01:00:00Z') + m * 60000);
const seed = (orders, plans, prices) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = seedUsers(); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans; S.prices = prices || []; S.requests = []; S.counters = []; S.oplogs = [];
};
const doc = async (who, id) => { as(who); const r = await api.main({ action: 'qPlanDoc', id }); return r.ok ? r.data.plan : { err: r.msg }; };
const pl4 = d => (d.review || {}).pl4 || null;
const fen = x => x && [x.fifoGrossFen, x.fundingFen, x.afterFundFen].join();
const mkPlans = () => [plan('L', 'locked', 10, 950, T(5)), plan('P1', 'pending', 50, 910, T(10)), plan('P2', 'pending', 50, 920, T(20))];


const P1 = (pr, x) => plan('P1', 'pending', 50, pr, T(10), Object.assign({ delivery: 'ship', freight: 12 }, x || {}));

const g6 = d => (d.review || {}).g06 || null;
const PL = (w, pr, x) => plan('P1', 'pending', w, pr, T(10), x || {});
const BASE2 = () => [IN('B', 'B', ago(20), 25, 900), IN('C', 'C', ago(10), 60, 1010)];
const BASE3 = () => [IN('A', 'A', ago(30), 12, 1000), IN('B', 'B', ago(20), 70, 900), IN('C', 'C', ago(10), 5, 1010)];
(async () => {
  console.log('\n【d1910】G06 两账打架 review.g06（手算）');
  // 1 预览第 1 帧：三层 40/25/60，30 吨 @990：账面取 A 层 30×(990−1000)=−300；整规格加权成本 984.8 → 29700−29544=+156
  seed(BASE(), [PL(30, 990)]);
  let d = await doc('o-b', 'P1'), x = g6(d);
  ok(x && x.status === 'ok' && x.bookFen === -30000 && x.wholeFen === 15600 && x.conflict === true && x.direction === 'book_loss_whole_gain', '1 账面 −300、整规格 +156、方向「账面亏整体赚」：' + JSON.stringify(x));
  ok(x && x.bookText === '−300.00' && x.wholeText === '+156.00', '1b 文本带符号');
  // 2 预览第 2 帧：1000 层出完，剩 25@900、60@1010，25 吨 @950：账面 25×50=+1250；整规格成本按整数分一次取整（问894-12：总分 83100×25÷85＝2444117.6→2444118 分）→ 23750−24441.18=−691.18
  seed(BASE2(), [PL(25, 950)]);
  d = await doc('o-b', 'P1'); x = g6(d);
  ok(x && x.bookFen === 125000 && x.wholeFen === -69118 && x.conflict === true && x.direction === 'book_gain_whole_loss', '2 账面 +1250、整规格 −691.18、方向「账面赚整体亏」：' + JSON.stringify(x));
  // 3 三层余量悬殊 12/70/5：10 吨 @960：账面取 A 层 −400；整规格成本整数分取整（80050×10÷87＝920114.9→920115 分）→ 9600−9201.15=+398.85
  seed(BASE3(), [PL(10, 960)]);
  d = await doc('o-b', 'P1'); x = g6(d);
  ok(x && x.bookFen === -40000 && x.wholeFen === 39885 && x.conflict === true, '3 余量悬殊三层：账面 −400、整规格 +398.85 → 打架：' + JSON.stringify(x));
  // 4 卖价落在两条线之间（第 1 套样本，加权成本 984.8，A 层 1000）：992 → 账面 −240、整规格 +216 打架（29760−29544）
  seed(BASE(), [PL(30, 992)]);
  d = await doc('o-b', 'P1'); x = g6(d);
  ok(x && x.bookFen === -24000 && x.wholeFen === 21600 && x.conflict === true, '4 卖价在 984.8 与 1000 之间 → 打架：' + JSON.stringify(x));
  // 5 同向不打架：1010 两边都赚；980 两边都亏；1000 账面正好 0（不算相反）
  for (const [pr, b, w] of [[1010, 30000, 75600], [980, -60000, -14400], [1000, 0, 45600]]) {
    seed(BASE(), [PL(30, pr)]);
    d = await doc('o-b', 'P1'); x = g6(d);
    ok(x && x.status === 'ok' && x.bookFen === b && x.wholeFen === w && x.conflict === false && x.direction === '', '5 @' + pr + ' 账面 ' + b / 100 + '、整规格 ' + w / 100 + ' → 不打架');
  }
  // 6 分公司领导（按单位）不给：unit 看不到层级平均进价
  seed(BASE(), [PL(30, 990, { orgUnit: E })]);
  d = await doc('o-be', 'P1'); x = g6(d);
  ok(!x || (x.status === 'unavailable' && x.conflict === false && x.bookFen === null), '6 分公司领导 g06 不可用、不带数：' + JSON.stringify(x));
  // 7 客户（不能批的人）读不到 review
  seed(BASE(), [PL(30, 990)]);
  d = await doc('o-g', 'P1');
  ok(!d.review || !d.review.g06, '7 客户读不到 g06');
  // 8 打架只提示不拦批准
  seed(BASE(), [PL(30, 990)]);
  // G08 起：这张按账面是亏的，批准要带「知道亏，照出」；两账打架本身仍只提示，不另外拦
  as('o-b'); const ap0 = await api.main({ action: 'reviewPlan', id: 'P1', pass: true });
  const ap = await api.main({ action: 'reviewPlan', id: 'P1', pass: true, confirmLossFen: ap0.loss && ap0.loss.bookFen });
  ok(ap0.needLossConfirm === true && ap.ok === true && S.plans.find(p => p._id === 'P1').status === 'approved', '8 两账打架：只提示不另拦，账面亏按 G08 带确认后能批准');
  console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过') + '（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})();
