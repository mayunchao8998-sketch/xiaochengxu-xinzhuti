// d1831 · 2026-10-15 G00 计划详情 review.pl4（四字段）端到端：qPlanDoc → planDocExtras → 影子队列 → calcPL4
// 样本同 d1830（今天按真实日期推算库龄：入库日取「今天往前 30／20／10 天」，所以手算数与 d1830 同）：
//   A 40 吨@1000（30 天）、B 25 吨@900（20 天）、C 60 吨@1010（10 天）；另有一条同单号 A 的 1 吨 Φ16 入库，让引擎走逐单口径（预订口径影子不支持，见 11）。
//   队列顺序：已锁定 L（10 吨@950）→ 待审 P1（50 吨@910，先提交）→ 待审 P2（50 吨@920，后提交）。
//   L 取 A10；P1 取 A30＋B20：采购 30000+18000＝48000，销售 45500，毛利 −2500，资金 0.45×(30×30+20×20)＝585，扣后 −3085；
//   P2 取 B5＋C45：采购 4500+45450＝49950，销售 46000，毛利 −3950，资金 0.45×(5×20+45×10)＝247.5，扣后 −4197.5；
//   整规格保本价 993.08（同 d1830）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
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
const doc = async (who, id, book) => { as(who); const r = await api.main(book ? { action: 'qPlanDoc', id, book } : { action: 'qPlanDoc', id }); return r.ok ? r.data.plan : { err: r.msg }; };
const pl4 = d => (d.review || {}).pl4 || null;
const fen = x => x && [x.fifoGrossFen, x.fundingFen, x.afterFundFen].join();
const mkPlans = () => [plan('L', 'locked', 10, 950, T(5)), plan('P1', 'pending', 50, 910, T(10)), plan('P2', 'pending', 50, 920, T(20))];

(async () => {
  console.log('\n【d1831】G00 qPlanDoc review.pl4（手算）');
  // 1 正例：公司领导看 P1、P2
  seed(BASE().concat([DUP()]), mkPlans());
  const d1 = await doc('o-b', 'P1'), d2 = await doc('o-b', 'P2');
  const a = pl4(d1), b = pl4(d2);
  ok(a && a.status === 'ok' && fen(a) === '-250000,58500,-308500', '1 正例 P1（排在已锁定 L 之后）：毛利 −2500、资金 585、扣后 −3085（分：' + (a && [a.status, a.reasons, fen(a)]) + '）');
  ok(b && b.status === 'ok' && fen(b) === '-395000,24750,-419750', '2 正例 P2（排在 L、P1 之后，不重复用层）：毛利 −3950、资金 247.5、扣后 −4197.5（分：' + (b && [b.status, b.reasons, fen(b)]) + '）');
  ok(a && near(a.breakeven, 993.08) && a.breakevenIncomplete === false, '3 整规格保本价 993.08（含 Φ16 那 1 吨不影响 Φ20）（' + (a && a.breakeven) + '）');
  ok(d1.review.pl && d1.review.pl.has !== undefined && d1.review.amt, '3b 旧 review.pl 原样还在（兼容）');
  // 4 先提交的先拿：P1 的 createTime 晚于 P2 → 顺序对调
  const ps = mkPlans(); ps[1].createTime = T(30);
  seed(BASE().concat([DUP()]), ps);
  const r1 = pl4(await doc('o-b', 'P1')), r2 = pl4(await doc('o-b', 'P2'));
  ok(r2 && r2.status === 'ok' && r2.fifoGrossFen === -200000 && r1 && r1.cogsFen === 4995000, '4 服务端提交序：P2 先提交则 P2 拿老层（A40 吨里 L 先拿 10，P2 取 A30＋B20：采购 48000、销售 46000、毛利 −2000），P1 取 B5＋C45 采购 49950（' + (r1 && r1.cogsFen) + '）');
  // 5 超卖 / 待审超过库存
  seed(BASE().concat([DUP()]), [plan('X', 'pending', 130, 910, T(1))]);
  const x = pl4(await doc('o-b', 'X'));
  ok(x && x.status === 'unavailable' && x.fifoGrossFen === null && x.afterFundFen === null && x.reasons.indexOf('UNMATCHED') >= 0, '5 超卖：要 130 吨库存只有 125，整块暂不可算（' + (x && x.reasons) + '）');
  // 6 缺数：无价层
  seed([IN('U', 'U', ago(40), 10, 0)].concat(BASE(), [DUP()]), [plan('U1', 'pending', 20, 910, T(1))]);
  const u = pl4(await doc('o-b', 'U1'));
  ok(u && u.status === 'unavailable' && u.reasons.indexOf('UNPRICED') >= 0 && u.fifoGrossFen === null, '6 缺数：先拿到无价层，整块暂不可算，毛利不虚高（' + (u && u.reasons) + '）');
  ok(u && u.breakevenIncomplete === true, '6b 保本价：无价层不混入，标不完整（' + (u && [u.breakeven, u.breakevenIncomplete]) + '）');
  // 7 缺数：同级计划缺创建时间 → 排不出服务端提交序
  const pn = mkPlans(); delete pn[2].createTime;
  seed(BASE().concat([DUP()]), pn);
  const nq = pl4(await doc('o-b', 'P1'));
  ok(nq && nq.status === 'unavailable' && nq.reasons.indexOf('NO_ORDER') >= 0, '7 缺数：有待审计划没有创建时间，排不出提交顺序，暂不可算（' + (nq && nq.reasons) + '）');
  // 8 预订口径（上线默认，没有同单号）：2026-10-15 审核裁定后出数。没有已出库时起点＝全部剩余层，与逐单口径同数
  seed(BASE(), mkPlans());
  const bk = pl4(await doc('o-b', 'P1'));
  ok(bk && bk.status === 'ok' && fen(bk) === '-250000,58500,-308500', '8 预订口径（无已出库，排在已锁定 L 之后）：毛利 −2500、资金 585、扣后 −3085（' + (bk && [bk.status, bk.reasons, fen(bk)]) + '）');
  ok(bk && near(bk.breakeven, 993.08), '8b 预订口径下保本价 993.08');
  // 8c～8h 预订口径＋已出库 15 吨（手算，见文件头）：剩余 A25 B25 C60；P1 50@910 取 A25＋B25，P2 50@920 取 C50
  //   P1：采购 47500，销售 45500，毛利 −2000，资金 0.45×(25×30+25×20)＝562.5，扣后 −2562.5；P2：采购 50500，销售 46000，毛利 −4500，资金 225，扣后 −4725
  const OUT15 = () => ({ _id: 'O1', code: 'O1', mode: 'out', wbConfirmed: true, date: ago(5), voided: false, totalWeight: 15, orgUnit: '公司领导', items: [{ spec: SPEC, weight: 15, saleAmount: 15000 }] });
  const twoP = () => [plan('P1', 'pending', 50, 910, T(10)), plan('P2', 'pending', 50, 920, T(20))];
  seed(BASE().concat([OUT15()]), twoP());
  const k1 = pl4(await doc('o-b', 'P1')), k2 = pl4(await doc('o-b', 'P2'));
  ok(k1 && k1.status === 'ok' && fen(k1) === '-200000,56250,-256250', '8c 预订口径正例 P1（已出 15 吨后）：毛利 −2000、资金 562.5、扣后 −2562.5（分：' + (k1 && [k1.status, k1.reasons, fen(k1)]) + '）');
  ok(k2 && k2.status === 'ok' && fen(k2) === '-450000,22500,-472500', '8d 预订口径正例 P2（P1 之后，不重复用层）：毛利 −4500、资金 225、扣后 −4725（分：' + (k2 && [k2.status, k2.reasons, fen(k2)]) + '）');
  ok(k1 && near(k1.breakeven, 993.08) === false, '8e 已出 15 吨后保本价按剩余层变化（不再是 993.08）：' + (k1 && k1.breakeven));
  // 8f 反例：要 130 吨只剩 110
  seed(BASE().concat([OUT15()]), [plan('X', 'pending', 130, 910, T(1))]);
  const kx = pl4(await doc('o-b', 'X'));
  ok(kx && kx.status === 'unavailable' && kx.reasons.indexOf('UNMATCHED') >= 0 && kx.fifoGrossFen === null && kx.afterFundFen === null, '8f 预订口径反例：要 130 吨只剩 110，不可算不给半截数（' + (kx && kx.reasons) + '）');
  // 8g 越权：分公司领导只给档；业务经理没有 review
  seed(BASE().concat([OUT15()]), [plan('P1', 'pending', 50, 910, T(10), { orgUnit: E, salesOpenid: 'o-se', salesManager: '电商业务' })]);
  const ku = pl4(await doc('o-be', 'P1'));
  ok(ku && ku.status === 'ok' && ku.fifoGrossFen === -200000 && ku.fundingFen === 42750 && ku.afterFundFen === -242750 && ku.specs.every(x => x.ageDays === undefined), '8g 预订口径越权：分公司领导毛利 −2000、资金按档中点 427.5、扣后 −2427.5，无精确库龄（' + (ku && fen(ku)) + '）');
  seed(BASE().concat([OUT15()]), twoP());
  const ks = await doc('o-s', 'P1');
  ok(ks.err || !ks.review, '8g2 预订口径越权：业务经理详情里没有 review/pl4');
  // 8h 缺数：缺创建时间、无价层
  const pn2 = twoP(); delete pn2[1].createTime;
  seed(BASE().concat([OUT15()]), pn2);
  const kn = pl4(await doc('o-b', 'P1'));
  ok(kn && kn.status === 'unavailable' && kn.reasons.indexOf('NO_ORDER') >= 0, '8h 预订口径缺数：有计划没创建时间 → 不可算（' + (kn && kn.reasons) + '）');
  seed([IN('U', 'U', ago(40), 10, 0)].concat(BASE()), [plan('U1', 'pending', 20, 910, T(1))]);
  const ku2 = pl4(await doc('o-b', 'U1'));
  ok(ku2 && ku2.status === 'unavailable' && ku2.reasons.indexOf('UNPRICED') >= 0 && ku2.fifoGrossFen === null, '8h2 预订口径缺数：先拿到无价层 → 不可算（' + (ku2 && ku2.reasons) + '）');
  // 9 寄存货不进层、寄存计划不算
  seed(BASE().concat([DUP(), IN('K', 'K', ago(35), 500, 800, { stockOwner: '华东分公司' })]), mkPlans().concat([plan('C1', 'pending', 80, 900, T(1), { stockOwner: '华东分公司' })]));
  const ca = pl4(await doc('o-b', 'P1'));
  ok(ca && fen(ca) === '-250000,58500,-308500' && near(ca.breakeven, 993.08), '9 加 500 吨寄存入库＋一张更早的寄存计划：P1 的数逐字不变（寄存货不进层、寄存计划不占队）');
  // 问1309 审核令：只读查线上 plans（11-23）：stockOwner 非空且不在 集采分公司／物资贸易总部 的记录 0 条（total=0），外部货主流程已由内部单位寄存取代，故维持改钉、不另改读路径；探针 30 照留。
  // 问1305-152：问1299-04 起只有集采、本部是自家账，外部货主（华东分公司）既不进自营账也读不到它的账 → 详情直接拒，更严；CONSIGN 暂不可算只剩程序侧兜底
  const c0 = await doc('o-b', 'C1'), c1 = await doc('o-b', 'C1', '华东分公司');
  ok(c0.err && c1.err && !pl4(c0) && !pl4(c1), '9b 寄存计划自己：不带账、点外部货主账都拿不到详情和盈亏（问1299-04／1300-02，寄存货没有公司采购成本）');
  // 10 越权：分公司领导只给档
  const pe = ['P1'].map(id => plan(id, 'pending', 50, 910, T(10), { orgUnit: E, salesOpenid: 'o-se', salesManager: '电商业务' }));
  seed(BASE().concat([DUP()]), [plan('L', 'locked', 10, 950, T(5))].concat(pe));
  const be = await doc('o-be', 'P1'), pb = pl4(be);
    ok(pb && pb.status === 'ok' && pb.fifoGrossFen === -250000 && pb.fundingFen === 42750 && pb.afterFundFen === -292750, '10 分公司领导：毛利同公司领导（−2500），库龄在「8～30」档、中点 19，资金成本 0.45×50×19＝427.5、扣后 −2927.5（' + (pb && pb.fundingFen) + ' 分）');
  const js = JSON.stringify(be.review);
  ok(!/"ageDays"/.test(JSON.stringify(pb)) && pb.specs.every(s => s.ageBand), '10b 分公司领导的 pl4 里没有精确库龄，只有档');
  // 11 越权：业务经理、库管、客户没有 review
  seed(BASE().concat([DUP()]), mkPlans());
  for (const [w, nm] of [['o-s', '业务经理'], ['o-k', '库管'], ['o-g', '客户']]) {
    const d = await doc(w, 'P1');
    ok(!d.err ? (d.review === undefined || d.review === null) : true, '11 越权：' + nm + ' 的详情里没有 review（也就没有 pl4/保本价）' + (d.err ? '（' + d.err + '）' : ''));
  }
  // 12 未来日期的自营出库先占层
  seed(BASE().concat([DUP(), { _id: 'FO', code: 'FO', mode: 'out', date: bj(Date.now() + 5 * 86400e3), voided: false, totalWeight: 10, orgUnit: '公司领导', items: [{ spec: SPEC, weight: 10, saleAmount: 9500 }] }]), mkPlans().slice(1, 2));
  const fo = pl4(await doc('o-b', 'P1'));
  ok(fo && fo.status === 'ok' && fo.fifoGrossFen === -250000, '12 未来日自营出库单 10 吨（不在当前库里）先占 A 的 10 吨，与已锁定 L 同效：P1 毛利 −2500（' + (fo && [fo.status, fo.reasons, fo.fifoGrossFen]) + '）');
  console.log(bad ? '\n❌ d1831 有 ' + bad + ' 处不对' : '\n✅ d1831 全部 ' + n + ' 条通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
