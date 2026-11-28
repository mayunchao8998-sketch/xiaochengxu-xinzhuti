// 2026-11-12 问999（审核裁定）：b6 基线 b8412abe3 → 497766751。b8412abe3 之后 pages/stock 合法落地了 23 个提交（问548～问879 看板库存页的预览定稿改动：0a989821d、adaeb4d29、56035a3ff、694f45689、0d738caae、ddd88acc7、637abb079、cf2257c4b、91e916b13、055d38d00、fa44e7938、8ac55a208、bcca786f3、36fde6053、357ff85f0、7e655b5b5、912127662、052658620、82c7f5bf4、9cff72d36、4b3a33def、d7fedcfaa、497766751），HEAD 与 497766751 在 pages/stock 零差异；只换基线，零改动判据不变。
// 问499 用户令改看板，审核 11-03 准重钉：b6 `git diff 82fe878a -- pages/stock` → `git diff b8412abe3 -- pages/stock`（看板丙甲，只换基线，零改动判据不变）
// 2026-10-31 F6 反证锚点跟现行门原文走（问199 戊7 给该门加了 csNoMoney；原锚点已不在 api/index.js，反证没跑起来）。撤的仍是整道岗位门，要求仍是 u1 红，判据不变。
// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → a8e71caf（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 eec91ba4（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// d490 · 2026-10-02 代码：补丁乙第 1 条（审核：利润类数字不要改成暂估——服务端按真实成本算好，只给分公司领导汇总数，不下发单价、批次和明细；
//   看板和审批毛利也一样：前端拿成本自己算的，改成服务端算好给结果，或者对分公司领导不给）
//   驱动页面真本（mkPage），云调用接到 api 真本上，同一份数据公司领导、电商领导各跑一遍：
//   ① qUnitCost / qBoot.unitCost：只给分公司/科室领导，公司领导、业务、库管拒；回的只有汇总（按规格、按日），没有单号、供应商、车牌、逐行进价
//   ② 看板：额度已用、在库货值、直发与公司领导同数（公司一本账）；本月利润只算本单位、成本用真实进价（含一个从来没有指导价的规格）；缺价诊断不列
//   ③ 库存页：货值、额度已用与公司领导同数；批次弹层逐批进价、在库成本全空，不出荐价
//   ④ 经营报告：采购金额、在库货值、额度已用与公司领导同数；本单位毛利按真实进价
//   ⑤ 预付额度页：已用、分批余额与公司领导同数；逐笔流水不给
//   ⑥ 当日进货、出库定价两页：分公司领导进不去（冷启动 peekMe 为空时靠拿到的 _trim 兜底）；准备价页不拿裁过的入库单报缺价
// 反证（子进程里给要读的源文件现场改一刀）：F1 看板不用 unitCost → b1、b2 红；F2 库存页不用 → i1、i2 红；F3 报告不用 → r1、r2 红；
//   F4 额度页不分 → c1、c2 红；F5 当日进货门不拦 → d1 红；F6 qUnitCost 不拦岗位 → u1 红；F7 服务端 rem 改用裁过的入库单 → i1 红（返修 A 后 b1 钱取快照）；F8 指导价页不剔裁过的单 → q1 红
// ⑧ 2026-10-02 隔离审查越1～越5、疑2、疑3（审核 10-02 派，同一提交）：
//   s1 服务端时点只回今天、本月 1 日、周日、月末（过去的），区间只回整自然周、整自然月——挨天要 41 天全核；s2 挨天走：P、X 两天（都不是合规时点，X 那天进了一批）均价一样，公司真均价不一样
//   q2 qOrders 按单日查 P、X 两天回的一样（日期筛选也吸附）；n1 已用只回当前值；b4 直发金额、直发未回款只算本单位；f1 分批不带经办人、备注、用完日、周转
//   t1 裁过的入库单没日期、_id 不透明、排在最后按规格吨排；h1 审批卡库龄服务端算、与公司领导同数；r3 报告页自定义关掉；k1 看板最近单据裁过的行不出日期
//   d2 当日进货冷启动（peekMe 空、那天只有本单位直发、拿不到 _trim）照样关门；a1 AI 毛利截止日挨天走，P→X 答一样
//   反证 M1 去掉服务端吸附 → s1、s2 红；M2 qOrders 不吸 → q2 红；M3 直发不分单位 → b4 红；M4 回按日已用 → n1 红；M5 分批全带 → f1 红；M6 裁过的单带回日期 → t1 红；
//   M7 报告页 setKind 不拦 → r3 红；M8 当日进货不等身份 → d2 红；M9 AI 毛利不吸 → a1 红
// ⑨ 2026-10-02 待办 1.7 清单 187（审核 10-02 退回 810e7d5，同一提交）：
//   s1 改判据：能取的时点只剩一族（今天、月末、离前后月末都满 7 天的周日），今天以外任两点≥7 天；单日区间只给整周，起日前一天、止日都得是能取的时点，不是就不给（越1）
//   a1 加 getMyProfit、getBizSummary 两组（越2）；l2 qLedger 挨天查单日，P、X 两天回的一样（越3）；h1 分档（越4）；f1 加 getConfig、qBoot.config 分批只带 id/date/amount（越5）
//   y1 采购合计只算本单位（疑1）；z1 裁过的单 _id 换一次请求就变、同次不重、dataVer 不变（疑2）；y3 qLastIn 只给本单位、吸到周日（疑3）
//   g1 审批卡库龄取不到写「库龄未取到」（A1）；g2 库存页批次入口不挂、点了不弹（A2）；g3 报告均价、区间没取到写「—」（A3）；g4 qPlanDoc 库龄只给分档
//   反证 M10～M19、F10～F13 见 CASES
//   改了口径的（审核令，不是为变绿）：187 起 s1 判据、q2 去掉裁过的单的 _id 再比、h1 改比分档、r1 改用月报（周报离月末不满 7 天的周不给，见 r4）；b1 去掉「直发金额与公司领导同数」、i1 去掉「直发占用与公司领导同数」（越4 改成只算本单位，见 b4）；i2 从「批次弹层进价空」改为「分公司领导批次弹层不列批次」（越5：入库日不下发，批次本身就是入库日＋规格＋吨）
// ⑩ 2026-10-03 待办 1.7 清单 187 补（审核 10-03 退回 bbfdfa3，同一提交）：
//   x1 越A qStock 走势只在能取的时点、不带 inW，入库并行；x2 越B 财务对账表分公司领导拒；x3 越C AI 库龄只给档、保本价按档中点取 10 元；x4 越D AI 结存吸时点
//   x5 违1 吸附后长短不一或重叠不比上期；x6 违2 起日被吸期初写「—」；x7 收紧 1 uc 回空也写「—」；x8 收紧 3 settleIn 不认入库；x9 收紧 4 getConfig 顶层不给谁改的
//   x10 收紧 5 AI 日期不合规不抛；x11 收紧 6 台账回实际起止、标题照写；x12 收紧 7 上期进货按哪段；x13 收紧 8 已撤（630 回 bbfdfa3，钉残余现状）；x14 收紧 9 写最老那档；x15 越E 取整；x16 不存在的日期（2-30）不顺延
//   反证 M20～M29、F14～F19 见 CASES；M2、M5、F13 三条锚点随源码改写（判据不变）
//   改了口径的（审核令 越E，不是为变绿）：b1、b2、i1、r1、r2、c1、l1 由「与公司领导同数」改为「公司领导数按千元取整」（按规格取整再加的差不过每规格 500 元），见 ② 前注释
// ⑪ 2026-10-03 待办 1.7 清单 187 补二（审核 10-03 隔离审 Y1～Y4 ＋ 190 核后意见）：
//   Y1 margin、Y2 bizSummary/myProfit/快捷不下发 data、Y3 credit 与日报资金环（删 perDay、daysLeft）、Y4 unitNote 过 unitSpan，金额全是千元整数倍或字段不存在；公司领导照旧
//   反证 M30～M33；k1 改为重新播种后轮询到有裁过的行或 10 秒超时再断言；l1 逐行比、r2 容差按 k1 误差界重写（审核 C5）
//   y1/y3/z1 号已被占，新条目用大写 Y1～Y4
// ⑫ 2026-10-03 V1-3 甲②（审核 10dc971 核后返修 A）：qBoot 给分公司领导的看板 / 库存页钱改由封存周快照下发——b1、b2、b5、i1、f1 期望值随口径改（各处注明，不是为变绿）
//   演练日期固定（审核 1600 六问答复第 5 条）：「今天」默认 2026-10-03（北京），可用 D490_TODAY=YYYY-MM-DD 注入；同一 realm 里整体平移 Date，子进程、bbfdfa3 快照照同一天跑
const TODAY_FIX = /^\d{4}-\d{2}-\d{2}$/.test(process.env.D490_TODAY || '') ? process.env.D490_TODAY : '2026-10-03';
{ const RD = Date, delta = Date.parse(TODAY_FIX + 'T04:00:00Z') - RD.now();   // 北京 12:00
  global.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + delta); } static now() { return RD.now() + delta; } }; }
const fs = require('fs'), path = require('path'), cp = require('child_process');
const CHILD = process.env.D490_CHILD === '1';
const MUT = process.env.D490_MUT ? JSON.parse(process.env.D490_MUT) : null;
// 10-04 月初设防补口（审核退回第 1 件）：分公司领导月初头 7 天本月停在上月末（ucMonthAsOf，d880 专核、各口逐个反证）。
//   本演练日期钉在 10-03（种子几何只在这天成立），正落在头 7 天；本演练验的是裁剪、封存快照、吸附这些月中常态，
//   所以整场把两处 ucMonthAsOf 换成原样返回（只改内存里读到的那份）；锚点不在就 G0 红，免得设防改名后悄悄空跑
const G0 = [
  { file: 'cloudfunctions/api/index.js', from: 'function ucMonthAsOf(me, d) {\n  if (!unitScope(me)', to: 'function ucMonthAsOf(me, d) {\n  return d;\n  if (!unitScope(me)' },
  { file: 'cloudfunctions/ai/tools2.js', from: 'function ucMonthAsOf(me, d) {\n  if (!data.unitScope(me)', to: 'function ucMonthAsOf(me, d) {\n  return d;\n  if (!data.unitScope(me)' },
  // 问1081-45-22：撤销单位（电商）的领导现在服务端一律不出数（orgdoc.docScopeOf 返回哨兵）。本演练的电商夹具是「按本单位收口的活单位领导」的替身（问1085 后活单位只剩集采／贸易／本部，没有第二个按单位收口的活单位可换），
  //   所以整场在内存里把这一行放开，旧断言原样照验；撤销单位不出数由 d7601 单独验（含三份 orgdoc 逐份反证），d490 的 r1/r1b/r2/r4 另验撤销单位人员四格「—」
  { file: 'cloudfunctions/api/orgdoc.js', from: '  if (u && OU.isCancelledUnit(u)) return EMPTY_SCOPE;', to: '' },
  { file: 'cloudfunctions/ai/orgdoc.js', from: '  if (u && OU.isCancelledUnit(u)) return EMPTY_SCOPE;', to: '' },
  { file: 'cloudfunctions/export/orgdoc.js', from: '  if (u && OU.isCancelledUnit(u)) return EMPTY_SCOPE;', to: '' }];
const G0_MISS = [];
{  // 反证：读到点名的源文件时现场替换（只改内存里读到的那份，盘上不动）
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const g = fp ? G0.filter(m => fp.endsWith(m.file)) : [];
    // 一个反证可以改几刀、跨几个文件（MUT.list），按顺序替换
    const hit = fp && MUT ? MUT.list.filter(m => fp.endsWith(m.file)) : [];
    if (!g.length && !hit.length) return s;
    let t = String(s);
    for (const m of g) { if (t.indexOf(m.from) >= 0) t = t.split(m.from).join(m.to); else if (fp.indexOf('/_tmp/') < 0 && G0_MISS.indexOf(m.file) < 0) G0_MISS.push(m.file); }
    for (const m of hit) {
      if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); }
      t = t.split(m.from).join(m.to);
    }
    return enc ? t : Buffer.from(t);
  };
}
// 2026-10-10 D 路：外层超时 / 并发终止（SIGTERM、SIGINT）不再无声被杀——杀掉在跑的反证子进程、写明「没跑完不算通过」、以 124 / 130 结束（d1761 钉）；
//   D490_ONLY=M13,F1 只跑点名的反证，点名的一个都不在源文件的 CASES 里，开跑前就退出码 2（不用等正常断言跑完）
let curChild = null;
{ const onSig = (sig, code) => () => { try { if (curChild) curChild.kill('SIGKILL'); } catch (e) {} console.log('\n❌ d490 收到 ' + sig + '（外层超时或被并发终止），没跑完，不算通过'); process.exit(code); };
  process.on('SIGTERM', onSig('SIGTERM', 124)); process.on('SIGINT', onSig('SIGINT', 130)); }
const ONLY = String(process.env.D490_ONLY || '').split(',').map(x => x.trim()).filter(Boolean);
if (ONLY.length && !CHILD) {
  const ids = [...fs.readFileSync(__filename, 'utf8').matchAll(/\{ id: '([A-Za-z]\d+)'/g)].map(m => m[1]);
  if (!ONLY.some(x => ids.indexOf(x) >= 0)) { console.log('❌ D490_ONLY 点名的反证都不存在：' + ONLY.join('、')); process.exit(2); }
}
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
const KPI = require(path.join(ROOTP, 'miniprogram/utils/kpi.js'));
const PRICE = require(path.join(ROOTP, 'miniprogram/utils/price.js'));
const PLPL = require(path.join(ROOTP, 'miniprogram/utils/planpl.js'));
let bad = 0, skip = 0; const R = {}; const D = {};   // D：差异表取数（D490_DUMP=1 时打印，同一份数据跑改前、改后各一遍）
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), m1 = today.slice(0, 8) + '01';
// 合规时点判据照审核原话另写一份（不引服务端那份，免得一起错）——2026-10-02 待办 1.7 越1（清单 187）：一族——今天、月末（含上月末）、离前后月末都满 7 天的周日
const sh = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dow = d => new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay();
const mEnd = d => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).toISOString().slice(0, 10);
const dd = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const okPt = d => d === today || (d < today && (d === mEnd(d) || (dow(d) === 0 && dd(sh(d.slice(0, 8) + '01', -1), d) >= 7 && dd(d, mEnd(d)) >= 7)));
const monOf = d => sh(d, -((dow(d) + 6) % 7));
// X：21～34 天前、它和前一天 P 都不是合规时点（同一自然周）；Y：7～20 天前、它那周不含本月 1 日和 X（那周只有直发，没有入库）
let X = ''; for (let i = 21; i <= 34 && !X; i++) { const d = sh(today, -i); if (!okPt(d) && !okPt(sh(d, -1))) X = d; }
const P = sh(X, -1);
let Y = ''; for (let i = 7; i <= 20 && !Y; i++) { const d = sh(today, -i), mo = monOf(d), su = sh(mo, 6); if (!okPt(d) && !(m1 >= mo && m1 <= su) && !(X >= mo && X <= su)) Y = d; }
const E = '电商分公司';
const SECRET = ['RK-0001', 'RK-0002', 'RK-0003', 'RK-0004', 'RK-0005', 'RK-0006', '建龙供应商甲', '晋M12345', '"items"', '"settled"', '"costPrice"', '"code"', '"party"', '"truck"'];
const U = {
  bT: { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  sE: { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
  k: { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true }
};
// 2026-11-15 问1081-45-20（审核裁定）：问1085 电商分公司已撤——电商领导、电商业务按访客算，看不到任何数（上面 bE／sE 现在验「撤销单位的人一个数都看不到」，只会比原先的单位领导更严）；
//   原来「分公司领导看本单位」的原意换到现行口径：贸易分公司领导（FULL_UNITS，看全部含额度，问499／1004）——bM／sM 不进默认种子（不动其余断言），只在 asM() 里把电商那批单位改成贸易分公司后加入；
//   集采、本部领导走自己的账本口径（问449：钱照本部），不走 unitCostCalc（api qBoot 的 consignUnitOf 分支），由 bC 单列断言。
Object.defineProperty(U, 'bM', { value: { _id: 'bM', _openid: 'o-bM', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }, enumerable: false });
Object.defineProperty(U, 'sM', { value: { _id: 'sM', _openid: 'o-sM', name: '贸易业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }, enumerable: false });
Object.defineProperty(U, 'bC', { value: { _id: 'bC', _openid: 'o-bC', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' }, enumerable: false });
const asM = () => { S.users.push(Object.assign({}, U.bM), Object.assign({}, U.bC)); S.users.forEach(u => { if (u._id === 'sE') u.orgUnit = '贸易分公司'; }); S.orders.forEach(o => { if (o.orgUnit === E) o.orgUnit = '贸易分公司'; }); };
function seed() {
  // 2026-10-04 审核接手（d490 修前 50 遍 RUN 14 M39 子进程 k1 偶发红）：种子各单原来分头取 new Date()，跨毫秒时出库/直发排到「最近 5 单」前面、电商领导的裁过入库行变 0；同一时刻＋桩稳定排序＝种子顺序
  const SEED_T = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: SEED_T };
  S.orders = [
    // Φ16：一批结算价 3123、一批结算价 3200（与指导价 4100 都不同），一批没结算（按指导价暂估，两位领导应一样）
    Object.assign({ _id: 'in1', code: 'RK-0001', mode: 'in', date: m1, totalWeight: 100, totalPieces: 40,
      items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, settled: true, costPrice: 3123, costAmount: 312300, truck: '晋M12345' }] }, base),
    Object.assign({ _id: 'in2', code: 'RK-0002', mode: 'in', date: m1, totalWeight: 50, totalPieces: 20,
      items: [{ spec: 'Φ16×9000', weight: 50, pieces: 20, settled: true, costPrice: 3200, costAmount: 160000, truck: '晋M12345' }] }, base),
    Object.assign({ _id: 'in4', code: 'RK-0004', mode: 'in', date: m1, totalWeight: 20, totalPieces: 8,
      items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, truck: '晋M12345' }] }, base),
    // Φ18：从来没有指导价（无指导价那天那一行），只有结算价 3300
    Object.assign({ _id: 'in3', code: 'RK-0003', mode: 'in', date: m1, totalWeight: 30, totalPieces: 12,
      items: [{ spec: 'Φ18×9000', weight: 30, pieces: 12, settled: true, costPrice: 3300, costAmount: 99000, truck: '晋M12345' }] }, base),
    { _id: 'oE', code: 'SJTH-E1', mode: 'out', wxStatus: 'done', voided: false, date: today, party: '电商客户', customerName: '电商客户', truck: '晋AE001', salesOpenid: 'o-sE', orgUnit: E, totalWeight: 10, exported: true, payStatus: 'paid',
      items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 4000, saleAmount: 40000, truck: '晋AE001' }], wenxiBills: [], logs: [], createTime: SEED_T },
    { _id: 'oE2', code: 'SJTH-E2', mode: 'out', wxStatus: 'done', voided: false, date: today, party: '电商客户', customerName: '电商客户', truck: '晋AE002', salesOpenid: 'o-sE', orgUnit: E, totalWeight: 10, exported: true, payStatus: 'paid',
      items: [{ spec: 'Φ18×9000', weight: 10, pieces: 4, salePrice: 4000, saleAmount: 40000, truck: '晋AE002' }], wenxiBills: [], logs: [], createTime: SEED_T },
    { _id: 'oT', code: 'SJTH-T1', mode: 'out', wxStatus: 'done', voided: false, date: today, party: '天津客户', customerName: '天津客户', truck: '晋AT001', salesOpenid: 'o-sT', orgUnit: '天津分公司', totalWeight: 5, exported: true, payStatus: 'paid',
      items: [{ spec: 'Φ16×9000', weight: 5, pieces: 2, salePrice: 4000, saleAmount: 20000, truck: '晋AT001' }], wenxiBills: [], logs: [], createTime: new Date(SEED_T.getTime() + 1) }];
  // ⑧ 用：P 进一批 3999、电商当天卖 5 吨；X 再进一批 3555（P→X 公司均价变了）；Y 两家各一笔直发未回款（电商 8 吨 3500、天津 6 吨 3600）
  S.orders.push(
    Object.assign({ _id: 'inP', code: 'RK-0005', mode: 'in', date: P, totalWeight: 30, totalPieces: 12,
      items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, settled: true, costPrice: 3999, costAmount: 119970, truck: '晋M12345' }] }, base),
    Object.assign({ _id: 'inX', code: 'RK-0006', mode: 'in', date: X, totalWeight: 20, totalPieces: 8,
      items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, settled: true, costPrice: 3555, costAmount: 71100, truck: '晋M12345' }] }, base),
    { _id: 'oEP', code: 'SJTH-E3', mode: 'out', wxStatus: 'done', voided: false, date: P, party: '电商客户', customerName: '电商客户', truck: '晋AE003', salesOpenid: 'o-sE', orgUnit: E, totalWeight: 5, exported: true, payStatus: 'paid',
      items: [{ spec: 'Φ16×9000', weight: 5, pieces: 2, salePrice: 4200, saleAmount: 21000, truck: '晋AE003' }], wenxiBills: [], logs: [], createTime: SEED_T },
    { _id: 'dE', code: 'SJTH-D1', mode: 'direct', voided: false, date: Y, party: '电商直发客户', customerName: '电商直发客户', truck: '晋AE009', salesOpenid: 'o-sE', orgUnit: E, totalWeight: 8, exported: true, payStatus: 'unpaid',
      items: [{ spec: 'Φ16×9000', weight: 8, pieces: 3, settled: true, costPrice: 3500, costAmount: 28000, salePrice: 4100, saleAmount: 32800, truck: '晋AE009' }], wenxiBills: [], logs: [], createTime: SEED_T },
    { _id: 'dT', code: 'SJTH-D2', mode: 'direct', voided: false, date: Y, party: '天津直发客户', customerName: '天津直发客户', truck: '晋AT009', salesOpenid: 'o-sT', orgUnit: '天津分公司', totalWeight: 6, exported: true, payStatus: 'unpaid',
      items: [{ spec: 'Φ16×9000', weight: 6, pieces: 2, settled: true, costPrice: 3600, costAmount: 21600, salePrice: 4100, saleAmount: 24600, truck: '晋AT009' }], wenxiBills: [], logs: [], createTime: new Date(SEED_T.getTime() + 1) });
  // 指导价放固定工作日 2026-09-01：每月 1 号常碰节假日（取价不认），就近沿用到入库日
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }], createTime: SEED_T }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [{ id: 'FB1', date: m1, amount: 1000000, note: '一批' }, { id: 'FB2', date: m1, amount: 500000, note: '二批' }] }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}

const api = load(path.relative(ROOTP, path.join(ROOTP, 'cloudfunctions/api/index.js')));
const callAs = who => async (a, d) => { as(U[who]._openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; };
const W = globalThis.wx;
// 2026-10-03 桩补：drawTrend 是 boundingClientRect(fn).exec() 不带参，原桩直接调 cb 抛「cb is not a function」把 M34～M36 子进程打断（只改桩，不改期望）
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
W.pageScrollTo = () => {};
async function page(who, rel, q, opts) {
  seed();
  if (opts && opts.pre) opts.pre();
  W._store = { user_role: U[who].role };
  const me = (opts && opts.noMe) ? null : Object.assign({}, U[who]);
  let pending = 0;
  const c0 = callAs(who), baseCall = (opts && opts.mod) ? async (a, d) => opts.mod(a, await c0(a, d)) : c0;
  const log = [];   // 10-04：记页面调了哪些云接口（18 号新周报只许取 qWeeklyReport＋qTrace）
  const call = async (a, d) => { log.push(a); pending++; try { return await baseCall(a, d); } finally { pending--; } };
  const pg = mkPage(rel, { call: call, alert: () => {}, askNotice: async () => true, me: me, fetchMe: async () => Object.assign({}, U[who]) });
  pg._calls = log;
  pg.onLoad && pg.onLoad(q || {});
  pg.onShow && pg.onShow();
  // 等真实云调用完成并排空后续微任务，不用150ms猜“已经加载”。
  pg._waitIdle = async function () {
    const end = Date.now() + 5000; let idle = 0;
    while (idle < 3) {
      await new Promise(resolve => setImmediate(resolve));
      idle = pending === 0 ? idle + 1 : 0;
      if (Date.now() > end) throw Error('D490_PAGE_CALLS_NOT_SETTLED:' + rel);
    }
  };
  await pg._waitIdle();
  // 演练读数据后不再处于前台，旧页轮询不能跑进下一份fixture。
  pg.onHide && pg.onHide();
  return pg;
}

// 2026-10-03 待办 1.7 清单 187 补二 B（审核 10-03）：看板读 qBoot.unitCost 的 board、rem.all、used.all、kpi——对分公司领导与 bbfdfa3 逐字相同。
//   b5：把 bbfdfa3 整仓 git archive 到 lab/_tmp/（已 ignore），拷本文件进去用 D490_BOOTDUMP=1 跑同一份种子，两边比 JSON
const pickBoot = u => u ? { board: u.board, remAll: u.rem && u.rem.all, usedAll: u.used && u.used.all, kpi: u.kpi } : null;
// 2026-10-03 V1-3 甲②（返修 A）：看板份里由封存快照下发的钱字段（同 ucweek.js KPI_MONEY 另写一份，免得一起错）；比 bbfdfa3 时先剔掉
const BOOT_KPI_MONEY = ['sale', 'cost', 'gross', 'outSale', 'outCost', 'directSale', 'directCost', 'rate', 'noAvgW'];
// 2026-10-09 b19f818b（看板毛利统一 FIFO）kpi 比 bbfdfa3 多 gSale、pendSale 两个新键（旧基线没有）：允许这两个键存在，比 bbfdfa3 时先剔掉，其余键仍逐字比；
//   2026-10-10 x1010：两键已进 ucweek.js KPI_MONEY（封存快照字段），b5 断言它们＝快照且＝手算 33000／21000，见下。
// 2026-10-10 B路 P1-3（期间指标改 booking 口径）：kpi 另多一个非金额键 basis（'booking'｜'merged'，标明期间归属口径），旧基线没有；同样只放行此键并在比 bbfdfa3 时剔掉，其余键仍逐字比。
// 2026-11-12 问999：问820（9cff72d36）kpi 另多一个非金额文字键 noAvgCoil（盘螺磅差 3‰ 内照计的注明，无注明时为空串），旧基线没有；基线没换，同样只放行此键并在比 bbfdfa3 时剔掉，其余键仍逐字比。
// 2026-11-11 问954：问820（待核只算缺的部分，盘螺磅差 3‰ 内照计并注明）给 kpi 多一个非金额键 noAvgCoil（磅差说明文字，只含吨数与‰，旧基线没有）；同样只放行此键并在比 bbfdfa3 时剔掉，b5 另钉它必须是字符串，其余键仍逐字比。
const BOOT_KPI_NEW = ['gSale', 'pendSale', 'basis', 'noAvgCoil', 'noAvgCoilD'];   // 问1169⑨：问1166（b88c39a3d）新增非金额键 noAvgCoilD（盘螺超出吨），旧基线没有，只放行此键
// 2026-10-10 审核：K 路 f2719f1d/49756f66（Codex 10-10 §一 看板与库存页均价＝在库成本÷有价吨，属用户放行的「均价」）给 rem.all 每格新加六键：
//   现算暂估/无价行数、无价吨、待核更正吨、当日假定吨、封存均价。只放行这六键，比 bbfdfa3 时先剔掉，其余仍逐字比
const BOOT_REM_NEW = ['estLiveN', 'noPriceLiveN', 'unpricedW', 'corrPendW', 'dayAssumedW', 'sealAvg'];
const noMoney = j => { if (!j) return null; const o = JSON.parse(j); if (!o) return null;
  if (o.board) ['buy', 'directAll', 'directOcc'].forEach(k => { delete o.board[k]; });
  Object.keys(o.remAll || {}).forEach(k => { delete o.remAll[k].cost; BOOT_REM_NEW.forEach(n => { delete o.remAll[k][n]; }); }); delete o.usedAll;
  if (o.kpi) BOOT_KPI_MONEY.concat(BOOT_KPI_NEW).forEach(k => { delete o.kpi[k]; });
  return JSON.stringify(o); };
async function main() {
  if (process.env.D490_BOOTDUMP) { seed(); as('o-bE'); const b = await api.main({ action: 'qBoot', start: '', end: '', today: today }); console.log('BOOT ' + JSON.stringify(pickBoot(b && b.data && b.data.unitCost))); process.exit(0); }
  console.log('\n【d490】分公司领导的成本类数字：服务端按真实进价算好只给汇总' + (MUT ? '（反证：' + MUT.id + '）' : ''));

  console.log('\n① qUnitCost 只给分公司/科室领导，只回汇总');
  seed();
  const uc = await callAs('bE')('qUnitCost', { today: today, dates: [today], wins: [[m1, today]], kpi: true, board: true, fb: true }).catch(e => ({ err: e.message }));
  const deny = [];
  for (const w of ['bT', 'sE', 'k']) { seed(); const r = await callAs(w)('qUnitCost', { today: today }).then(() => 'ok', e => e.message); if (r === 'ok') deny.push(w); }
  // 2026-10-03 V1-3 甲① 期望值改（口径变化，不是为变绿）：qUnitCost 对分公司/科室领导改由上一整周封存快照下发，不再回 board、kpi（看板读 qBoot.unitCost，见 u3、b5）；
  //   带 week 元信息（weekFrom/weekTo/asOf/ver/basis）。下面 r1、r2、c1、l1、s1、s2、f1、y1、x15 同此口径改，各处注明
  ok('u1', uc && !uc.err && uc.week && uc.week.weekTo && !('board' in uc) && !('kpi' in uc) && !deny.length, '电商领导拿到汇总；公司领导、业务、库管拒（放行了：' + (deny.join('、') || '无') + '）');
  const js = JSON.stringify(uc || {}), lk = SECRET.filter(x => js.indexOf(x) >= 0);
  seed(); const ucS = await callAs('bE')('qUnitCost', { today: today, fb: true });   // 封存快照（本次跑的上一整周）
  const SUN = (ucS.week || {}).weekTo || '', WK = (ucS.week || {}).weekFrom + '|' + SUN, snapUsed = (ucS.used || {}).all;
  ok('u2', !lk.length && !/"ledger"|"events"/.test(js), '汇总里没有单号、供应商、车牌、逐行进价、额度流水（漏：' + (lk.join('、') || '无') + '）');
  seed(); as('o-bT'); const bootT = await api.main({ action: 'qBoot', start: '', end: '', today: today });
  seed(); as('o-bE'); const bootE = await api.main({ action: 'qBoot', start: '', end: '', today: today });
  ok('u3', bootT.ok && !bootT.data.unitCost && bootE.ok && bootE.data.unitCost && bootE.data.unitCost.kpi && bootE.data.unitCost.board, 'qBoot：公司领导不带 unitCost，电商领导带（看板一次往返拿全）');

  // 「真成本」对照：前端 utils 拿原始单据（公司领导视角）算，本单位利润把别单位的出库打 _other
  seed();
  const rawOrders = S.orders.map(o => JSON.parse(JSON.stringify(o))), rawPrices = PRICE.expandPrices(S.prices);
  const expK = KPI.monthKpi(rawOrders.map(o => (o.mode === 'in' || o.orgUnit === E) ? o : Object.assign({}, o, { _other: true })), rawPrices, today);
  // 2026-10-09 期望值改（口径变化，不是为变绿）：看板毛利出库成本统一 FIFO（审核令，kpi.periodKpi 用 fifoBuild＋fifoWin），不再是「期末均价×吨」。
  //   手算：层按入库日→单号→行号从老到新（seed 里 P、X 是 21～34 天前的两个合规时点，在 m1 之前）。Φ16 层依次：
  //     RK-0005（日 P）30 吨@3999、RK-0006（日 X）20 吨@3555、RK-0001（m1）100 吨@3123、RK-0002 50 吨@3200、RK-0004 20 吨未计价。
  //   出库按日→单号：SJTH-E3（日 P，电商 5 吨）先吃 RK-0005 的 5 吨（窗口 m1～今天之外，不进本月成本）；今天 SJTH-E1（电商 10 吨）接着吃 RK-0005 剩下的 25 吨里的 10 吨 → 10×3999 = 39990；
  //   SJTH-T1（天津 5 吨，_other）排在 E1 之后，吃 RK-0005 的 5 吨，不进本单位成本。Φ18：RK-0003 30 吨@3300，SJTH-E2 出 10 吨 → 10×3300 = 33000。
  //   直发 SJTH-D1/D2 在日 Y（窗口外）不进本月；入库与出库不同日，无同日假设、无待核（noAvgW=0）。本单位成本 = 39990 + 33000 = 72990。
  // 注：P 日须在 m1（本月 1 日）之前才成立，即每月约 1～21 日跑；下旬跑 P/X 会落进窗口，需重算。
  const u4want = 10 * 3999 + 10 * 3300;
  ok('u4', Math.abs(expK.cost - u4want) < 0.05 && expK.noAvgW === 0,
    '对照值自洽（FIFO 手算）：本单位成本 = 10 吨 × RK-0005 层 3999 + 10 吨 × Φ18 结算价 3300（Φ18 从没有指导价）= ' + u4want + '（实 ' + expK.cost.toFixed(2) + '）');

  // 2026-10-03 待办 1.7 清单 187 补 越E（审核令，改口径不是为变绿）：分公司/科室领导拿到的钱类汇总服务端取整——额度已用、区间采购额、
  //   分批已用/余额、本月利润各金额取到千元（K1），均价取到 10 元。原来「与公司领导同数」的几项改成：单个金额＝公司领导数按千元取整；
  //   按规格取整再相加的（在库货值、台账合计）是千元的整数倍、与公司领导差不超过每规格 500 元；吨数、行数照旧逐字相同
  const num = v => Number(String(v === undefined || v === null ? '' : v).replace(/,/g, ''));
  const K1 = y => Math.round(y / 1000) * 1000;
  const kOk = (e, t, u) => e !== undefined && t !== undefined && Math.abs(num(e) * u - K1(num(t) * u)) < 0.01;   // 单个金额：取整后相等（u：万元串传 10000，元串传 1）
  const kNear = (e, t, u, n) => Math.abs(num(e) * u - num(t) * u) <= 500 * n + 0.01 && Math.abs(Math.round(num(e) * u / 1000) * 1000 - num(e) * u) < 0.01;   // 按规格取整再相加：n 个规格

  console.log('\n② 看板');
  const sT = await page('bT', 'pages/stock/index.js'), sE = await page('bE', 'pages/stock/index.js');
  const fT = sT.data.fund || {}, fE = sE.data.fund || {};
  // 2026-10-03 V1-3 甲②（审核 10dc971 核后返修 A）期望值改（口径变化，不是为变绿）：看板页一行不动，但服务端 qBoot 给分公司领导的钱改由上一整周封存快照下发——
  //   原 187 补二 B 判据「与公司领导同数、本月利润精确」作废；改判：额度已用、在库货值＝快照（千元），且不等于公司领导的实时数；暂估行、无价行照实时与公司领导同
  const snapE = () => (S.uc_week_snap || []).find(d => d.unit === E) || null;
  const docE = snapE();
  const w2p = n => (Number(n || 0) / 10000).toFixed(3);
  const remCost = doc => Object.keys((doc && doc.rem) || {}).reduce((a, k) => a + (doc.rem[k].cost > 0 ? doc.rem[k].cost : 0), 0);
  // 2026-10-04 收口（用户令「额度只能公司领导，贸易分公司领导看，其余人一概关闭」）期望值改：电商领导 qBoot 不再带额度（config 无 fundLimit、unitCost 无 used），看板额度块按原逻辑整块不出（同业务、库管）；公司领导照旧
  ok('b1', fT.used && docE && !sE.data.fund && sE.data.kpi,
    '电商领导看板额度块不出（fund ' + JSON.stringify(sE.data.fund || null) + '）；公司领导额度已用 ' + fT.used + '｜原判据：额度已用 ' + fE.used + '（快照 ' + (docE && w2p(docE.used)) + '，公司实时 ' + fT.used + '）、在库货值 ' + fE.stock + '（快照 ' + (docE && w2p(remCost(docE))) + '，公司 ' + fT.stock + '）、暂估行 ' + fE.estLines + '/' + fT.estLines + '（电商/公司）');
  const wan = v => (Number(v || 0) / 10000).toFixed(3);
  const kE = sE.data.kpi || {};
  D.board = { T: { used: fT.used, stock: fT.stock, est: fT.estLines, noPrice: fT.noPrice, miss: (fT.missList || []).length, gross: (sT.data.kpi || {}).gross, noAvg: (sT.data.kpi || {}).noAvg },
    E: { used: fE.used, stock: fE.stock, est: fE.estLines, noPrice: fE.noPrice, miss: (fE.missList || []).length, gross: kE.gross, noAvg: kE.noAvg } };
  // 2026-10-03 V1-3 甲②（返修 A）期望值改（口径变化）：本月利润各金额＝快照 kpi（封存周日所在月 1 日～周日，千元），不再是到今天的精确数（expK 留作对照）
  const kS = (docE && docE.kpi) || {};
  // 2026-10-09 基线换到用户授权的新口径（看板毛利统一 FIFO，b19f818b；不是为变绿，旧快照封存的是加权算法的口径）：
  //   快照窗口 = 封存周日所在月 1 日～周日（今天 10-03 → 周日 09-27，窗口 09-01～09-27，27 天），本单位 = 电商分公司。窗口内与电商有关的单据只有三张：
  //     ① RK-0005：日 P 进 Φ16 30 吨 @3999（P 在 9 月内、本月 1 日之前，库存第一层，此前无货）；
  //     ② SJTH-E3：同一日 P 电商出 Φ16 5 吨，售价 4200，销售额 21000；
  //     ③ SJTH-D1：日 Y 电商直发 8 吨，成本 3500×8 = 28000，销售额 4100×8 = 32800。
  //   （RK-0006 日 X 进 20 吨与天津直发 SJTH-D2 不影响本单位数字；10-01 的入库/今天的出库在窗口外。）
  //   FIFO：② 与 ① 同一日——同日先入后出顺序不明，且 ② 之前没有任何库存层，5 吨出库进「待核」（noAvgW=5），收入 21000 同组移出：
  //     出库成本 outCost = 0、待核收入 pendSale = 21000，不计毛利。
  //   直发 ③ 不走库存层，直接计：成本 28000，计毛利收入 gSale = 32800。
  //   精确值：销售额 sale = 21000 + 32800 = 53800；成本 cost = 0 + 28000 = 28000；毛利 gross = gSale − cost = 32800 − 28000 = 4800；毛利率 = 4800 ÷ 32800 = 14.63%。
  //   下发给分公司领导时各金额取到千元（K1）：sale 54000、cost 28000、gSale 33000、pendSale 21000、gross 5000（= gSale 33000 − cost 28000）、outCost 0、directCost 28000。
  //   故看板「本月利润」= 0.500 万、销售 5.400 万、有 5 吨待核（noAvg '5.000'）。旧加权算法下 E3 当场按期末均价计成本、没有待核，所以旧断言是 noAvg ''。
  const exactSnap = KPI.periodKpi(rawOrders.map(o => (o.mode === 'in' || o.orgUnit === E) ? o : Object.assign({}, o, { _other: true })), rawPrices, SUN.slice(0, 8) + '01', SUN);
  ok('b2', docE && docE.kpi && kE.gross === wan(kS.gross) && kE.sale === wan(kS.sale) && kE.gross === '0.500' && kE.sale === '5.400' && kE.noAvg === '5.000'
      && kS.sale === 54000 && kS.cost === 28000 && kS.gross === 5000 && kS.outCost === 0 && kS.directCost === 28000 && kS.gSale === 33000 && kS.pendSale === 21000 && kS.noAvgW === 5
      && kS.gross === kS.gSale - kS.cost
      && Math.abs(exactSnap.gSale - 32800) < 0.01 && Math.abs(exactSnap.pendSale - 21000) < 0.01 && Math.abs(exactSnap.cost - 28000) < 0.01 && Math.abs(exactSnap.gross - 4800) < 0.01 && exactSnap.noAvgW === 5
      && Math.abs(expK.gSale - 80000) < 0.01 && Math.abs(expK.pendSale) < 0.01 && Math.abs(kS.gross / 1000 - Math.round(kS.gross / 1000)) < 1e-9,
    '本月利润 ' + kE.gross + ' 万（快照 ' + wan(kS.gross) + '＝gSale ' + kS.gSale + ' − 成本 ' + kS.cost + '；FIFO 手算 32800−28000=4800 取千元 5000；到今天精确数 ' + wan(expK.gross) + ' 不再下发）、销售 ' + kE.sale + '、待核收入 ' + kS.pendSale + '（E3 同日先后不明）、待核 ' + kE.noAvg + ' 吨')
  // 2026-10-03 674bcad 核后意见 3：不是 git 仓库（或没有 bbfdfa3）时快照比对与 b6 明确跳过，单独计「跳过」，不算过也不算不过
  // 2026-10-11 真机反馈：只换基线 4b0b1c3f → b274fe9d（pages/stock/index.wxml 乔家、平遥三处图 src 由 .webp 改 .png 并去 webp 属性，真机不渲染本地 webp；结构、wxss、js 零差异）
  // 2026-10-11 用户令：只换基线 b274fe9d → e24969a1（看板在库合计旁涨跌百分比胶囊 hbadge 3 行全角色删除；pages/stock 其余文件与 wxml 其余行零差异）
  // 2026-10-11 用户令：只换基线 e24969a1 → e77c7454（用户 10-11 令删看板涨跌胶囊（wxml 3 行＋wxss 死样式），pages/stock 其余零差异）
  // 2026-10-25 问108-13/14/15 Fable 裁定（依据 docs/设计/问108-领导板块经营视角审视-20261025 §2.3）：只换基线 efe113a1 → 8651d34b。pages/stock 改动：index.wxml 三处条件（fbcard 条件整句改为 fbReady && fundSee、进货价格格与趋势块撤 !bossOnly）＋KPI 利润卡副标一行改数格；index.js 加 fundSee 初值与 qBoot 后 setData；index.wxss 加 .kbgrid／.kbcell／.kbcl／.kbcn 四条。hero、grid 结构、其他格零差异，判定条件不变。
// 2026-10-25 问108-16／问108-18（用户看过预览说开工）：pages/stock 基线 8651d34b → ba324e88，只换基线、判定条件不变。差异只有规格结存点开五格（srow 外包 sblk、箭头、.sxg 五格、.stg 小签、.ust 未结算四格＋原胶囊条件加 !pendStat）、资金卡展开区按规格行块迁走（.gb 删）、js 加 specOpen／pendStat／toggleSpec 与 specsShow 挂 rc、wxss 增删对应样式；看板首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异。
  const GIT = (() => { try { cp.execSync('git rev-parse --verify -q bbfdfa3^{commit}', { cwd: ROOTP, stdio: 'ignore' }); cp.execSync('git rev-parse --verify -q ba324e88^{commit}', { cwd: ROOTP, stdio: 'ignore' }); return true; } catch (e) { return false; } })();
  if (!CHILD && !GIT) { skip += 2; console.log('  ⏭  b5、b6 需 git（本目录不是仓库或没有 bbfdfa3／117d150），跳过'); }
  if (!CHILD && GIT) {
    // 2026-10-03 674bcad 核后意见 1：看板页逐字回到 bbfdfa3（用户定看板不动）
    // 2026-10-05 wc56 期望值改（断言过时，不是为变绿）：看板页基线由 bbfdfa3 改为 117d150。依据：117d150「看板第三、四幕轮播（方案 d）：乔家、平遥」
    //   是 bbfdfa3 之后唯一改过 pages/stock 的已提交定稿（用户 10-04 放开看板首页只加动效光效、祁县融媒授权乔家图进轮播；统一检查清单第 21 行收），
    //   b6 原意「看板页不被别的改动带动」不变，只把基线挪到这一笔；bbfdfa3..117d150 之间的 e236919、bb04a95 已在 117d150 里。b5 仍比 bbfdfa3 的取数。
    // 2026-10-05 wint 终版合并（用户放行，只换基线）：117d150 → fbf98515「看板 K6 行扫光」（10-04 用户放开看板首页只加动效光效；首屏 wxml 结构不变，只 dp-row 加 hit 类）
    // 2026-10-06 wfa 只换基线（判定条件不变）：fbf98515 → ab20de66「看板首屏四幕＋外轮廓 v2 光带」。依据用户原话「首页这两个轮播图已经明确不要，为什么还在？
    //   还有原来定的乔家大院和平遥，还有外轮廓的灯，怎么都没有」，审核派 wfa 改 pages/stock；ab20de66 是 fbf98515 之后唯一改 pages/stock 的提交。
    // 2026-10-09 基线 ab20de66 → b19f818b「看板本月毛利统一 FIFO」（用户 10-09 夜定）。依据：ab20de66..HEAD 之间唯一改过 pages/stock 的提交就是 b19f818b
    //   （只改 pages/stock/index.js 毛利明细文字：出库成本标签改「先进先出」、新增「待核收入」行、毛利/毛利率标签随待核收入变化、note 改写）；
    //   b19f818b 之后（含 m1009 合并的 W 路各提交）pages/stock/ 再无改动，故对 b19f818b 的 diff 应为空。判定条件不变。
    // 2026-10-10 审核只换基线（判定条件不变）：b19f818b → f2719f1d（K 路看板均价＝cost÷有价吨，用户放行的均价，wxml 零改动）
    // 2026-10-11 终审复核 P1-X1/X2：基线 306fa549 → 4b0b1c3f（pages/stock/index.js 待核分支，wxml／wxss 零差异），判定条件不变。
    // 2026-10-10 审核合并 K＋Pe＋B 后只换基线（判定条件不变）：f2719f1d → 306fa549（wcs 上 K 合并提交；对 f2719f1d 的差异＝K-4 wxml 一处文字节点＋Pe 路 f7eddf33 index.wxss 动效，B 路已核 wxss 只此一处）（K-4，Codex 0003 §一 K-4 看板用价对账行如实写有价吨／未计价吨，属数字准确）。
    //   与 f2719f1d 的全部差异：index.wxml 只一处——「用价对账」折叠区 diagps 文字节点 `{{item.left}} 吨 × {{item.avg}} ＝ {{item.amt}} 万元` → `{{item.line}}`（不加节点、不改布局、不在首屏）；
    //   index.js 只 costRows 那段（加 ucSnap、return {…} 改 const row＋row.line 拼句）；wxss 零差异。理由：全无价 30 吨原渲染「0.000 吨 × 待定价 ＝ 0.000 万元」假等式
    // 2026-10-17 审核：看板基线再换到 e1f22abc（同 d869）。e77c7454/b6130434 之后改 pages/stock 的都是已定或用户令：c4d42546 贸易分公司业务经理库存入口、56fc9646 用户令删车流块、60f4c53a R14 离页暂停动画、748b8901 K1/K2 用户令、aab144ed B 组库存、eac6b153 加载提速、bf76075c d186、e1f22abc d720 死样式；判定仍是相对基线零改动
// 2026-10-25 问108-41：看板基线 4b12ea39 → 983ee781（stock 页 :310／:311 条件改 fund.rc、js 加 _fundSee；首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异），只换基线，判定不变
    // 2026-10-24 问093-6 用户令：看板基线 e1f22abc → 4b12ea39（同 d869；中间 问099 specsShow 与本次用价对账展开区，只换基线，判定不变）
    // 2026-10-27 问150：看板基线 dcc34c0a → 8ce6d5f4（问146 用户令「万元精简」，stock 页 js／wxml／wxss 只改单位挂法；问146 改钉 14 条时漏了本条），只换基线，判定不变
    // 2026-10-27 问108-P 第二轮（资金卡六格点开半屏、本月利润半屏补混元句与排名，冻结边界由 d3810 逐行钉住）：基线 8ce6d5f4 → af3315a8，只换基线，判定不变
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
    // 2026-10-31 问335（用户通过）：看板利润块重做，钉点 15562093 → ea4a5693；只换基线，判据不变
    // 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
    // 2026-11-11 问954：看板 stock 钉点 b8412abe3 → 497766751，只换基线、判据不变（仍是「钉点之后 pages/stock 零改动」，除 SALESINV 那几行外有差仍红）。
    // 问929 再钉：看板 stock 钉点 497766751 → 5cdec09dc（pages/stock 只变 index.{js,wxml,wxss}，依据问929 ④ 用户原话），只换基线、判据不变
    //   中间 11-04～11-11 的 pages/stock 提交都是用户令或已通过预览的定稿：问548/549 价格走势与月进出三格、问550 curbook 带账、问564 趋势三本账、问595② 去账本均价列、
    //   问770 去加权均价与差额格、问795～797 半屏藏浮动问AI、问805 规格批次半屏、问806 半屏关闭钮、问808 库存页数格、问810/810c 涨跌色、问820 待核口径、问821 删未核发票胶囊、
    //   问837 流水二级页、问879 领导也可导出现货图；首屏结构、闻喜库、ROLE_TABS 的冻结由 d3810／d869 的哈希逐次重钉守着，本条不放宽它们。
    // 2026-11-15 问1081-45-14/45-20：钉点改用 lab/_stock_pin.js 的候选 BASE（d7580 守着 FLOOR→BASE 之间每个提交都有台账编号），只换基线、判据不变（BASE 之后 pages/stock 零改动，SALESINV 那几行外有差仍红）
    const STOCK_BASE = require('./_stock_pin.js').BASE;
    let dv = cp.execSync('git diff ' + STOCK_BASE + ' -- miniprogram/pages/stock/', { cwd: ROOTP, encoding: 'utf8', maxBuffer: 64 << 20 });
    // 2026-10-16 红清零：c4d42546（10-15 用户令：业务经理库存入口只给贸易分公司，salesInv）合法改了 stock 的 js 一处（含一行注释）、wxml 两处；只放这些原文行，其余增删仍判红
    const SALESINV_LINES = [
      '-    bossOnly: false, isKeeperV: false, isSalesV: false, dpRole: false, dpCanAdd: false,',
      '+    bossOnly: false, isKeeperV: false, isSalesV: false, salesInv: false, dpRole: false, dpCanAdd: false,',
      '+      // 2026-10-15 用户令：业务经理的库存功能开了，仅限贸易分公司的业务经理（单位取本机缓存的我，同上 scopeTag）；别的单位、没填单位的一律不开',
      "+      salesInv: r === 'sales' && !!_me && _me.role === 'sales' && String(_me.orgUnit || '') === '贸易分公司',",
      '-  <view class="grid" wx:if="{{!isSalesV}}">',
      '+  <view class="grid" wx:if="{{!isSalesV || salesInv}}"><!-- 2026-10-15 用户令：业务经理的库存入口只给贸易分公司的业务经理；格子里其余（进货价、经营周报）业务经理仍不看 -->',
      '-    <view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV}}" bindtap="togglePrice">',
      '+    <view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV && !isSalesV}}" bindtap="togglePrice">'];
    const dvLines = dv.split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
    // 2026-11-22 问1167-01／1293-02：BASE 之后 pages/stock/index.js 只许多问1300-06 的 bookepoch.stamp 一行（与 _stock_pin.diff() 同判据），出现两次或别的行仍红
    const STAMP_L = '+' + require('./_frozen_1300.js').STAMP;
    const stampN = dvLines.filter(l => l === STAMP_L).length;
    const dvRest = dvLines.filter(l => SALESINV_LINES.indexOf(l) < 0 && !(l === STAMP_L && stampN === 1));
    dv = dvRest.length ? dvRest.join('\n') : '';
    ok('b6', dv === '', 'git diff ' + STOCK_BASE + ' -- miniprogram/pages/stock/ 零改动（基线前的 c4d42546 salesInv 行照放）' + (dv ? '（有差：' + dv.split('\n').filter(l => /^[+-][^+-]/.test(l)).slice(0, 4).join(' | ') + '）' : ''));
    const snap = path.join(__dirname, '_tmp', 'd490_bbfdfa3');
    let oldB = null, why = '';
    try {
      if (!fs.existsSync(path.join(snap, 'lab', 'load.js'))) {
        fs.mkdirSync(snap, { recursive: true });
        cp.execSync('git archive bbfdfa3 cloudfunctions miniprogram shared lab/load.js lab/mpload.js | tar -x -C ' + JSON.stringify(snap), { cwd: ROOTP, maxBuffer: 256 << 20 });
        fs.symlinkSync(path.join(__dirname, 'node_modules'), path.join(snap, 'lab', 'node_modules'));
      }
      fs.copyFileSync(__filename, path.join(snap, 'lab', 'd490_bootdump.js'));
      const o = cp.spawnSync(process.execPath, [path.join(snap, 'lab', 'd490_bootdump.js')], { env: Object.assign({}, process.env, { D490_BOOTDUMP: '1', D490_MUT: '' }), encoding: 'utf8', maxBuffer: 64 << 20 });
      const m = /BOOT (.*)/.exec(o.stdout || ''); oldB = m ? m[1] : null; if (!m) why = (o.stderr || '').slice(-300);
    } catch (e) { why = e.message; }
    seed(); as('o-bE'); const nb = await api.main({ action: 'qBoot', start: '', end: '', today: today });
    const newB = JSON.stringify(pickBoot(nb && nb.data && nb.data.unitCost));
    // 2026-10-03 V1-3 甲②（返修 A）期望值改（口径变化）：原判「与 bbfdfa3 逐字相同」改成——去掉钱的字段后逐字相同（形状、吨、行数、库龄不变），钱的字段逐个＝封存快照
    const d5 = snapE(), u5 = nb && nb.data && nb.data.unitCost;
    // 2026-10-10 x1010 期望值改（产品缺口已补：ucweek.js KPI_MONEY 补上 gSale、pendSale，不是为变绿）：qBoot 下发的 kpi.gSale/pendSale 改为封存快照值。
    //   手算（FIFO，同 b2）：快照窗口 = 封存周日所在月 1 日～周日；本单位电商窗口内只有 SJTH-E3（日 P，5 吨×4200 = 21000，与 RK-0005 同日且此前无 Φ16 层 → 同日先后不明进待核）
    //   和直发 SJTH-D1（日 Y，8 吨，售 32800、本 28000）。计毛利收入 gSale = 出库计毛利 0 + 直发 32800 = 32800，取千元 33000；待核收入 pendSale = 21000，取千元 21000。
    //   原 10-09 断言（实时值 80000／0）作废：那是 10-01～今天的实时数，分公司领导不该拿到。
    const newKeysOk = !!(u5 && u5.kpi && u5.kpi.gSale === 33000 && u5.kpi.pendSale === 21000 && d5 && d5.kpi && u5.kpi.gSale === d5.kpi.gSale && u5.kpi.pendSale === d5.kpi.pendSale
      && u5.kpi.gross === u5.kpi.gSale - u5.kpi.cost && typeof u5.kpi.noAvgCoil === 'string' && !/元/.test(u5.kpi.noAvgCoil));
    // 2026-10-04 收口：used、board.buy/directAll/directOcc 是额度块的数，电商领导不再下发（fundStripUc）
    const money5 = !!(d5 && u5 && u5.used === undefined && u5.board.buy === undefined && u5.board.directAll === undefined && u5.board.directOcc === undefined
      && BOOT_KPI_MONEY.every(k => u5.kpi[k] === d5.kpi[k]) && newKeysOk && Object.keys(u5.rem.all).every(k => u5.rem.all[k].cost === ((d5.rem[k] && d5.rem[k].cost) || 0)));
    ok('b5', oldB !== null && noMoney(oldB) === noMoney(newB) && /"board"/.test(newB) && money5,
      '看板读的 board、rem.all、used.all、kpi：去掉钱后与 bbfdfa3 同种子逐字相同，钱逐个＝封存快照' + (noMoney(oldB) === noMoney(newB) ? '' : '（bbfdfa3：' + (noMoney(oldB) || why) + '；现在：' + noMoney(newB) + '）') + (money5 ? '' : '（钱不等于快照或 gSale/pendSale 非手算快照值 33000／21000：' + JSON.stringify(u5 && u5.kpi && { gSale: u5.kpi.gSale, pendSale: u5.kpi.pendSale }) + '）'));
  } else if (CHILD) {
    // 子进程（反证）里不再起快照：现场比与公司领导同数的精确值（b1 已覆盖 used、stock；这里补 kpi 未取整）
    seed(); as('o-bE'); const nb = await api.main({ action: 'qBoot', start: '', end: '', today: today });
    const u = nb && nb.data && nb.data.unitCost;
    // 2026-10-03 V1-3 甲②（返修 A）期望值改（口径变化）：原判「kpi 不取整、等于到今天精确数」改为 kpi 钱＝封存快照
    const d5 = snapE();
    ok('b5', u && d5 && d5.kpi && u.kpi.cost === d5.kpi.cost && u.kpi.sale === d5.kpi.sale && u.kpi.gSale === d5.kpi.gSale && u.kpi.pendSale === d5.kpi.pendSale && u.used === undefined, '看板 kpi＝封存快照、额度已用不下发（子进程；2026-10-04 收口）');
  }
  ok('b3', !(fE.missList || []).length && !fE.missDates, '缺价诊断不列（那是逐日逐规格的入库层面；2026-10-04 收口后额度块整块不出，自然不列）');

  console.log('\n③ 库存页');
  const iT = await page('bT', 'pages/inventory/index.js'), iE = await page('bE', 'pages/inventory/index.js');
  const tT = iT.data.total || {}, tE = iE.data.total || {}, cT = iT.data.cap || {}, cE = iE.data.cap || {};
  // 2026-10-03 V1-3 甲②（返修 A）期望值改（口径变化）：库存页读 qBoot.unitCostInv，在库货值、额度已用＝封存快照（千元），不再「公司领导数按千元取整」；无价、暂估批照实时同
  const docI = snapE();
  // 2026-10-04 收口期望值改：电商领导库存页额度已用不再下发（cap 无 used）；在库货值仍＝快照
  ok('i1', tT.amount && docI && num(tE.amount) === remCost(docI) && cE.used === undefined && cT.used && tE.noPrice === tT.noPrice && tE.estBatch === tT.estBatch,
    '在库货值 ' + tE.amount + '（快照 ' + (docI && remCost(docI)) + '）/' + tT.amount + '、额度已用 ' + cE.used + '（快照 ' + (docI && docI.used) + '）/' + cT.used + '、暂估批 ' + tE.estBatch + '/' + tT.estBatch);
  D.batch = null;
  D.inv = { T: { amount: tT.amount, used: cT.used, noPrice: tT.noPrice, est: tT.estBatch }, E: { amount: tE.amount, used: cE.used, noPrice: tE.noPrice, est: tE.estBatch } };
  const bats = h => [].concat.apply([], (h || []).map(x => [].concat.apply([], (x.specs || []).map(s => s.batches || []))));
  const bE_ = bats(iE.data.houses), bT_ = bats(iT.data.houses);
  D.batch = { T: bT_.map(b => b.price || '空').join('/'), E: bE_.map(b => b.price || '空').join('/') };
  ok('i2', !bE_.length && bT_.some(b => b.price !== ''),
    '批次弹层：电商领导不列批次（' + bE_.length + ' 批）；公司领导照有（' + bT_.length + ' 批）');

  console.log('\n④ 经营报告（10-04 起验 18 号新页：只取 qWeeklyReport，分公司领导只读本单位封存快照）');
  // 2026-10-04 期望改（审核退回第 5 条「旧页面结构改验新页」，不是为变绿）：旧 r1／r2 验的是页面拿 qUnitCost／qBoot 自己算采购金额、在库货值、额度已用、先进先出毛利，
  //   新页一个数都不自算，全取 qWeeklyReport。隔离判据照留并收紧：页面不另取明细接口；分公司领导拿不到公司数、请月报也只给上周封存那份、没封存就「—」不写 0；
  //   额度行只给公司领导（10-04 用户定「额度只给公司领导＋贸易分公司领导」，原 r1「电商领导额度已用＝快照」随之改为不出）
  const rT = await page('bT', 'pages/report/index.js', { kind: 'month' }), rE = await page('bE', 'pages/report/index.js', { kind: 'month' });
  const xT = rT.data, xE = rE.data, vT = xT.v || {}, vE = xE.v || {};
  const rawOf = pg => (pg._calls || []).filter(a => a !== 'qWeeklyReport' && a !== 'qTrace' && a !== 'qLossPending');   // 2026-10-16 整合：G08 报告页另取 qLossPending 只为「待我确认 N 条」角标（只回条数、服务端按岗位判，分公司／科室领导读不到），不是明细接口
  const rawE = rawOf(rE), rawT = rawOf(rT);
  D.report = { T: (vT.cards || []).map(c => c.val), E: (vE.cards || []).map(c => c.val), codeE: rE._r && rE._r.code, kindE: xE.kind };
  // 2026-11-15 问1081-45-20 改验现行口径（审核裁定，不是为变绿；每条原意换成等价且不更松的断言）：
  //   原 r1「电商领导本月＝本单位实时、四个大数有数、额度行不出」——电商分公司已撤（问1085），电商人员按访客算：报告页一个数都不给（四个大数全「—」、没有额度行、没有明细），比原先的「只给本单位」更严；
  //   「本单位实时、额度行」的原意换给仍在的贸易分公司领导（FULL_UNITS，看全部含额度）：同一批单位改成贸易分公司（asM）后，r1m 验报告页只取 qWeeklyReport、额度行出、四个大数有数且与公司领导同数。
  ok('r1', !rawE.length && !rawT.length && rE._calls.indexOf('qWeeklyReport') >= 0 && xE.fundOk === false && xT.fundOk === true
    && vT.ok && (vT.inv || []).some(x => x.k === 'fund') && !(vE.inv || []).some(x => x.k === 'fund')
    && !(vE.ok) && !(rE._r && (rE._r.summary || rE._r.managers || rE._r.specs))   // 撤销单位的人：没有任何数下发
    && !(rE._r && rE._r.detail && rE._r.detail.fundDetail) && !JSON.stringify(rE._r || {}).match(/fundUsedFen|fundLimitFen/)   // 额度占用明细、额度金额仍一概不下发
    && (vE.cards || []).length === 4 && vE.cards.every(c => c.val === '—') && !vE.specs && !vE.managers && !(vE.inv || []).length,
    '报告页只取 qWeeklyReport（另取了：电商领导 ' + (rawE.join('、') || '无') + '，公司领导 ' + (rawT.join('、') || '无') + '）；撤销单位的电商领导请月报：四个大数 ' + (vE.cards || []).map(c => c.val).join('／') + '、无明细、无额度行；额度行 公司领导 ' + (vT.inv || []).some(x => x.k === 'fund') + '、电商领导 ' + (vE.inv || []).some(x => x.k === 'fund'));
  const rMT = await page('bT', 'pages/report/index.js', { kind: 'month' }, { pre: asM }), rM = await page('bM', 'pages/report/index.js', { kind: 'month' }, { pre: asM });
  const vMT = rMT.data.v || {}, vM = rM.data.v || {}, rawM = rawOf(rM);
  D.reportM = { T: (vMT.cards || []).map(c => c.val), M: (vM.cards || []).map(c => c.val) };
  ok('r1m', !rawM.length && rM._calls.indexOf('qWeeklyReport') >= 0 && rM.data.fundOk === true && vM.ok && (vM.inv || []).some(x => x.k === 'fund')
    && (vM.cards || []).length === 4 && vM.cards.every(c => c.val !== '—') && JSON.stringify(vM.cards.map(c => c.val)) === JSON.stringify((vMT.cards || []).map(c => c.val)),
    '贸易分公司领导看全部：报告页只取 qWeeklyReport（另取了 ' + (rawM.join('、') || '无') + '）、额度行 ' + (vM.inv || []).some(x => x.k === 'fund') + '、四个大数 ' + (vM.cards || []).map(c => c.val).join('／') + '，与公司领导 ' + (vMT.cards || []).map(c => c.val).join('／') + ' 同数');
  const rEl = await page('bE', 'pages/report/index.js', { kind: 'lastWeek' });
  // 2026-11-15 问1081-45-20：原 r1b「电商领导请上周：没封存就『—』不写 0（WEEK_NOT_SEALED）」——撤销单位的人连「没封存」这句也不给（访客，服务端不回报告），页面四格全「—」，没有明细；比原先更严。
  //   贸易分公司领导请上周：看全部，没封存时与公司领导同口径（四格要么同数要么同样「—」，不写 0），见 r1bm。
  ok('r1b', !rEl.data.v.ok && !(rEl._r && rEl._r.summary) && (rEl.data.v.cards || []).length === 4 && rEl.data.v.cards.every(c => c.val === '—') && !rEl.data.v.specs && !rEl.data.v.managers && !rEl.data.v.inv,
    '撤销单位的电商领导请上周：四格全「—」、无明细、不写 0（' + (rEl._r && rEl._r.code) + '）');
  const rElT = await page('bT', 'pages/report/index.js', { kind: 'lastWeek' }, { pre: asM }), rElM = await page('bM', 'pages/report/index.js', { kind: 'lastWeek' }, { pre: asM });
  ok('r1bm', JSON.stringify((rElM.data.v.cards || []).map(c => c.val)) === JSON.stringify((rElT.data.v.cards || []).map(c => c.val)) && (rElM.data.v.cards || []).length === 4 && !(rElM.data.v.cards || []).some(c => c.val === '0' || c.val === '0.000') && ((rElM._r && rElM._r.code) || '') === ((rElT._r && rElT._r.code) || ''),
    '贸易分公司领导请上周：与公司领导同口径（' + ((rElM._r && rElM._r.code) || '已封存') + '／' + ((rElT._r && rElT._r.code) || '已封存') + '），四格 ' + (rElM.data.v.cards || []).map(c => c.val).join('／') + '，没封存不写 0');
  // 2026-10-03 待办 1.7 清单 187 补二 C5 起的手算照留：本月电商出库只有今天两笔——Φ16 10 吨分到最老一层 inP（P 日 3999）＝39990，Φ18 10 吨分到 in3（结算 3300）＝33000；收入 80000 → 毛利 7010
  //   10-04：服务端 qWeeklyReport 先进先出（分）不取整，电商业务那行毛利必须正好 7010 元；电商领导那份没封存，只能「—」
  const expF = 80000 - (10 * 3999 + 10 * 3300);
  const mgE = ((rT._r && rT._r.managers) || []).filter(m => m.managerRef === 'sE')[0], mgRow = (vT.managers || []).filter(m => m.key === 'sE')[0];
  // 2026-11-15 问1081-45-20：原 r2 后半「电商领导本单位毛利 7,010.00、只含本单位的经理」——撤销单位的人不给任何数（四格「—」、没有经理行），公司领导看电商业务毛利 7010 照验；
  //   本单位毛利的原意换给贸易分公司领导：贸易分公司看全部（问1085），经理行与公司领导逐行同数、电商业务那行毛利同数（r2m）。
  ok('r2', Math.abs(expF - 7010) < 0.01 && mgE && mgE.grossFen === expF * 100 && mgRow && mgRow.gross === '7,010.00' && (vE.cards || []).length === 4 && vE.cards.every(c => c.val === '—') && !(vE.managers || []).length,   // 问094-6-13／8-08 的「本单位实时」换给 r2m；撤销单位无数
    '电商业务毛利（公司领导看）' + (mgRow && mgRow.gross) + ' 元（先进先出手算 ' + expF + '）；撤销单位的电商领导 四格「' + (vE.cards || []).map(c => c.val).join('／') + '」、经理行 ' + (vE.managers || []).length + ' 行');
  const mgM = (vM.managers || []).filter(m => m.key === 'sE')[0], mgMT = (vMT.managers || []).filter(m => m.key === 'sE')[0];
  ok('r2m', mgM && mgMT && mgM.gross === mgMT.gross && JSON.stringify((vM.managers || []).map(m => [m.key, m.gross])) === JSON.stringify((vMT.managers || []).map(m => [m.key, m.gross])) && (vM.cards || [])[0] && (vM.cards || [])[0].val === (vMT.cards || [])[0].val,
    '贸易分公司领导看全部：电商业务那行毛利 ' + (mgM && mgM.gross) + '（公司领导看同一行 ' + (mgMT && mgMT.gross) + '）、经理行与公司领导逐行同数（' + (vM.managers || []).length + ' 行）、首格 ' + ((vM.cards || [])[0] || {}).val);

  console.log('\n⑤ 预付额度页');
  const cTp = await page('bT', 'pages/climit/index.js'), cEp = await page('bE', 'pages/climit/index.js');
  // 2026-10-03 V1-3 甲① 期望值改（口径变化）：电商领导额度页已用＝封存快照已用（截至周日），分批只列周日前登记的批（快照 fb）；公司领导照实时
  const fbN = ((ucS.fb || {}).batches || []).length;
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：电商领导额度页无权限、不出已用和分批；公司领导照常
  ok('c1', cTp.data.usedText && cEp.data.error === '无权限' && !cEp.data.usedText && !(cEp.data.batches || []).length,
    '电商领导额度页「' + cEp.data.error + '」已用「' + (cEp.data.usedText || '') + '」分批 ' + (cEp.data.batches || []).length + '（快照 ' + fbN + '）；公司领导已用 ' + cTp.data.usedText);
  D.climit = { T: { used: cTp.data.usedText, fb: cTp.data.fbUsed, ledger: (cTp.data.ledger || []).length }, E: { used: cEp.data.usedText, fb: cEp.data.fbUsed, ledger: (cEp.data.ledger || []).length } };
  ok('c2', (cTp.data.ledger || []).length > 0 && !(cEp.data.ledger || []).length, '逐笔流水：公司领导 ' + (cTp.data.ledger || []).length + ' 条，电商领导 0 条');

  console.log('\n⑥ 当日进货、出库定价、指导价缺价提示');
  const dT = await page('bT', 'pages/dayin/index.js', { date: m1 }), dE = await page('bE', 'pages/dayin/index.js', { date: m1 }), dE0 = await page('bE', 'pages/dayin/index.js', { date: m1 }, { noMe: true });
  ok('d1', !dT.data.noPerm && (dT.data.orders || []).length && dE.data.noPerm === true && !(dE.data.orders || []).length && dE0.data.noPerm === true && !(dE0.data.orders || []).length,
    '当日进货：公司领导看得到，电商领导进不去（冷启动没身份时靠 _trim 兜底也进不去）');
  const pE = await page('bE', 'pages/profit/index.js'), pE0 = await page('bE', 'pages/profit/index.js', null, { noMe: true }), pT = await page('bT', 'pages/profit/index.js');
  ok('p1', pE.data.error === '无权限' && pE0.data.error === '无权限' && pT.data.error !== '无权限', '出库定价：电商领导「无权限」（含冷启动），公司领导照进');
  const prE = await page('bE', 'pages/prices/index.js');
  if (typeof prE.checkPending === 'function') { prE.checkPending(); await prE._waitIdle(); }
  ok('q1', !(prE.data.pending || []).some(x => x.date === m1), '指导价页：不拿裁过的入库单报「缺当日指导价」');

  // 2026-10-02 待办 1.7 补丁乙（审核 10-02）：qLedger 对分公司领导不拒（只回吨），台账货值改用服务端汇总
  const led = async who => { const p = await page(who, 'pages/list/index.js'); p.setData({ view: 'ledger' }); p.loadLedger(); await p._waitIdle();
    return { sum: p.data.sumAmount, end: p.data.sumEnd, err: p.data.lError, noP: p.data.ledgerNoPrice, rows: (p.data.ledger || []).map(r => r.sshort + ':' + r.end + '/' + (r.unit || '空') + '/' + (r.amt || '空') + (r.est ? '估' : '')).join(' ') }; };
  const lT = await led('bT'), lE = await led('bE');
  D.ledger = { T: lT, E: lE };
  const lr = x => x.rows.split(' ').map(r => r.split('/')[0]).join(' ');   // 越E：台账逐行比规格和结存吨，合计货值比取整
  // 2026-10-03 待办 1.7 清单 187 补二 C5：恢复逐行比——各规格货值电商领导是千元整数倍、和公司领导差不过 500；缺价、空行两边一样（均价由取整后的货值 ÷ 吨算，不另比）
  const lAmt = x => x.rows.split(' ').filter(Boolean).map(r => { const a = r.split('/')[2]; return a === '空' ? null : num(a.replace(/估$/, '')); });
  const lAE = lAmt(lE), lAT = lAmt(lT);
  const lRow = lAE.length === lAT.length && lAE.every((e, i) => (e === null) === (lAT[i] === null) && (e === null || (Math.abs(e - lAT[i]) <= 500.01 && Math.abs(Math.round(e / 1000) * 1000 - e) < 0.01)));
  // 2026-10-03 V1-3 甲① 期望值改（口径变化）：台账期末不是封存周日 → 电商领导各规格货值空、合计 0（页面 sumAmount>0 才显示，不出数）；结存吨逐行照与公司领导同
  void lRow;
  ok('l1', !lE.err && Number(lE.sum) === 0 && lr(lE) === lr(lT) && lAE.every(e => e === null) && lAT.some(x => x > 0) && Number(lT.sum) > 0,
    '库存台账：电商领导结存吨逐行与公司领导同、货值不出（' + lE.sum + ' / ' + lT.sum + '）');
  // 问1081-45-19：集采／本部领导看自己单位的台账，本单位没单据时台账行为空——页面不报错不崩（原 d490 的 lAmt 对空行串崩在 undefined.replace，是演练夹具侧，源码 qLedger 空台账行正常）；
  //   对照：贸易分公司领导看全部，行非空——证明这里的「行为空」断言真能红（用 bM 作正向对照）
  const ledOf = async (who) => { const p = await page(who, 'pages/list/index.js', {}, { pre: asM }); p.setData({ view: 'ledger' }); p.loadLedger(); await p._waitIdle(); return { err: p.data.lError, n: (p.data.ledger || []).length, sum: Number(p.data.sumAmount) }; };
  const lC = await ledOf('bC'), lMg = await ledOf('bM');
  ok('l1c', !lC.err && lC.n === 0 && lC.sum === 0 && !lMg.err && lMg.n > 0,
    '集采领导台账：本单位无单据行为空且不报错（' + (lC.err || '无错') + '／' + lC.n + ' 行／货值 ' + lC.sum + '）；对照贸易分公司领导 ' + lMg.n + ' 行（非空，断言能红）');
  console.log('\n⑧ 隔离审查越1～越5、疑2、疑3（P=' + P + '，X=' + X + '，Y=' + Y + '）');
  ok('s0', X && Y && !okPt(P) && !okPt(X), '演练日期取到了');
  const days = []; for (let i = 40; i >= 0; i--) days.push(sh(today, -i));
  const G = { dates: {}, wins: {}, keys: [], winKeys: [], usedKeys: [], avg16: {}, avgK: [], costK: [], amtW: [] };
  for (let i = 0; i < days.length; i += 8) {
    seed(); const part = days.slice(i, i + 8);
    const r = await callAs('bE')('qUnitCost', { dates: part, wins: part.map(d => [d, d]) }).catch(() => ({}));
    const sn = r.snap || {}, sd = sn.dates || {}, sw = sn.wins || {};
    part.forEach(d => { G.dates[d] = sd[d] || (r.avg && r.avg[d] ? d : ''); G.wins[d] = sw[d + '|' + d] || ((r.win && r.win[d + '|' + d]) ? d + '|' + d : ''); G.avg16[d] = r.avg && r.avg[G.dates[d]] ? r.avg[G.dates[d]]['Φ16×9000'] : null; });
    G.keys.push(...Object.keys(r.avg || {}), ...Object.keys(r.rem || {}).filter(k => k !== 'all'), ...Object.keys(r.bal || {}));
    G.winKeys.push(...Object.keys(r.win || {})); G.usedKeys.push(...Object.keys(r.used || {}));
    G.avgK.push(...Object.keys(r.avg || {})); G.amtW.push(...Object.keys(r.win || {}).filter(k => r.win[k] && r.win[k].inAmt !== null));
    G.costK.push(...Object.keys(r.rem || {}).filter(k => Object.keys(r.rem[k] || {}).some(s => (r.rem[k][s] || {}).cost !== null)));
  }
  const cap = d => d > today ? today : d;
  const natW = k => { const [a, b] = String(k).split('|'); return !!a && ((dow(a) === 1 && b === sh(a, 6)) || (a === a.slice(0, 8) + '01' && b === mEnd(a))) && okPt(sh(a, -1)) && okPt(cap(b)); };
  const wkOf = d => { const mo = sh(d, -((dow(d) + 6) % 7)); return mo + '|' + sh(mo, 6); };
  const wkOk = d => natW(wkOf(d));
  // 2026-10-03 V1-3 甲① 期望值改（口径变化）：封存周日本身指回封存快照（serve 把吸附表的周日那天指回周日），周日不一定是合规时点
  const badD = days.filter(d => !(d === SUN && G.dates[d] === SUN) && (!G.dates[d] || !okPt(G.dates[d]) || !(G.dates[d] >= d || G.dates[d] === today)));
  const badW = days.filter(d => wkOk(d) ? G.wins[d] !== wkOf(d) : !!G.wins[d]);
  const ks = Array.from(new Set(G.keys)).filter(k => k !== today && k !== SUN).sort(), near = ks.filter((k, i) => i && dd(ks[i - 1], k) < 7).map(k => ks[ks.indexOf(k) - 1] + '/' + k);
  const refused = days.filter(d => !G.wins[d]).length;
  // 2026-10-03 V1-3 甲① 判据改（口径变化）：封存周日 / 封存周总是附带下发（可能离月末不满 7 天，不在吸附族里），从吸附判据里剔出；
  //   另加：带金额的只有封存那一点——均价键只有周日、成本非空的结存键只有周日、采购金额非空的窗口只有封存周
  const amtBad = [].concat(G.avgK.filter(k => k !== SUN), G.costK.filter(k => k !== SUN), G.amtW.filter(k => k !== WK));
  ok('s1', !badD.length && !badW.length && G.keys.every(k => k === SUN || okPt(k)) && !near.length && G.winKeys.length && G.winKeys.every(k => k === WK || natW(k)) && SUN && !amtBad.length,
    '挨天要 41 天：时点都吸到一族合规点（不合规 ' + (badD.slice(0, 3).join('、') || '无') + '；今天以外相距不满 7 天的 ' + (near.slice(0, 3).join('、') || '无') + '），单日区间只给起止都合规的整周、不合规的不给（错 ' + (badW.slice(0, 3).join('、') || '无') + '；不给 ' + refused + ' 天；封存点以外带金额的 ' + (Array.from(new Set(amtBad)).slice(0, 3).join('、') || '无') + '）');
  const raw0 = (seed(), S.orders.map(o => JSON.parse(JSON.stringify(o)))), rp0 = PRICE.expandPrices(S.prices);
  const tP = KPI.avgAsOf(raw0, rp0, P)['Φ16×9000'], tX = KPI.avgAsOf(raw0, rp0, X)['Φ16×9000'];
  // 2026-10-03 V1-3 甲① 期望值改（口径变化）：P、X 不是封存周日，均价不给（null）；判据只留「两天一样、公司真均价不一样」，「封存点以外不给均价」由 s1 管
  ok('s2', G.avg16[P] === G.avg16[X] && Math.abs(tP - tX) > 1,
    '挨天走 P→X：电商领导拿到的 Φ16 均价 ' + G.avg16[P] + ' → ' + G.avg16[X] + '（公司真均价 ' + (tP || 0).toFixed(2) + ' → ' + (tX || 0).toFixed(2) + '）');
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：电商领导 qUnitCost 一律不带额度已用
  ok('n1', !G.usedKeys.length, '额度已用不回（键 ' + Array.from(new Set(G.usedKeys)).join('、') + '）');
  // 2026-10-02 待办 1.7 疑2：裁过的单 _id 每次请求都换（z1 专测），这里比内容先把它去掉
  const qd = async d => { seed(); return JSON.stringify((await callAs('bE')('qOrders', { modeIn: ['in'], dateFrom: d, dateTo: d })).map(o => o._trim ? Object.assign({}, o, { _id: '' }) : o)); };
  const qP = await qd(P), qX = await qd(X);
  ok('q2', qP === qX && JSON.parse(qP).length >= 2, 'qOrders 单日查 P、X 回的一样（' + JSON.parse(qP).length + ' / ' + JSON.parse(qX).length + ' 行）');
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：电商领导看板额度块、库存页直发占用都不出；公司领导照常
  ok('b4', fE.directAll === undefined && fE.direct === undefined && fT.directAll === '4.960' && cE.direct === undefined && cT.direct !== undefined,
    '直发金额：电商领导 ' + fE.directAll + ' 万（只本单位 2.800）、未回款 ' + fE.direct + '；公司领导 ' + fT.directAll + '；库存页直发占用 ' + cE.direct + ' / ' + cT.direct);
  // 2026-10-03 V1-3 甲①：种子两批都在封存周日之后，快照里 0 批、M5 成了空测；这里补一批周日前登记的，让分批形状在快照出口上可证
  seed(); S.millstock[0].fundBatches.unshift({ id: 'FB0', date: sh(SUN, -3), amount: 300000, note: '周前一批', byName: '合成' });
  const fbWant = S.millstock[0].fundBatches.filter(b => b.date <= SUN).length;
  const ucF = await callAs('bE')('qUnitCost', { fb: true });
  const fbK = ((ucF.fb || {}).batches || []).map(b => Object.keys(b).sort().join(','));
  // 2026-10-02 待办 1.7 越5（清单 187）：getConfig、qBoot.config 两个口子同样只带 id、date、amount
  seed(); const cfE = await callAs('bE')('getConfig', {}); seed(); as('o-bE'); const btE = await api.main({ action: 'qBoot', start: '', end: '', today: today });
  seed(); const cfT = await callAs('bT')('getConfig', {});
  const cfK = [].concat((cfE.fundBatches || []), (((btE.data || {}).config || {}).fundBatches || [])).map(b => Object.keys(b).sort().join(','));
  D.cfK = cfK;
  // 2026-10-03 V1-3 甲① 期望值改（口径变化）：qUnitCost.fb 取封存快照，只含周日前登记的批（种子两批都是本月 1 日登记，周日在那之前就 0 批）
  // 2026-10-03 V1-3 甲②（返修 A）期望值改（口径变化）：qBoot.config 对分公司领导不再带分批（看板不显示分批块，分批在额度页按快照看）→ cfK 只剩 getConfig 那 2 批
  const btFb = ((btE.data || {}).config || {}).fundBatches;
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：电商领导 qUnitCost 不带 fb、getConfig 回空批且无 fundLimit、qBoot.config 空批；公司领导照带备注
  ok('f1', fbWant >= 1 && !ucF.fb && !fbK.length && !cfK.length && cfE.fundLimit === undefined && cfE.canSeeBatch === false && Array.isArray(btFb) && btFb.length === 0 && (cfT.fundBatches || []).some(b => b.note) && !(cEp.data.batches || []).length && (cTp.data.batches || []).some(b => b.note),
    '分批 ' + fbK.length + '/' + fbWant + ' 批只带 ' + (fbK[0] || '空') + '；getConfig、qBoot.config 只带 ' + (cfK.join(' / ') || '空') + '；额度页电商领导分批无备注、经办人、用完日');
  seed(); const ins = await callAs('bE')('qOrders', { modeIn: ['in'] });
  const ids = ['in1', 'in2', 'in3', 'in4', 'inP', 'inX'], skey = o => (o.items && o.items[0] ? o.items[0].spec : '') + '|' + o.totalWeight;
  const sorted = ins.map(skey).join(';') === ins.map(skey).slice().sort().join(';');
  ok('t1', ins.length === 6 && ins.every(o => o._trim && !('date' in o) && /^t_[0-9a-f]{20}$/.test(o._id) && ids.indexOf(o._id) < 0) && sorted,
    '裁过的入库单 ' + ins.length + ' 张：无日期、_id 不透明、按规格吨排（' + ins.map(o => ('date' in o ? '有日期' : '') + o._id.slice(0, 6)).join(' ') + '）');
  seed(); const ucH = await callAs('bE')('qUnitCost', { hold: true });
  const hT = PRICE.holdDaysOf(raw0);
  // 2026-10-02 待办 1.7 越4（清单 187）：只给分档，对公司领导天数分档后比；档名只能是那四个
  ok('h1', ucH.hold && Object.keys(hT).length && JSON.stringify(ucH.hold) === JSON.stringify(PLPL.holdBands(hT)) && Object.keys(ucH.hold).every(k => ['≤7', '8～30', '31～60', '>60'].indexOf(ucH.hold[k]) >= 0),
    '审批卡库龄服务端只给分档，与公司领导天数分档后同 ' + JSON.stringify(ucH.hold) + '（公司领导 ' + JSON.stringify(hT) + '）');
  rE.setKind('custom'); const kE0 = rE.data.kind; rT.setKind('custom'); const kT0 = rT.data.kind;
  ok('r3', rE.data.scopeTag && kE0 === 'week' && kT0 === 'custom', '报告页自定义：电商领导点了仍是 ' + kE0 + '，公司领导 ' + kT0);
  // 2026-10-03 待办 1.7 清单 187 补二（审核 190 核后意见：snap190 首跑 0 行偶发红）：重新播种后单开一页，
  //   轮询到「裁过的行」出现或 10 秒超时再断言，不用固定延时；超时就照实红
  seed(); const sE2 = await page('bE', 'pages/stock/index.js');
  const trimOf = () => (sE2.data.recent || []).filter(r => r.trim);
  for (const t0k = Date.now(); !trimOf().length && Date.now() - t0k < 10000;) await sleep(50);
  const trimRec = trimOf();
  ok('k1', trimRec.length && trimRec.every(r => r.date === '' && !r.hasCal), '看板最近单据：裁过的 ' + trimRec.length + ' 行不出日期');
  // 2026-10-04 审核派（补 d490 旧缺口）：电商领导 qBoot.recent 里天津出库单 oT、直发单 dT 要被 otherUnitMin 裁掉——
  //   不许有售价、金额、明细单价、客户名、业务员；字段只能是 otherUnitMin 白名单。oT、dT 的 createTime 比其他单晚 1ms，稳定排进最近 5 单
  seed(); const bootK2 = await callAs('bE')('qBoot', { start: '', end: '', today: today });
  const rcE = (bootK2.stock || {}).recent || [], oth = rcE.filter(r => r._id === 'oT' || r._id === 'dT');
  const OTH_KEYS = ['_id', '_other', 'mode', 'date', 'voided', 'code', 'truck', 'exported', 'wxStatus', 'createTime', 'totalWeight', 'totalPieces', 'items'];
  const OTH_IT = ['spec', 'grade', 'weight', 'pieces', 'truck'], BAN = ['salePrice', 'saleAmount', 'customerName', 'salesOpenid', 'party', 'orgUnit', 'payStatus'];
  const othBad = oth.filter(r => Object.keys(r).some(k => OTH_KEYS.indexOf(k) < 0) || (r.items || []).some(it => Object.keys(it).some(k => OTH_IT.indexOf(k) < 0)) || r._other !== true || r.code !== '' || BAN.some(k => k in r || JSON.stringify(r).indexOf('"' + k + '"') >= 0));
  ok('k2', oth.length === 2 && !othBad.length, '电商领导最近单据：天津出库单、直发单 ' + oth.length + ' 条都在，只剩白名单字段（不合格 ' + othBad.length + ' 条' + (othBad.length ? '；越界键 ' + othBad.map(r => Object.keys(r).filter(k => OTH_KEYS.indexOf(k) < 0).concat(BAN.filter(k => k in r)).concat(r.code !== '' ? ['code'] : [])).join('|') : '') + '）');
  const dTY = await page('bT', 'pages/dayin/index.js', { date: Y }), dEY = await page('bE', 'pages/dayin/index.js', { date: Y }, { noMe: true });
  ok('d2', (dTY.data.orders || []).length && dEY.data.noPerm === true && !(dEY.data.orders || []).length,
    '当日进货冷启动：那天只有直发（公司领导看到 ' + (dTY.data.orders || []).length + ' 张），电商领导没身份时也等身份、关门');
  seed();
  process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
  require('module').Module._initPaths();
  const asst = require(path.join(ROOTP, 'cloudfunctions/ai/assistant.js'));
  const aenv = { orders: async () => S.orders, prices: async () => PRICE.expandPrices(S.prices), ownOrders: async () => S.orders.filter(o => o.mode !== 'in' && o.orgUnit === E), asOf: () => '' };
  const meE = Object.assign({}, U.bE), walk = [];
  for (let d = P; d <= today; d = sh(d, 1)) { const r = await asst.answer(meE, 'margin', { groupBy: 'spec', from: P, to: d }, today, aenv); walk.push({ d: d, t: r && r.text }); }
  const flip = walk.filter((w, i) => i && !okPt(w.d) && !okPt(walk[i - 1].d) && w.t !== walk[i - 1].t);
  // 2026-10-02 待办 1.7 越2（清单 187）：getMargin、getMyProfit、getBizSummary 三组，起止都挨天走单日（41 天）——相邻两天都不是能取的时点时，整份回答（字和表）必须一样
  const AIG = [['margin', d => ({ groupBy: 'spec', from: d, to: d })], ['myProfit', d => ({ period: 'custom', start: d, end: d })], ['bizSummary', d => ({ period: 'custom', start: d, end: d })]];
  const aiFlip = {}, aiTxt = {};
  for (const [it, ar] of AIG) {
    const wk = [];
    for (const d of days) { seed(); const r = await asst.answer(meE, it, ar(d), today, aenv).catch(e => ({ text: 'ERR ' + e.message })); wk.push({ d: d, j: JSON.stringify(r || {}), t: (r && r.text) || '' }); }
    aiFlip[it] = wk.filter((w, i) => i && !okPt(w.d) && !okPt(wk[i - 1].d) && w.j !== wk[i - 1].j).map(w => w.d);
    aiTxt[it] = (wk.find(w => /ERR/.test(w.t)) || wk[0]).t;
  }
  D.aiFlip = aiFlip;
  ok('a1', walk.length > 1 && walk[0].t === walk[1].t && /毛利/.test(walk[0].t || '') && !flip.length && AIG.every(([it]) => !aiFlip[it].length && !/^ERR/.test(aiTxt[it])),
    'AI 毛利截止日挨天走 ' + walk.length + ' 天：两天都不合规时答案不变（变了 ' + (flip.map(w => w.d).join('、') || '无') + '）；P→X「' + String(walk[0].t).slice(0, 40) + '」；单日挨天 41 天 '
    + AIG.map(([it]) => it + ' 变了 ' + (aiFlip[it].slice(0, 3).join('、') || '无')).join('，') + '；利润「' + String(aiTxt.myProfit).slice(0, 30) + '」');

  console.log('\n⑨ 清单 187（越3、疑1～疑3、A1～A3、qPlanDoc）');
  // 越3：qLedger 单日挨天查——相邻两天都不是能取的时点时回的一样；P、X 单日回的一样（公司领导不一样，说明这两天真有差）
  const lg = async (who, d) => { seed(); return JSON.stringify(await callAs(who)('qLedger', { start: d, end: d })); };
  const lw = []; for (const d of days) lw.push({ d: d, j: await lg('bE', d) });
  const lFlip = lw.filter((w, i) => i && !okPt(w.d) && !okPt(lw[i - 1].d) && w.j !== lw[i - 1].j).map(w => w.d);
  const lTP = await lg('bT', P), lTX = await lg('bT', X), lEP = lw.find(w => w.d === P), lEX = lw.find(w => w.d === X);
  ok('l2', !lFlip.length && lEP && lEX && lEP.j === lEX.j && lTP !== lTX, 'qLedger 单日挨天 41 天：两天都不合规时回的一样（变了 ' + (lFlip.slice(0, 3).join('、') || '无') + '）；P、X 电商领导一样、公司领导不一样');
  // 疑1：采购合计只算本单位入库（入库单归公司领导，没有）＋本单位直发（dE 8 吨 × 3500）
  // 2026-10-03 V1-3 甲①：qUnitCost 不再回 board，采购合计改从看板那份（qBoot.unitCost，看板不动）核
  seed(); as('o-bE'); const btB = await api.main({ action: 'qBoot', start: '', end: '', today: today }); const ucB = ((btB.data || {}).unitCost) || {};
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：电商领导看板 unitCost 去掉 board.buy（额度块的采购合计）
  ok('y1', ucB.board === undefined || ucB.board.buy === undefined, '采购合计：电商领导 ' + (ucB.board || {}).buy + '（只本单位直发 28000）');
  // 疑2：裁过的单 _id 换一次请求就变、同一次不重；dataVer 不变
  const q1a = async () => { seed(); return callAs('bE')('qOrders', { modeIn: ['in'], withMeta: true }); };
  const za = await q1a(), zb = await q1a();
  const ia = (za.list || []).filter(o => o._trim).map(o => o._id), ib = (zb.list || []).filter(o => o._trim).map(o => o._id);
  ok('z1', ia.length === 6 && new Set(ia).size === 6 && ia.every(x => ib.indexOf(x) < 0) && za.dataVer && za.dataVer === zb.dataVer,
    '裁过的单 _id：同次 ' + new Set(ia).size + '/' + ia.length + ' 个不重，两次请求重了 ' + ia.filter(x => ib.indexOf(x) >= 0).length + ' 个；dataVer ' + za.dataVer + ' / ' + zb.dataVer);
  // 疑3：qLastIn 电商领导没有本单位入库（入库单归公司领导）→ 空；公司领导照给最近入库日
  seed(); const liE = await callAs('bE')('qLastIn', {}); seed(); const liT = await callAs('bT')('qLastIn', {});
  ok('y3', liE.date === '' && liT.date === m1, 'qLastIn：电商领导「' + liE.date + '」，公司领导 ' + liT.date);
  // qPlanDoc：分公司领导能批计划，审批块盈亏里的库龄只写分档
  const plan = () => { const rows = [{ cat: '螺纹钢', spec: 'Φ16×9000', pieces: 4, weight: 10, quotePrice: 4300 }];
    S.plans = [{ _id: 'pl1', schemeCode: 'FA-pl1', status: 'pending', _openid: 'o-g', salesOpenid: 'o-sE', salesManager: '电商业务', orgUnit: E,
      customerName: '电商客户', projectName: '项目', address: '山西省运城市', planDate: today, delivery: 'self', payMode: 'cash',
      rows: rows, trucks: [{ truckNo: '晋A12345', driver: '司机', rows: rows }], totalWeight: 10, logs: [], createTime: new Date() }]; };
  const pdoc = async who => { seed(); plan(); as(U[who]._openid); const r = await api.main({ action: 'qPlanDoc', id: 'pl1' }); return r.ok ? r.data.plan : { err: r.msg }; };
  const pdE = await pdoc('bE'), pdT = await pdoc('bT'), plE = ((pdE.review || {}).pl) || {}, plT = ((pdT.review || {}).pl) || {};
  D.pd = { E: plE.daysText, T: plT.daysText };
  ok('g4', ['≤7', '8～30', '31～60', '>60'].indexOf(plE.daysText) >= 0 && /^\d+\.\d$/.test(String(plT.daysText || '')),
    'qPlanDoc 审批块库龄：电商领导「' + plE.daysText + '」，公司领导「' + plT.daysText + '」' + (pdE.err ? '（' + pdE.err + '）' : ''));
  // A1：审批页库龄没取到（qUnitCost 失败）→ _hold 是 null，卡上写「库龄未取到」，不按 0 天算；取到了就是分档
  const thr = (a, r) => { if (a === 'qUnitCost') throw new Error('演练：取库龄失败'); if (a === 'qPlans') (Array.isArray(r) ? r : ((r && r.list) || [])).forEach(x => { delete x.pl4; }); return r; };   // 问108-41：服务端已下发 FIFO 毛利（问108-37）的单不走兜底；本条验兜底路径，故去掉 pl4，FIFO 路径见 g1b
  const thr2 = (a, r) => { if (a === 'qUnitCost') throw new Error('演练：取库龄失败'); return r; };
  const paE0 = await page('bE', 'pages/planapprove/logic.js', null, { pre: plan, mod: thr }), paE = await page('bE', 'pages/planapprove/logic.js', null, { pre: plan });
  const cards = pg => [].concat.apply([], Object.keys(pg.data).filter(k => Array.isArray(pg.data[k])).map(k => pg.data[k])).filter(x => x && x.pl);
  const c0 = cards(paE0)[0] || {}, c1 = cards(paE)[0] || {};
  D.pa = { miss: (c0.pl || {}).missShort, has: (c0.pl || {}).has, d1: (c1.pl || {}).daysText };
  ok('g1', paE0._hold === null && c0.pl && c0.pl.has === false && c0.pl.missShort === '库龄未取到' && paE._hold && typeof paE._hold === 'object' && ['≤7', '8～30', '31～60', '>60'].indexOf((c1.pl || {}).daysText) >= 0,
    '审批卡：库龄没取到 → _hold ' + JSON.stringify(paE0._hold) + '、卡上「' + (c0.pl || {}).missShort + '」；取到了库龄写「' + (c1.pl || {}).daysText + '」');
  // g1b（问108-41 补）：库龄取不到、但服务端已带 FIFO 毛利的单，卡上照写 FIFO 毛利（不暂估、不写库龄未取到）；没带 pl4 的才走兜底
  const paF = await page('bE', 'pages/planapprove/logic.js', null, { pre: plan, mod: thr2 }); const cF = cards(paF)[0] || {};
  ok('g1b', !!(cF.pl && cF.pl.has === true && cF.pl.fifo === true), '审批卡：库龄取不到而服务端有 FIFO 毛利 → fifo ' + (cF.pl || {}).fifo + '、has ' + (cF.pl || {}).has);
  // A2：库存页分公司领导行上不挂批次入口（wxml 绑 noop），直接调 openBatch 也不弹「暂无在库批次」
  const toasts = []; const t0 = W.showToast; W.showToast = o => toasts.push(o && o.title);
  try { iE.openBatch({ currentTarget: { dataset: { h: 0, s: 0 } } }); } catch (e) { toasts.push('崩：' + e.message); }
  W.showToast = t0;
  const iwx = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/inventory/index.wxml'), 'utf8');
  ok('g2', iE.data.ucView === true && !iE.data.batchOpen && !toasts.length && /bindtap="\{\{ucView \? 'noop' : 'openBatch'\}\}"/.test(iwx) && iT.data.ucView === false,
    '库存页：电商领导 ucView ' + iE.data.ucView + '、点批次弹了 ' + (toasts.join('、') || '无') + '；公司领导 ucView ' + iT.data.ucView);
  // A3：报告服务端没给数 → 写「—」，不写 0
  // 2026-10-04 期望改（旧页面结构改验新页）：旧 g3 去掉 uc.avg／uc.win；新页只认 qWeeklyReport——没就绪（ready false，哪怕带了 summary）四个大数「—」；没给比较期 → 写「取数不完整，暂不比较」、不拆三因素，不写「较比较期 0」
  const wrMod = f => (a, r) => { if (a === 'qWeeklyReport' && r) f(r); return r; };
  const rA = await page('bT', 'pages/report/index.js', { kind: 'month' }, { mod: wrMod(r => { r.ready = false; }) }), rW = await page('bT', 'pages/report/index.js', { kind: 'month' }, { mod: wrMod(r => { r.comparison = null; }) });
  const vA = rA.data.v || {}, vW = rW.data.v || {};
  D.a3 = { A: (vA.cards || []).map(c => c.val), W: (vW.cards || []).map(c => c.cmp) };
  ok('g3', (vA.cards || []).length === 4 && vA.cards.every(c => c.val === '—') && !vA.specs && !vA.inv && !vA.managers
    && (vW.cards || []).length === 4 && vW.cards.every(c => c.cmp === '取数不完整，暂不比较') && vW.factors === null && !(vW.alerts || []).length,
    '报告：没就绪 → 四个大数「' + (vA.cards || []).map(c => c.val).join('／') + '」；没给比较期 → 「' + ((vW.cards || [])[0] || {}).cmp + '」、三因素 ' + (vW.factors === null ? '不拆' : '拆了'));
  // 周报：分公司领导请本周也只给上周封存那份（不在页面判时点）；公司领导照本周现算
  // 2026-10-04 期望改（旧页面结构改验新页）：旧 r4 验页面按本周起止合不合规决定采购金额给不给；新页时点全由服务端定
  const rEw = await page('bE', 'pages/report/index.js'), rTw = await page('bT', 'pages/report/index.js');
  const vEw = rEw.data.v || {}, vTw = rTw.data.v || {};
  // 问094-6-13：电商领导本周＝本单位实时（未封存预览），自选一律拒；公司领导照本周现算
  let rEc = null; try { rEc = await callAs('bE')('qWeeklyReport', { period: { kind: 'custom', start: '2026-10-01', end: '2026-10-03' } }); } catch (e) { rEc = { refused: String(e.message) }; }
  // 2026-11-15 问1081-45-20：原 r4 前半「电商领导本周＝本单位实时（未封存预览）」——电商分公司已撤（问1085），人员按访客：本周也没有任何数、自选一律拒（比原先更严）；
  //   「本周本单位实时、自选拒」的原意换给贸易分公司领导（r4m）：贸易分公司看全部，本周现算、自选区间都与公司领导同口径。
  ok('r4', rEw.data.kind === 'week' && !rawOf(rEw).length && !vEw.ok && !(rEw._r && rEw._r.summary) && (vEw.cards || []).length === 4 && vEw.cards.every(c => c.val === '—') && !(vEw.inv || []).length
    && rEc && (rEc.refused || rEc.code === 'NO_PERMISSION') && !rEc.summary
    && rTw.data.kind === 'week' && vTw.ok && rTw._r.period.kind === 'week',
    '本周：撤销单位的电商领导给 ' + rEw.data.kind + '（大数 ' + (vEw.cards || []).map(c => c.val).join('／') + '），公司领导 ' + rTw.data.kind);
  const rMw = await page('bM', 'pages/report/index.js', null, { pre: asM }), rMTw = await page('bT', 'pages/report/index.js', null, { pre: asM });
  let rMc = null; try { rMc = await (async () => { seed(); asM(); return callAs('bM')('qWeeklyReport', { period: { kind: 'custom', start: '2026-10-01', end: '2026-10-03' } }); })(); } catch (e) { rMc = { refused: String(e.message) }; }
  let rMcT = null; try { seed(); asM(); rMcT = await callAs('bT')('qWeeklyReport', { period: { kind: 'custom', start: '2026-10-01', end: '2026-10-03' } }); } catch (e) { rMcT = { refused: String(e.message) }; }
  const vMw = rMw.data.v || {}, vMTw = rMTw.data.v || {};
  ok('r4m', rMw.data.kind === 'week' && rMw._r && rMw._r.period && rMw._r.period.kind === 'week' && !rawOf(rMw).length && vMw.ok && (vMw.inv || []).some(x => x.k === 'fund')
    && JSON.stringify((vMw.cards || []).map(c => c.val)) === JSON.stringify((vMTw.cards || []).map(c => c.val)) && rMcT && rMc && !rMc.refused && !!rMc.summary === !!rMcT.summary && !!rMcT.summary,   // 贸易分公司看全部，自选区间与公司领导一样给
    '本周：贸易分公司领导给 ' + rMw.data.kind + '（大数 ' + (vMw.cards || []).map(c => c.val).join('／') + '）与公司领导同数，自选区间 ' + (rMc && rMc.refused ? '拒' : '同公司领导给'));
  console.log('\n⑩ 清单 187 补（越A～越E、违1、违2、同类收紧 1～9）');
  // 越A、收紧 2：qStock 对分公司/科室领导在库走势只在能取的时点出点、不带每天进货吨；月进出的入库并成一行不带车牌
  const qs = async who => { seed(); return callAs(who)('qStock', { start: sh(today, -40), end: today }); };
  const qsE = await qs('bE'), qsT = await qs('bT');
  const trE = qsE.trend || [], inRows = (qsE.monAgg || []).filter(r => r && r._id && r._id.mode === 'in');
  D.qs = { E: trE.map(x => x.date).join(','), T: (qsT.trend || []).length, inRows: inRows.length };
  ok('x1', trE.length && trE.every(x => okPt(x.date) && !('inW' in x)) && inRows.length <= 1 && inRows.every(r => r._id.truck === '') && (qsT.trend || []).some(x => 'inW' in x),
    '越A：qStock 在库走势电商领导 ' + trE.length + ' 个点都在能取的时点、不带 inW；月进出入库并成 ' + inRows.length + ' 行；公司领导照逐日带 inW');
  // 越B：财务对账表（带 FIFO 逐批进价）分公司/科室领导一律拒；公司领导照导；销售结算单照导（只拒这一张）
  const EXF = load(path.relative(ROOTP, path.join(ROOTP, 'cloudfunctions/export/index.js')));
  const exAs = async (who, type) => { seed(); S.orders.forEach(o => { if (o._id === 'oE') o.saleSettleStatus = 'settled'; }); as(U[who]._openid); return EXF.main({ type: type, orderId: 'oE' }); };
  const xfE = await exAs('bE', 'finrecon'), xfT = await exAs('bT', 'finrecon'), xsE = await exAs('bE', 'salebill');
  const mailSrc = fs.readFileSync(path.join(ROOTP, 'cloudfunctions/dailyExportMail/exportCore.js'), 'utf8');
  ok('x2', !xfE.ok && xfT.ok && xsE.ok && /type === 'finrecon' && _role === 'boss' && !require\('\.\/orgunits\.js'\)\.isFullUnit\(_u\.data\[0\]\.orgUnit\)/.test(mailSrc),   // 2026-10-03 审核 1640 甲 口径：邮件镜像改认 isFullUnit（原手写 String(orgUnit) 比对），正则随之换，不是为变绿
    '越B：财务对账表 电商领导「' + (xfE.msg || 'ok') + '」、公司领导 ' + (xfT.ok ? '导出' : xfT.msg) + '；电商领导销售结算单 ' + (xsE.ok ? '照导' : xsE.msg) + '；每日邮件镜像同一道拒');
  // 越C、越E：AI 库龄只给档、保本价按档中点、均价保本价取整到 10 元
  const meT = Object.assign({}, U.bT), aenvT = Object.assign({}, aenv, { ownOrders: async () => S.orders });
  seed(); const hoE = await asst.answer(meE, 'holding', {}, today, aenv); // 2026-10-03 V1-3 甲① 期望值改（口径变化）：单位领导均价只认封存周日快照——种子的 Φ16 都是本月 1 日进的，周日前没有，补一批上周一进的再封存（档、取整断言不变）
  const sealX = async () => { seed(); const mo = sh(today, -((dow(today) + 6) % 7)); S.orders.push({ _id: 'inX16', code: 'RK-X16', mode: 'in', voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: new Date(), date: sh(mo, -7), totalWeight: 10,
    items: [{ spec: 'Φ16×9000', weight: 10, settled: true, costPrice: 3157, costAmount: 31570, truck: '晋M12345' }] }); await callAs('bE')('qUnitCost', { today: today, fb: true }); as('o-bE'); };
  await sealX(); const beE = await asst.answer(meE, 'breakeven', { spec: 'Φ16×9000' }, today, aenv);
  seed(); const hoT = await asst.answer(meT, 'holding', {}, today, aenvT); seed(); const beT = await asst.answer(meT, 'breakeven', { spec: 'Φ16×9000' }, today, aenvT);
  const BN = ['≤7', '8～30', '31～60', '>60'], bk = beE.breakeven || {}, bkT = beT.breakeven || {};
  D.aiBand = { ho: (hoE.table || []).map(r => r.库龄).join(','), be: [bk.ageDays, bk.avg, bk.even], beT: [bkT.ageDays, bkT.avg, bkT.even] };
  ok('x3', (hoE.table || []).length && hoE.table.every(r => BN.indexOf(r.库龄) >= 0 && !('库龄天' in r)) && !beE.breakeven && /保本价现在给不出，不显示/.test(beE.text || '') && !/均价/.test(JSON.stringify(beE))   // 问770：单位领导不给保本价、不出均价
    && !/压库 \d+ 天/.test(beE.text || '') && typeof bkT.ageDays === 'number' && (hoT.table || []).every(r => '库龄天' in r),
    '越C：AI 库龄电商领导只给档（' + D.aiBand.ho + '），保本价不给（' + String(beE.text).slice(0, 30) + '）；公司领导照给天数 ' + bkT.ageDays);
  // 越D：AI 问哪天的结存，往后吸到能取的时点——相邻两天都不是能取的时点时答的一样；公司领导 P、X 不一样
  const stw = []; for (const d of days.filter(d => d < today)) { seed(); const r = await asst.answer(meE, 'stock', { date: d }, today, aenv); stw.push({ d: d, j: JSON.stringify(r) }); }
  const stFlip = stw.filter((w, i) => i && !okPt(w.d) && !okPt(stw[i - 1].d) && w.j !== stw[i - 1].j).map(w => w.d);
  seed(); const stTP = JSON.stringify(await asst.answer(meT, 'stock', { date: P }, today, aenvT)); seed(); const stTX = JSON.stringify(await asst.answer(meT, 'stock', { date: X }, today, aenvT));
  const stEP = stw.find(w => w.d === P), stEX = stw.find(w => w.d === X);
  ok('x4', !stFlip.length && stEP && stEX && stEP.j === stEX.j && stTP !== stTX, '越D：AI 结存挨天问 ' + stw.length + ' 天，两天都不合规时答的一样（变了 ' + (stFlip.slice(0, 3).join('、') || '无') + '）；公司领导 P、X 不一样');
  // 违1：吸附后上期和本期天数不同或重叠就不比——本月（上月同期吸到整月）不出「比上期」；挨天单日问，凡是出了比较的，两段等长不重叠
  seed(); const bzE = await asst.answer(meE, 'bizSummary', { period: 'month' }, today, aenv); seed(); const bzT = await asst.answer(meT, 'bizSummary', { period: 'month' }, today, aenvT);
  const nd_ = (a, b) => dd(a, b) + 1, cmpBad = [];
  for (const d of days) { seed(); const r = await asst.answer(meE, 'bizSummary', { period: 'custom', start: d, end: d }, today, aenv); const dt = r.data || {};
    if (dt.diff && !(nd_(dt.diff.from, dt.diff.to) === nd_(dt.from, dt.to) && (dt.diff.to < dt.from || dt.diff.from > dt.to))) cmpBad.push(d); }
  D.bz = { E: (bzE.data || {}).diff, T: !!(bzT.data || {}).diff };
  ok('x5', bzE.data && !bzE.data.diff && !bzE.data.prev && !/比上期/.test(bzE.text || '') && bzT.data && bzT.data.diff && /比上期/.test(bzT.text || '') && !cmpBad.length,
    '违1：本月电商领导不出「比上期」，公司领导照出；挨天单日出了比较却长短不一或重叠的 ' + (cmpBad.slice(0, 3).join('、') || '无'));
  // 违2／收紧 1 改验新页（2026-10-04 期望改，旧页面结构改验新页：新页没有期初、期末、进货车数）：
  //   x6 货和钱：服务端没给的格写「—」，不写 0（账面货值、额度占用）；x7 qWeeklyReport 整个没取到 → 全页「—」，不拿别的接口补
  const rB = await page('bT', 'pages/report/index.js', { kind: 'month' }, { mod: wrMod(r => { if (r.inventory) { r.inventory.bookValueFen = null; r.inventory.fundOccupancyPct = null; } }) });
  const ivB = {}; ((rB.data.v || {}).inv || []).forEach(x => { ivB[x.k] = (x.cells && x.cells[0]) ? x.cells[0].v : x.v; });   // 2026-11-15 问1081-45-20：问965 C 起「货和钱」各项是数格 cells（标签在上、数在下），首格 v 就是原来那个数；判据不变
  D.v2 = ivB;
  ok('x6', ivB.value === '—' && ivB.fund === '—' && ivB.stock && ivB.stock !== '—', '货和钱：没给货值 → 「' + ivB.value + '」、没给额度占用 → 「' + ivB.fund + '」；在库吨照出 ' + ivB.stock);
  const r0 = await page('bT', 'pages/report/index.js', { kind: 'month' }, { mod: (a, r) => (a === 'qWeeklyReport' ? null : r) });
  const v0 = r0.data.v || {};
  D.t1 = { cards: (v0.cards || []).map(c => c.val), after: (v0.after || {}).v };
  ok('x7', (v0.cards || []).length === 4 && v0.cards.every(c => c.val === '—') && (v0.after || {}).v === '—' && !v0.inv && !v0.specs && !v0.managers && !rawOf(r0).length,
    '收紧 1：qWeeklyReport 没取到 → 大数「' + (v0.cards || []).map(c => c.val).join('／') + '」、扣资金后「' + (v0.after || {}).v + '」，另取了 ' + (rawOf(r0).join('、') || '无'));
  // 收紧 3：qOrders 按结算状态筛，分公司/科室领导的入库单不认 settleIn（一张结了的入库单，筛出来还是全部入库单）
  const qSt = async who => { seed(); S.orders.forEach(o => { if (o._id === 'in1') o.settleStatus = 'settled'; }); return (await callAs(who)('qOrders', { modeIn: ['in'], settleIn: ['settled'] })).length; };
  const nSE = await qSt('bE'), nST = await qSt('bT');
  ok('x8', nSE === 6 && nST === 1, '收紧 3：按「已结」筛入库单 电商领导 ' + nSE + ' 张（全部，分不出哪张结了），公司领导 ' + nST + ' 张');
  // 收紧 4：getConfig 顶层谁改的、哪天改的对分公司/科室领导不给
  const gc = async who => { seed(); S.millstock[0].byName = '运维甲'; S.millstock[0].updateTime = new Date(Date.parse(m1 + 'T02:00:00Z')); return callAs(who)('getConfig', {}); };
  const gcE = await gc('bE'), gcT = await gc('bT');
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：电商领导 getConfig 整个拒（只回空批、canSeeBatch false），byName、updText、fundLimit 都没有
  ok('x9', gcE.byName === undefined && gcE.updText === undefined && gcE.fundLimit === undefined && gcT.byName && gcT.updText, '收紧 4：getConfig 电商领导 byName「' + gcE.byName + '」updText「' + gcE.updText + '」；公司领导「' + gcT.byName + '」「' + gcT.updText + '」');
  // 收紧 5：AI 期间吸附遇到不合规日期不抛，退本月 1 日到今天；ucPointOk 不认
  const T2 = require(path.join(ROOTP, 'cloudfunctions/ai/tools2.js'));
  const badIn = ['2026-02-30', 'abc', '', null, '2026-1-5', 20260101], t5 = [];
  for (const b of badIn) { try { const sp = T2.unitSpan(b, today, today); if (!(sp[0] === m1 && sp[1] === today)) t5.push(String(b) + '→' + sp.join('|')); if (T2.ucPointOk(b, today) !== false) t5.push(String(b) + ' 点认了'); } catch (e) { t5.push(String(b) + ' 抛 ' + e.message); } }
  ok('x10', !t5.length, '收紧 5：不合规日期 ' + badIn.length + ' 种都退本月、不抛（不对 ' + (t5.slice(0, 3).join('、') || '无') + '）');
  // 收紧 6：台账服务端回实际起止；和本月不一样时标题写实际起止（服务端吸附过）
  seed(); const lgE = await callAs('bE')('qLedger', { start: P, end: X });
  const ledMod = (a, r) => { if (a === 'qLedger' && r) { r.start = sh(m1, -14); } return r; };
  const lpE = await page('bE', 'pages/list/index.js', null, { mod: ledMod }); lpE.setData({ view: 'ledger' }); lpE.loadLedger(); await lpE._waitIdle();
  const lpT = await page('bT', 'pages/list/index.js'); lpT.setData({ view: 'ledger' }); lpT.loadLedger(); await lpT._waitIdle();
  ok('x11', lgE.start && lgE.end && (lgE.start !== P || lgE.end !== X) && /月 \d+ 日～\d+ 月/.test(lpE.data.ledRange || '') && lpT.data.ledRange === '',
    '收紧 6：qLedger 电商领导要 ' + P + '～' + X + ' 实给 ' + lgE.start + '～' + lgE.end + '；标题「' + lpE.data.ledRange + '」；公司领导不标');
  // 收紧 7 改验新页（2026-10-04 期望改）：比较期照服务端给的起止写，不在页面自推「上月同期」
  const rP = await page('bT', 'pages/report/index.js', { kind: 'month' }, { mod: wrMod(r => { if (r.period) r.period.compare = ['2026-08-01', '2026-08-31']; }) });
  const cmpP = ((rP.data.v || {}).stamps || {}).cmp;
  ok('x12', cmpP === '比较期 8-1～8-31', '收紧 7：服务端比较期给 8-1～8-31 → 页面写「' + cmpP + '」');
  // 收紧 8：看板额度块——分公司/科室领导本单位没有进出（buy、已收、未收都是 0）也不写「暂无金额数据」，已用是公司一本账
  const s8 = await page('bE', 'pages/stock/index.js', null, { pre: () => { S.orders = S.orders.filter(o => o.mode === 'in' || (o.orgUnit !== E)); } });
  for (let i = 0; i < 30 && !s8.data.fund; i++) await sleep(100);
  const f8 = s8.data.fund || {};
  // 2026-10-03 期望值改（口径变化，不是为变绿）：用户 10-03「630 放行」，stock:630 回 bbfdfa3 原行，看板不动；
  //   审核定「暂无金额数据」与已用 / 货值并存记残余进最终报告。本条改为钉住残余现状，F18 反证随之撤（锚点已不存在）
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：电商领导看板额度块不出（数据驱动，结构没动）
  ok('x13', !s8.data.fund, '收紧 8：电商领导看板额度块 ' + (s8.data.fund ? '还在' : '不出') + '（empty ' + f8.empty + '）');
  // 收紧 9：审批卡多规格分档时写最老那档（不按中点加权再分档）
  const pl9 = PLPL.calcPL({ rows: [{ spec: 'Φ16×9000', weight: 30, quotePrice: 4300 }, { spec: 'Φ18×9000', weight: 10, quotePrice: 4300 }] }, PRICE.expandPrices([{ date: '2026-09-01', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }, { diameter: 18, category: '螺纹钢', mill: 4100, price: 4100 }] }]), today, { 'Φ16×9000': '≤7', 'Φ18×9000': '>60' });
  ok('x14', pl9.has && pl9.daysText === '>60', '收紧 9：≤7 30 吨＋>60 10 吨 → 写「' + pl9.daysText + '」（中点加权是 ' + PLPL.holdBand((30 * 3.5 + 10 * 75) / 40) + '）');
  // 越E：qUnitCost 各金额取到千元、均价取到 10 元
  seed(); const ucE5 = await callAs('bE')('qUnitCost', { today: today, dates: [today], wins: [[m1, today]], kpi: true, fb: true });
  const k1ok = v => typeof v === 'number' && Math.abs(v / 1000 - Math.round(v / 1000)) < 1e-9, t10ok = v => typeof v === 'number' && Math.abs(v / 10 - Math.round(v / 10)) < 1e-9;
  const kp = ucE5.kpi || {}, fbE = ucE5.fb || {}, avE = [].concat.apply([], Object.keys(ucE5.avg || {}).map(d => Object.keys(ucE5.avg[d]).map(s => ucE5.avg[d][s])));
  const remE = [].concat.apply([], Object.keys(ucE5.rem || {}).map(d => Object.keys(ucE5.rem[d] || {}).map(s => (ucE5.rem[d][s] || {}).cost)));
  const winE = Object.keys(ucE5.win || {}).map(k => ucE5.win[k].inAmt);
  // 2026-10-03 V1-3 甲① 期望值改（口径变化）：qUnitCost 不再回 kpi；非封存点的成本、采购金额是 null（不给），只核给了的；fb 可能为空（快照里没有）
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：used、fb 不再给，给了就算错
  const e5bad = [].concat('kpi' in ucE5 ? ['kpi'] : [], 'used' in ucE5 ? ['used'] : [], avE.filter(v => !t10ok(v)).length ? ['avg'] : [],
    remE.filter(v => v !== undefined && v !== null && !k1ok(v)).length ? ['rem'] : [], winE.filter(v => v !== null && !k1ok(v)).length ? ['inAmt'] : [], 'fb' in ucE5 ? ['fb'] : []);
  D.e5 = { kpi: [kp.sale, kp.cost, kp.gross, kp.rate], used: (ucE5.used || {}).all, avg: avE, fb: [fbE.used, fbE.remain] };
  ok('x15', avE.length && remE.some(v => typeof v === 'number') && winE.some(v => typeof v === 'number') && !e5bad.length, '越E：金额取千元、均价取 10 元（不合的 ' + (e5bad.join('、') || '无') + '；均价 ' + avE.length + ' 个）');

  // 新快照复跑 rvB187pr q1：不存在的日期（2-30、9-31）不再被 Date.parse 顺延成别的时点，整条丢掉
  seed(); const ucBad = await callAs('bE')('qUnitCost', { dates: ['2026-02-30', '2026-09-31', '2026-9-1'], wins: [['2026-02-30', '2026-02-30']] });
  ok('x16', !Object.keys((ucBad.snap || {}).dates || {}).length && !Object.keys((ucBad.snap || {}).wins || {}).length, '不存在的日期丢掉（snap ' + JSON.stringify(ucBad.snap) + '）');

  // ⑪ 2026-10-03 待办 1.7 清单 187 补二 A（审核 10-03 隔离审 Y1～Y4）：分公司/科室领导 AI 金额统一出口取整到千元
  // 2026-10-03 V1-3 甲① 期望值改（口径变化）：分公司/科室领导 AI 的采购额、成本、毛利、毛利率、额度已用、压款、均价只认封存周快照——
  //   问的不是封存那一周（或没封上）一律「待周结」、字段给 null；问封存那一周（或已封）才有数，且必须和 api 快照同数（AI、报表、导出同一份）。
  //   原 Y1～Y4 在「本月」窗口上核千元，现改成：本月窗口核待周结（Y1p、Y2p、Y3p），封存周窗口核千元＋与快照同数；逐组成本、毛利、毛利率不再给（Y1a）
  console.log('\n⑪ 清单 187 补二 A：AI 金额出口（Y1～Y4）＋ V1-3 甲① 快照');
  // 审核样本：Φ22 三批 08-05 30 吨 3100、09-16 20 吨 3888、10-02 17 吨 3456；电商今天卖 12 吨 4012、m1 卖 3 吨 3977（逐组毛利不是整千）
  // V1-3 甲①：封存周（上一完整自然周）里再卖一车 5 吨 3987.3（先进先出出 08-05 那批 3100）
  const wkS = (() => { const mo = sh(today, -((dow(today) + 6) % 7)); return [sh(mo, -7), sh(mo, -1)]; })();
  const seedY = () => { seed(); const bY = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: new Date() };
    [['y1', '2026-08-05', 30, 3100], ['y2', '2026-09-16', 20, 3888], ['y3', '2026-10-02', 17, 3456]].filter(x => x[1] <= today).forEach(([id, d, w, pr]) =>
      S.orders.push(Object.assign({ _id: 'inY' + id, code: 'RK-Y' + id, mode: 'in', date: d, totalWeight: w, items: [{ spec: 'Φ22×12000', weight: w, settled: true, costPrice: pr, costAmount: w * pr, truck: '晋M12345' }] }, bY)));
    [['oY1', today, 12, 4012], ['oY2', m1, 3, 3977], ['oY3', sh(wkS[0], 2), 5, 3987.3]].forEach(([id, d, w, pr]) => S.orders.push({ _id: id, code: 'SJTH-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '电商客户', customerName: '电商客户', truck: '晋AE0Y' + id.slice(-1),
      salesOpenid: 'o-sE', orgUnit: E, totalWeight: w, exported: true, payStatus: 'paid', items: [{ spec: 'Φ22×12000', weight: w, salePrice: pr, saleAmount: w * pr, truck: '晋AE0Y' }], wenxiBills: [], logs: [], createTime: new Date() }));
    S.aidaily = [{ _id: today, day: today, aiOk: true, status: 'done', digest: '综述', bands: [], advices: [], oldest: [], market: '',
      fund: { limit: 1500000, used: 1234567.89, left: 265432.11, pct: 82.3, perDay: 12345.67, daysLeft: 21, warn: false } }];
  };
  // 封上快照（api qUnitCost 第一次调时封 v1）；回快照本身给对数
  // 封上之后把快照里的数故意挪一截（都是整千、均价整十），和实时现算对不上——证明 AI 读的是快照，不是现算（快照只读、不重算）
  const sealY = async () => { seedY(); await callAs('bE')('qUnitCost', { today: today, fb: true });
    const d = (S.uc_week_snap || []).filter(x => x && x.unit === E && x.weekFrom === wkS[0]).sort((x, y) => y.ver - x.ver)[0] || null; if (!d) return null;
    if (d.fifo) { d.fifo.cogs += 7000; d.fifo.okSale += 3000; } if (d.win) d.win.inAmt = (d.win.inAmt || 0) + 5000; if (typeof d.used === 'number') d.used += 2000;
    const r22 = (d.rem || {})['Φ22×12000']; if (r22 && typeof r22.cost === 'number') r22.cost += 1000; if (d.avg && d.avg['Φ22×12000'] > 0) d.avg['Φ22×12000'] += 20; return d; };
  const isK = v => typeof v === 'number' && Math.abs(Math.round(v / 1000) * 1000 - v) < 0.01;
  const k1t = v => Math.round((Number(v) || 0) / 1000) * 1000;
  const wanK = t => (String(t || '').match(/-?[\d.]+(?= ?万元)/g) || []).every(x => isK(Number(x) * 1e4));
  const yuanK = t => (String(t || '').match(/-?[\d.]+(?= 元)/g) || []).every(x => isK(Number(x)));
  const allK = (o, keys) => { let bad = []; (function walk(x, at) { if (Array.isArray(x)) return x.forEach((y, i) => walk(y, at + '[' + i + ']')); if (x && typeof x === 'object') return Object.keys(x).forEach(k => walk(x[k], at + '.' + k));
    const k = at.split('.').pop(); if (keys.indexOf(k) >= 0 && x !== null && x !== undefined && x !== '' && x !== '待周结' && !isK(Number(x))) bad.push(at + '=' + x); })(o, ''); return bad; };
  const AMT = ['sale', 'cost', 'gross', 'inAmt', 'outSale', 'dSale', 'd', '销售额', '成本', '毛利', 'used', 'left', 'limit'];
  const aiY = load(path.relative(ROOTP, path.join(ROOTP, 'cloudfunctions/ai/index.js')));
  const dataY = require(path.join(ROOTP, 'cloudfunctions/ai/data.js'));
  const envOf = me => ({ asOf: () => '', orders: () => dataY.orders(), ownOrders: () => dataY.scopedOrders(me), prices: () => dataY.prices(), plans: () => dataY.scopedPlans(me) });
  const meY = Object.assign({}, U.bE), meYT = Object.assign({}, U.bT);
  // 快照对数：封存周出库成本、毛利口径收入、入库额、已用；封存周里电商的直发（实时，同报表页）
  const qS = (await sealY()) || {}, fS = qS.fifo || null, wS = qS.win || null, uS = qS.used;
  const dirS = S.orders.filter(o => o.mode === 'direct' && o.orgUnit === E && o.date >= wkS[0] && o.date <= wkS[1]);
  const dSaleS = dirS.reduce((a, o) => a + o.items.reduce((b, it) => b + Number(it.saleAmount || 0), 0), 0), dCostS = dirS.reduce((a, o) => a + o.items.reduce((b, it) => b + Number(it.costAmount || 0), 0), 0);
  const wantG = fS ? fS.okSale + k1t(dSaleS) - fS.cogs - k1t(dCostS) : null, wantC = fS ? fS.cogs + k1t(dCostS) : null, wantGS = fS ? fS.okSale + k1t(dSaleS) : null;
  ok('Y0', fS && fS.cogs > 0 && fS.okSale > 0 && wS && typeof uS === 'number', 'Y0 快照封上：' + wkS.join('～') + ' 出库成本 ' + (fS && fS.cogs) + '、毛利口径收入 ' + (fS && fS.okSale) + '、入库额 ' + (wS && wS.inAmt) + '、已用 ' + uS);
  // Y1 margin：本月窗口待周结（成本、毛利 null），销售额千元；封存周窗口合计成本毛利＝快照；公司领导照旧到分
  const mgY = []; for (const gb of ['spec', 'order', 'party']) { seedY(); as('o-bE'); mgY.push(await asst.answer(meY, 'margin', { groupBy: gb, from: m1, to: today }, today, envOf(meY))); }
  const mgS = []; for (const gb of ['spec', 'order', 'party']) { await sealY(); as('o-bE'); mgS.push(await asst.answer(meY, 'margin', { groupBy: gb, from: wkS[0], to: wkS[1] }, today, envOf(meY))); }
  seedY(); as('o-bT'); const mgYT = await asst.answer(meYT, 'margin', { groupBy: 'order', from: m1, to: today }, today, envOf(meYT));
  const y1Bad = [].concat.apply([], mgY.concat(mgS).map(r => allK(r.data, AMT).concat(allK(r.table, AMT)).concat(yuanK(r.text) ? [] : ['text ' + r.text])));
  ok('Y1', mgY.every(r => r.data && r.data.tons > 0 && r.data.cost === null && r.data.gross === null && /成本、毛利待周结/.test(r.text)) && !y1Bad.length && allK(mgYT.data, AMT).length > 0,
    'Y1 margin 电商领导本月窗口成本毛利待周结、销售额千元（不是的 ' + (y1Bad.slice(0, 3).join('、') || '无') + '）；公司领导照旧到分（' + allK(mgYT.data, AMT).slice(0, 2).join('、') + '）');
  // Y2 bizSummary、myProfit：本月窗口待周结；封存周窗口千元且毛利＝快照；快捷问题不下发 data（公司领导照下发）
  seedY(); as('o-bE'); const bzP = await asst.answer(meY, 'bizSummary', { period: 'month' }, today, envOf(meY));
  seedY(); as('o-bE'); const mpP = await asst.answer(meY, 'myProfit', { period: 'month' }, today, envOf(meY));
  await sealY(); as('o-bE'); const bzY = await asst.answer(meY, 'bizSummary', { period: 'custom', start: wkS[0], end: wkS[1] }, today, envOf(meY));
  await sealY(); as('o-bE'); const mpY = await asst.answer(meY, 'myProfit', { period: 'custom', start: wkS[0], end: wkS[1] }, today, envOf(meY));
  seedY(); as('o-bE'); const qkY = await aiY.main({ action: 'assistant', quick: 'month' });
  seedY(); as('o-bT'); const qkYT = await aiY.main({ action: 'assistant', quick: 'month' });
  const tblWan = r => (r.table || []).every(x => Object.keys(x).every(k => !/万元/.test(k) || x[k] === '' || x[k] === '待周结' || isK(Number(x[k]) * 1e4)) && (!/万元/.test(x.项目 || '') || x.值 === '待周结' || isK(Number(x.值) * 1e4)));
  const y2Bad = allK(bzY.data && Object.assign({}, bzY.data, { diff: bzY.data.diff && { sale: bzY.data.diff.sale } }), AMT)   // 吨数差 saleW.d、inW.d 不算金额
   .concat(wanK(bzY.text) ? [] : ['biz text']).concat(wanK(mpY.text) ? [] : ['profit text']).concat(tblWan(bzY) ? [] : ['biz table']).concat(tblWan(mpY) ? [] : ['profit table'])
    .concat(bzY.data && bzY.data.gross === wantG ? [] : ['biz gross ' + (bzY.data && bzY.data.gross) + '≠快照 ' + wantG]).concat(new RegExp('成本 ' + (wantC / 1e4).toFixed(3) + ' 万元，毛利 ' + (wantG / 1e4).toFixed(3) + ' 万元').test(mpY.text || '') ? [] : ['profit text ' + mpY.text]);
  const qy = qkY && qkY.data, qyT = qkYT && qkYT.data;
  ok('Y2', bzY.data && !y2Bad.length && qy && qy.text && !('data' in qy) && qyT && qyT.data && typeof qyT.data.sale === 'number',
    'Y2 bizSummary/myProfit 封存周金额千元、毛利＝快照 ' + wantG + '（不是的 ' + (y2Bad.slice(0, 3).join('、') || '无') + '）；快捷 month 电商领导' + (qy && 'data' in qy ? '带了 data' : '无 data') + '、公司领导有 data');
  // Y2p（新）：本月窗口采购额、成本、毛利、毛利率待周结，不拿实时数顶；吨、销售额照给
  const y2p = [bzP.data && bzP.data.gross === null ? '' : 'biz gross=' + (bzP.data && bzP.data.gross), /金额待周结/.test(bzP.text || '') && /毛利待周结/.test(bzP.text || '') ? '' : 'biz text ' + bzP.text,
    (bzP.table || []).filter(x => x.项目 === '入库' || x.项目 === '毛利').every(x => x.万元 === '待周结') ? '' : 'biz table', /成本、毛利待周结/.test(mpP.text || '') ? '' : 'profit text ' + mpP.text,
    /销售 [\d.]+ 吨、[\d.]+ 万元/.test(bzP.text || '') ? '' : '销售没给'].filter(Boolean);
  ok('Y2p', !y2p.length, 'Y2p 本月窗口待周结（不对的 ' + (y2p.slice(0, 2).join('、') || '无') + '）');
  // Y3 credit、qDaily fund：封上后已用＝快照（千元）、删 perDay、daysLeft；公司领导照旧；Y3p 没封上待周结
  seedY(); as('o-bE'); const crP = await asst.answer(meY, 'credit', {}, today, envOf(meY));
  seedY(); as('o-bE'); const dyP = await aiY.main({ action: 'qDaily' }); const fP = dyP && dyP.data && dyP.data.fund;
  await sealY(); as('o-bE'); const crY = await asst.answer(meY, 'credit', {}, today, envOf(meY));
  await sealY(); as('o-bE'); const dyY = await aiY.main({ action: 'qDaily' }); seedY(); as('o-bT'); const dyYT = await aiY.main({ action: 'qDaily' });
  const fY = dyY && dyY.data && dyY.data.fund, fYT = dyYT && dyYT.data && dyYT.data.fund;
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：电商领导问预付额度一律拒、日报不带资金环；公司领导照旧
  ok('Y3', crY.refused === true && crY.text === '这一项看不了。' && !fY
    && fYT && fYT.perDay === 12345.67 && fYT.used === 1234567.89,
    'Y3 预付额度「' + String(crY.text).slice(0, 40) + '」；日报资金环 ' + JSON.stringify(fY) + '（快照已用 ' + uS + '）；公司领导 used ' + (fYT && fYT.used));
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：没封上同样拒、不带资金环
  ok('Y3p', crP.refused === true && !fP,
    'Y3p 没封上：预付额度「' + String(crP.text).slice(0, 40) + '」；日报资金环 ' + JSON.stringify(fP));
  // Y4 unitNote：本周只给吨、销售额（千元），毛利报封存周（＝快照）；窗口过 unitSpan
  const nY = dyY && dyY.data && dyY.data.unitNote || '', nP = dyP && dyP.data && dyP.data.unitNote || '', monY = sh(today, -((dow(today) + 6) % 7)), spY = T2.unitSpan(monY, today, today);
  const lblOk = (spY[0] === monY && spY[1] === today) ? /本周销售/.test(nY) : (nY.indexOf(spY[0] + ' 至 ' + spY[1]) >= 0 && !/本周/.test(nY));
  ok('Y4', /万元/.test(nY) && wanK(nY) && lblOk && nY.indexOf(wkS[0] + ' 至 ' + wkS[1] + ' 周结毛利 ' + (wantG / 1e4).toFixed(3) + ' 万元') >= 0 && /毛利待周结/.test(nP),
    'Y4 unitNote「' + nY + '」（窗口 ' + spY.join('～') + '）；没封上「' + nP + '」');
  // Y1a（口径变，审核返修②／D9 第 3 条）：按单、客户、规格分组能还原单批进价——分公司/科室领导一律只回本单位汇总一行，不分组、不给逐组毛利率
  const y1aBad = mgY.concat(mgS).filter(r => !((r.table || []).length === 1 && r.table[0].组 === '合计' && !('groups' in (r.data || {})))).map(r => (r.table || []).map(x => x.组).join('/') + (r.data && 'groups' in r.data ? ' 带 groups' : ''));
  ok('Y1a', !y1aBad.length && mgYT.table.length > 1, 'Y1a margin 按规格/单/客户都只回一行汇总（不对的 ' + (y1aBad.slice(0, 2).join('、') || '无') + '）；公司领导照分组 ' + mgYT.table.length + ' 行');
  // Y1b（口径变）：封存周、不筛的 margin 合计成本＝快照出库成本＋直发、毛利率＝毛利÷毛利口径收入，文字同数
  const y1bBad = mgS.filter(r => !(r.data && r.data.cost === wantC && r.data.gross === wantG && r.data.rate === (wantGS > 0 ? Math.round(wantG / wantGS * 1000) / 10 : null) && String(r.text).indexOf('毛利率 ' + r.data.rate + '%') >= 0)).map(r => JSON.stringify(r.data && [r.data.cost, r.data.gross, r.data.rate]));
  ok('Y1b', !y1bBad.length, 'Y1b margin 封存周合计＝快照（要 ' + [wantC, wantG].join('／') + '；不对的 ' + (y1bBad.join('、') || '无') + '）');
  // Y2c（口径变）：封存周 bizSummary 毛利率＝快照毛利÷快照毛利口径收入
  const rc = wantGS > 0 ? (Math.round(wantG / wantGS * 1000) / 10).toFixed(1) : null;
  ok('Y2c', rc !== null && String(bzY.text).indexOf('毛利率 ' + rc + '%') >= 0, 'Y2c bizSummary 毛利率＝快照 ' + rc + '%（文字：' + String(bzY.text).replace(/^.*?(毛利[^。]*)。.*$/, '$1') + '）');
  // Y2d：范围读万一漏放入库单（导入脚本写了 orgUnit 之类），入库金额也只认快照——ownOrders 故意给全部单
  await sealY(); as('o-bE'); const bzD = await asst.answer(meY, 'bizSummary', { period: 'custom', start: wkS[0], end: wkS[1] }, today, Object.assign(envOf(meY), { ownOrders: () => dataY.orders() }));
  const inM = /采购入库 ([\d.]+) 吨、(-?[\d.]+) 万元/.exec(bzD.text || '');
  ok('Y2d', inM && Math.round(Number(inM[2]) * 1e4) === Math.round(wS.inAmt) && wanK(bzD.text) && tblWan(bzD), 'Y2d 入库金额＝快照 ' + (wS && wS.inAmt) + '：' + (inM ? inM[0] : String(bzD.text).slice(0, 40)));
  // Y2e：上期也过出口——找一对本期、上期都不用吸附的整周（离月末满 7 天），两周各卖一车（单价不整）；V1-3 甲①：上期没快照，毛利差额不比（diff.gross＝null）
  let wk = null;
  for (let i = 0; i < 120 && !wk; i++) { const b0 = sh(today, -i); if (dow(b0) !== 0) continue; const a0 = sh(b0, -6), pa0 = sh(a0, -7), pb0 = sh(b0, -7);
    const s1 = T2.unitSpan(a0, b0, today), s2 = T2.unitSpan(pa0, pb0, today); if (s1[0] === a0 && s1[1] === b0 && s2[0] === pa0 && s2[1] === pb0) wk = [a0, b0, pa0, pb0]; }
  const seedE = () => { seedY(); if (!wk) return; [['oYe1', wk[1], 7, 4013.37], ['oYe2', wk[3], 9, 3991.13]].forEach(([id, d, w, pr]) => S.orders.push({ _id: id, code: 'SJTH-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '电商客户', customerName: '电商客户', truck: '晋AE0Y' + id.slice(-1),
    salesOpenid: 'o-sE', orgUnit: E, totalWeight: w, exported: true, payStatus: 'paid', items: [{ spec: 'Φ22×12000', weight: w, salePrice: pr, saleAmount: w * pr, truck: '晋AE0Y' }], wenxiBills: [], logs: [], createTime: new Date() })); };
  seedE(); as('o-bE'); const bzW = wk ? await asst.answer(meY, 'bizSummary', { period: 'custom', start: wk[0], end: wk[1] }, today, envOf(meY)) : null;
  const pv = bzW && bzW.data && bzW.data.prev, dfE = bzW && bzW.data && bzW.data.diff;
  const y2eBad = bzW ? allK(bzW.data && { prev: bzW.data.prev, sale: bzW.data.sale, gross: bzW.data.gross }, AMT).concat(dfE && dfE.sale && isK(dfE.sale.d) ? [] : ['diff.sale.d=' + (dfE && dfE.sale && dfE.sale.d)]).concat(dfE && dfE.gross === null && pv && pv.gross === null ? [] : ['diff.gross 该是 null']).concat(wanK(bzW.text) ? [] : ['text']) : ['没找到可比的整周'];   // 吨数差 saleW.d、inW.d 不算金额
  ok('Y2e', pv && pv.sale > 0 && dfE && !y2eBad.length, 'Y2e 上期过出口：' + (wk ? wk[0] + '～' + wk[1] + ' 比 ' + wk[2] + '～' + wk[3] : '无') + ' 上期销售 ' + (pv && pv.sale) + '、差额 ' + (dfE && dfE.sale && dfE.sale.d) + '（不对的 ' + (y2eBad.slice(0, 3).join('、') || '无') + '）');
  const r2t = v => Math.round(v * 100) / 100;
  // 2026-10-04 收口（口径变化，用户令「额度只能公司领导，贸易分公司领导看」）：电商领导日报不带资金环；公司领导照带占比
  ok('Y3f', !fY && fYT && typeof fYT.pct === 'number', 'Y3f 电商领导日报资金环 ' + JSON.stringify(fY) + '；公司领导占比 ' + (fYT && fYT.pct) + '%');
  // Y5（新，V1-3 甲①）：压款、保本价——没封上待周结；封上后压款＝快照周日在库成本、保本价均价＝快照均价
  seedY(); as('o-bE'); const hoP = await asst.answer(meY, 'holding', {}, today, envOf(meY)); seedY(); as('o-bE'); const beP = await asst.answer(meY, 'breakeven', { spec: 'Φ22×12000' }, today, envOf(meY));
  await sealY(); as('o-bE'); const hoS = await asst.answer(meY, 'holding', { spec: 'Φ22×12000' }, today, envOf(meY)); await sealY(); as('o-bE'); const beS = await asst.answer(meY, 'breakeven', { spec: 'Φ22×12000' }, today, envOf(meY));
  const remS = (qS.rem || {})['Φ22×12000'] || {}, avgS = (qS.avg || {})['Φ22×12000'];
  const y5 = [/压款待周结/.test(hoP.text || '') && (hoP.table || []).every(x => x.压款万元 === '待周结') ? '' : 'hoP ' + hoP.text, /保本价现在给不出/.test(beP.text || '') && !beP.breakeven ? '' : 'beP ' + beP.text,
    (hoS.table || [])[0] && Math.round(Number(hoS.table[0].压款万元) * 1e4) === remS.cost && hoS.text.indexOf('截至 ' + wkS[1] + ' 周结') >= 0 ? '' : 'hoS ' + JSON.stringify(hoS.table && hoS.table[0]) + ' 要 ' + remS.cost,
    !beS.breakeven && /保本价现在给不出/.test(beS.text || '') && !/均价/.test(JSON.stringify(beS)) ? '' : 'beS 封存后也不该给保本价/均价 ' + JSON.stringify(beS.breakeven) + beS.text].filter(Boolean);   // 问770：单位领导无保本价，封存前后一样
  ok('Y5', !y5.length && typeof remS.cost === 'number' && avgS > 0, 'Y5 压款、保本价只认快照（不对的 ' + (y5.slice(0, 2).join('、') || '无') + '）');

  // 公司领导数不变（审核验收项）：D490_DUMP 时整份打出公司领导各页的数，拿去和改前代码同一份数据跑的比
  D.T = { fund: fT, kpi: sT.data.kpi, inv: [tT, cT], rep: [(rTw.data.v || {}).cards, (rTw.data.v || {}).inv], cl: [cTp.data.usedText, cTp.data.fbUsed, cTp.data.fbRemain, (cTp.data.batches || []).map(b => [b.usedText, b.note, b.doneDate, b.turnDays])], led: lT, day: (dT.data.orders || []).length };
  if (process.env.D490_DUMP === '1') console.log('DUMP ' + JSON.stringify(D));
  // 10-04 月初设防补口：两处 ucMonthAsOf 都换上了（锚点在），否则整场空跑
  ok('G0', !G0_MISS.length && typeof T2.ucMonthAsOf === 'function' && T2.ucMonthAsOf({ role: 'boss', orgUnit: E }, '2026-10-03') === '2026-10-03',
    '月初设防在本演练里原样返回（api、tools2 两处锚点都在' + (G0_MISS.length ? '；缺 ' + G0_MISS.join('、') : '') + '）');
  if (CHILD) { console.log('RESULT ' + JSON.stringify(R)); process.exit(0); }

  console.log('\n⑦ 反证');
  const CASES = [
    // 2026-10-03 待办 1.7 清单 187 补二 A：删出口变红
    { id: 'M30', file: 'cloudfunctions/ai/tools2.js', from: '  const U = uo(me), M = v => r2(U.m(v));', to: '  const U = uo(null), M = v => r2(U.m(v));', want: ['Y1'] },
    { id: 'M31', file: 'cloudfunctions/ai/assistant.js', from: '  const U = T2.uo(me); if (!U.on || !r) return r;', to: '  return r;', also: [{ file: 'cloudfunctions/ai/index.js', from: '    if (sent !== out) delete sent.data;', to: '' }], want: ['Y2'] },
    // 2026-10-04 收口（口径变化）：分公司 / 科室领导问预付额度一律拒；拆掉 credit 工具这道闸 → Y3、Y3p 红
    { id: 'M32', file: 'cloudfunctions/ai/assistant.js', from: "    if (bk ? !(fg.creditConsignOk(me) || fg.creditSeeOk(me)) : !fg.creditSeeOk(me)) return { text: '这一项看不了。', table: [], refused: true };", to: '', want: ['Y3', 'Y3p'] },   // 2026-11-22 问1293-02：锚点跟现行门原文走（问1192/1231 起加了 bk 集采本部分支，去掉整条门判据不变）   // 2026-11-12 问999：锚点跟现行门原文走（问736 起改走 fundgate.creditSeeOk），撤的仍是整道额度门，要求仍是 Y3、Y3p 红   // 2026-10-11 用户定：运维看和改都放开——assistant.js 这道闸已含运维，反证行跟着换
    // 2026-10-03 674bcad 核后意见 2：六处出口各删一刀，只红对应那条
    // 2026-10-03 M34～M36 锚点随 V1-2 C1（07c5637，毛利率分母改 gs / gSale）改写，期望不变
    // 2026-10-03 V1-3 甲① 期望值改（口径变化）：M34～M37 锚点改到快照出口（单位领导 margin 只回一行、合计取快照、ucBiz 毛利率、待周结置空），各红对应那条
    { id: 'M34', only: true, file: 'cloudfunctions/ai/tools2.js', from: "      table: [{ 组: '合计', 销售吨: t3(T.w)", to: "      table: [...keys.map(k => ({ 组: k, 销售吨: t3(g[k].w) })), { 组: '合计', 销售吨: t3(T.w)", want: ['Y1a'] },
    { id: 'M35', only: true, file: 'cloudfunctions/ai/tools2.js', from: 'cost = d.fifo.cogs + dc;', to: 'cost = U.m(T.cost);', want: ['Y1b'] },
    { id: 'M36', only: true, file: 'cloudfunctions/ai/assistant.js', from: 'x.rate = x.gSale > 0 ? Math.round(x.gross / x.gSale * 1000) / 10 : null;', to: 'x.rate = null;', want: ['Y2c'] },
    { id: 'M37', only: true, file: 'cloudfunctions/ai/assistant.js', from: "  ['inAmt', 'cost', 'gross', 'outCost', 'dCost', 'rate'].forEach(k => { x[k] = null; });", to: '', want: ['Y2p'] },
    { id: 'M40', only: true, file: 'cloudfunctions/ai/assistant.js', from: 'x.inAmt = d.win.inAmt; ', to: '', want: ['Y2d'] },
    { id: 'M38', only: true, file: 'cloudfunctions/ai/assistant.js', from: 'const q = noCmp ? null : UO(me, core.bizWindow(', to: 'const q = noCmp ? null : (core.bizWindow(', want: ['Y2e'] },
    // 2026-10-04 收口（口径变化）：日报对分公司 / 科室领导不带资金环；UNIT_OK 放回 fund → Y3f 红
    { id: 'M39', file: 'cloudfunctions/ai/index.js', from: "  const UNIT_OK = ['bands', 'bandCard', 'bandNote', 'advices', 'oldest', 'market'];", to: "  const UNIT_OK = ['bands', 'bandCard', 'bandNote', 'advices', 'oldest', 'market', 'fund'];", want: ['Y3f'] },
    // 10-04 月初设防补口：M9（毛利窗口）、M23（库存时点）两行第三参换成 ucMonthAsOf，锚点随之改（变异内容不变）
    // 10-04 月初设防补口：日报 unitNote 那行第三参换成 T2.ucMonthAsOf(me, t0)，M33 锚点随之改（变异内容不变）
    { id: 'M33', file: 'cloudfunctions/ai/index.js', from: '      const [a, b] = T2.unitSpan(core.ymdAdd(t0, -dow), t0, T2.ucMonthAsOf(me, t0)), U = T2.uo(me);', to: '      const [a, b] = [core.ymdAdd(t0, -dow), t0], U = T2.uo(null);', want: ['Y4'] },
    // 2026-10-04 收口（口径变化）：b1 改判额度块不出，看板不读 uc.board 也照不出；F1 只盯 b2
    { id: 'F1', file: 'miniprogram/pages/stock/index.js', from: 'if (uc && uc.board) {', to: 'if (false) {', from2: "(this._uc && this._uc.kpi) || ", to2: '', want: ['b2'] },
    { id: 'F2', file: 'miniprogram/pages/inventory/index.js', from: 'this._uc = (boot && boot.unitCost) ? Object.assign({}, boot.unitCost, boot.unitCostInv || {}) : null;', to: 'this._uc = null;', want: ['i1', 'g2'] },   // 2026-10-09 K 路 3：批次余量改取 batchLots 正本，单位领导手里的单拼不出成本层、批次天然为空，i2 不再随 _uc 变红；改由 g2（ucView）抓
    // 2026-10-03 V1-3 甲① 期望值改（口径变化）：分公司领导毛利本来就只给「—」（待周结或快照），去掉 uc 后客户端没入库单也算不出毛利，r2 不再随 uc 变红
    // 2026-10-04 F3／M7／F12～F17 锚点随 18 号新页改写（旧页面结构改验新页），每条仍红对应那条
    { id: 'F3', file: 'miniprogram/pages/report/index.js', from: "fundOk: require('../../utils/permtable.js').fundSeeOk(me)", to: "fundOk: me.role === 'boss'", want: ['r1'] },
    // 2026-10-04 收口（口径变化）：电商领导额度页由服务端 canSeeBatch 关；原锚点（裁过的单不算已用）已测不出，改拆「服务端不给就关页」＋「本人单位不在判据就关页」两道 → c1 红
    { id: 'F4', file: 'miniprogram/pages/climit/index.js', from: "if (!d || d.canSeeBatch !== true) { this._noFund = true;", to: "if (false) { this._noFund = true;", from2: 'if (me && !fundViewOk(me)) {', to2: 'if (false) {', want: ['c1'] },   // 两道（服务端回的 canSeeBatch、本人单位）一起拆
    { id: 'F5', file: 'miniprogram/pages/dayin/index.js', from: "if (r === 'boss' && unitBoss(me)) return false; ", to: '', from2: 'if ((orders || []).some(o => o && o._trim))', to2: 'if (false)', want: ['d1'] },
    // 2026-10-03 V1-3 甲① 期望值改（口径变化）：actQUnitCost 改走 UCW.serve，岗位闸下一行是注释，锚点跟着换
    { id: 'F6', file: 'cloudfunctions/api/index.js', from: "  if (!(me.role === 'boss' && unitScope(me)) || me._twoView || emptyUnitBoss(me)) return fail(NOPE_MSG);", to: "  if (false) return fail(NOPE_MSG);", want: ['u1'] },
    // F8：2026-10-02 越5 起服务端不给裁过的入库单日期，单拆前端这道过滤测不出（门前已拦）；连同服务端把日期放回一起拆才红
    { id: 'F8', file: 'miniprogram/pages/prices/index.js', from: 'const orders = (all || []).filter(o => !(o && o._trim));', to: 'const orders = all || [];',
      also: [{ file: 'cloudfunctions/api/index.js', from: 'return { _id: trimId(o._id, salt), _trim: true, mode: o.mode, voided: o.voided === true,', to: 'return { _id: trimId(o._id, salt), _trim: true, mode: o.mode, voided: o.voided === true, date: o.date,' }], want: ['q1'] },
    // 2026-10-03 V1-3 甲① 期望值改（口径变化）：台账期末不是封存周日，服务端不给货值、前端拿裁过的单也算不出，原 F9（去掉 ucRem）两边都是空、成了空测；
    //   锚点改到快照出口 ucweek.serve：非封存时点把实时在库成本原样下发 → 台账出货值，l1 红
    { id: 'F9', file: 'cloudfunctions/api/ucweek.js', from: 'out.rem[d] = (doc && d === sun) ? doc.rem : noCost(L.rem[d]);', to: 'out.rem[d] = (doc && d === sun) ? doc.rem : L.rem[d];', want: ['l1'] },
    // 2026-10-10 x1010 反证：KPI_MONEY 退回漏 gSale、pendSale（qBoot 给分公司领导下发实时值）→ b5 红
    { id: 'F21', file: 'cloudfunctions/api/ucweek.js', from: "'sale', 'cost', 'gross', 'gSale', 'pendSale', 'outSale',", to: "'sale', 'cost', 'gross', 'outSale',", want: ['b5'] },
    // 2026-10-03 V1-3 甲① 期望值改（口径变化）：均价只在封存周日给，不吸附时 P、X 两天都没有均价，s2 不再随吸附变红；吸附仍由 s1 盯
    { id: 'M1', file: 'cloudfunctions/api/index.js', from: 'const d = ucSnapPoint(d0, today); if (!d) return;', to: 'const d = ucYmdOk(d0) ? d0 : null; if (!d) return;', from2: 'const w = ucSnapWin(w0[0], w0[1], today); if (!w) return;', to2: 'const w = [w0[0], w0[1]];', want: ['s1'] },
    // 10-04 月初设防补口：qOrders、qLedger 两行多了 ucMonthAsOf，M2、M12 锚点随之改（变异内容不变）
    { id: 'M2', file: 'cloudfunctions/api/index.js', from: 'const qw = unitScope(me) ? ucSnapRange(e, uAsOf) : e;', to: 'const qw = e;', want: ['q2'] },
    // 2026-10-04 收口（口径变化）：原 M3（直发只算本单位）、M14（采购合计只算本单位）两刀在分公司领导那里已测不出（额度块整个不给）；合成一刀：fundStripUc 不删看板额度字段 → y1 红（b4 的看板额度块另有 getConfig 不给额度挡着，单拆这刀不出）
    { id: 'M3', file: 'cloudfunctions/api/proj.js', from: '  if (o.board && typeof o.board === \'object\') { o.board = Object.assign({}, o.board); delete o.board.buy; delete o.board.directAll; delete o.board.directOcc; }', to: '', want: ['y1'] },
    // 2026-10-04 收口（口径变化）：额度已用对分公司领导一律不下发；qUnitCost 去掉 fundStripUc → n1、x15 红
    { id: 'M4', file: 'cloudfunctions/api/index.js', from: '  return done(fundStripUc(UCW.serve(live, doc, week)));', to: '  return done(UCW.serve(live, doc, week));', want: ['n1', 'x15'] },
    // 2026-10-04 收口（口径变化）：M5（快照分批取千元）退役：分批对分公司领导不下发，由 M4 管
    { id: 'M6', file: 'cloudfunctions/api/index.js', from: 'return { _id: trimId(o._id, salt), _trim: true, mode: o.mode, voided: o.voided === true,', to: 'return { _id: trimId(o._id, salt), _trim: true, mode: o.mode, voided: o.voided === true, date: o.date,', want: ['t1'] },
    { id: 'M7', file: 'miniprogram/pages/report/index.js', from: "if (kind === 'custom' && this.data.noCustom) kind = 'week';", to: '', want: ['r3'] },
    { id: 'M8', file: 'miniprogram/pages/dayin/index.js', from: '    this.gate();\n  },', to: '    this.load();\n  },', want: ['d2'] },
    // 2026-10-03 V1-3 甲① 锚点随 tools2 改写（封存周整周命中时不吸附，加了 && !UWhit），期望不变
    { id: 'M9', file: 'cloudfunctions/ai/tools2.js', from: 'if (me.role === \'boss\' && data.unitScope(me) && !UWhit) [a, b] = unitSpan(a, b, ucMonthAsOf(me, today));', to: '', want: ['a1'] },
    // 2026-10-02 待办 1.7 清单 187
    { id: 'M10', file: 'cloudfunctions/ai/assistant.js', from: "  if (!(me && me.role === 'boss' && data.unitScope(me))) return r;", to: '  return r;', want: ['a1'] },
    { id: 'M11', file: 'cloudfunctions/ai/tools2.js', from: 'if (!ucPointOk(sh(x, -1), today) || !ucPointOk(y, today))', to: 'if (false)', want: ['a1'] },
    { id: 'M12', file: 'cloudfunctions/api/index.js', from: "  if (unitScope(me)) {\n    const uAsOf = ucMonthAsOf(me, beijingToday());", to: "  if (false) {\n    const uAsOf = ucMonthAsOf(me, beijingToday());", want: ['l2'] },
    // 2026-10-04 收口（口径变化）：getConfig 对非额度岗整个拒；拆掉这道闸 → f1、x9 红（原 M13 分批白名单、M26 uHide 已随拒绝整段退役）
    { id: 'M13', file: 'cloudfunctions/api/index.js', from: '  if (!fundViewOk(me)) return done({ fundBatches: [], canSeeBatch: false });', to: '', want: ['f1', 'x9'] },
    { id: 'M15', file: 'cloudfunctions/api/index.js', from: "Object.defineProperty(me, '__trimSalt', { value: crypto.randomBytes(16),", to: "Object.defineProperty(me, '__trimSalt', { value: Buffer.from('fixed'),", want: ['z1'] },
    { id: 'M16', file: 'cloudfunctions/api/index.js', from: "  if (unitScope(me)) {\n    // 2026-10-03 A2-4：原来全公司入库单取前 1000", to: "  if (false) {\n    // 2026-10-03 A2-4：原来全公司入库单取前 1000", want: ['y3'] },   // 2026-10-03 清单 202：锚点随 A2-4 qLastIn 单位条件下推、读全改写（变异和应红不变）
    { id: 'M17', file: 'cloudfunctions/api/index.js', from: 'const hold = unitScope(me) ? PLPL.holdBands(hold0) : hold0;', to: 'const hold = hold0;', want: ['g4'] },
    { id: 'M18', file: 'cloudfunctions/api/index.js', from: 'if (opt.hold) res.hold = PLPL.holdBands(PRICE.holdDaysOf(all));', to: 'if (opt.hold) res.hold = PRICE.holdDaysOf(all);', want: ['h1', 'g1'] },
    { id: 'M19', file: 'cloudfunctions/api/index.js', from: '  return ucDays(prevEnd, d) >= 7 && ucDays(d, thisEnd) >= 7;', to: '  return true;', want: ['s1'] },
    { id: 'F10', file: 'miniprogram/pages/planapprove/logic.js', from: "(uc && uc.hold && typeof uc.hold === 'object') ? uc.hold : null", to: '(uc && uc.hold) || {}', want: ['g1'] },
    { id: 'F11', file: 'miniprogram/pages/inventory/index.js', from: '    if (this._uc || this.data.loading || this.data.error) return;\n    const { h, s } = e.currentTarget.dataset;', to: '    const { h, s } = e.currentTarget.dataset;', want: ['g2'] },
    { id: 'F12', file: 'miniprogram/pages/report/index.js', from: 'const ok = !!(r && r.ready && r.summary);', to: 'const ok = !!(r && r.summary);', want: ['g3'] },   // 没就绪也拿 summary 出数 → 应红
    { id: 'F13', file: 'miniprogram/pages/report/index.js', from: "    if (!C) return { t: noCmpTxt, c: '' };", to: "    if (!C) return { t: '较比较期 0', c: '' };", want: ['g3'] },
    // 2026-10-03 待办 1.7 清单 187 补
    { id: 'M20', file: 'cloudfunctions/api/index.js', from: '  if (uTodayA) {\n    const pts = [];', to: '  if (false) {\n    const pts = [];', want: ['x1'] },
    { id: 'M21', file: 'cloudfunctions/export/index.js', from: "if (type === 'finrecon' && _role === 'boss' && unitScopeOf(_u.data[0])) return", to: 'if (false) return', want: ['x2'] },
    { id: 'M22', file: 'cloudfunctions/ai/assistant.js', from: 'function bandRow(x) {', to: 'function bandRow(x) { return x;', want: ['x3'] },
    { id: 'M23', file: 'cloudfunctions/ai/assistant.js', from: '    if (UB) asOf = snapPt(asOf, T2.ucMonthAsOf(me, today));', to: '', want: ['x4'] },
    { id: 'M24', file: 'cloudfunctions/ai/assistant.js', from: "const noCmp = me.role === 'boss' && !!data.unitScope(me) && (", to: 'const noCmp = false && (', want: ['x5'] },
    { id: 'F14', file: 'miniprogram/pages/report/index.js', from: "v: num(I.fundOccupancyPct) ? fixed(I.fundOccupancyPct, 1) : '—'", to: 'v: fixed(Number(I.fundOccupancyPct) || 0, 1)', want: ['x6'] },
    // 问094-11（420039de）把这行改成两位小数写法，锚点逐字跟到新写法；变异点不变（整个没取到时写 0 而不是「—」）
    { id: 'F15', file: 'miniprogram/pages/report/index.js', from: "const after = S ? { v: num(S.afterFundingFen) ? yuan2(S.afterFundingFen) : '—' } : { v: '—' };", to: "const after = S ? { v: num(S.afterFundingFen) ? yuan2(S.afterFundingFen) : '—' } : { v: '0' };", want: ['x7'] },
    { id: 'M25', file: 'cloudfunctions/api/index.js', from: '  if (uSettle) delete qw.settleIn;', to: '', from2: '  if (uSettle) rows = rows.filter(', to2: '  if (false) rows = rows.filter(', want: ['x8'] },
    { id: 'M27', file: 'cloudfunctions/ai/tools2.js', from: "  if (!ucYmdOk(a) || !ucYmdOk(b)) return [today.slice(0, 8) + '01', today];", to: '', from2: '  if (!ucYmdOk(d)) return false;', to2: '', want: ['x10'] },
    { id: 'F16', file: 'miniprogram/pages/list/index.js', from: 'const ledRange = (L && L.start', to: "const ledRange = '' && (L && L.start", want: ['x11'] },
    { id: 'F17', file: 'miniprogram/pages/report/index.js', from: "'比较期 ' + md(period.compare[0]) + '～' + md(period.compare[1])", to: "'比较期 上月同期'", want: ['x12'] },
    { id: 'F19', file: 'miniprogram/utils/planpl.js', from: 'daysText: banded ? (worst >= 0 ? HOLD_BANDS[worst].name : holdBand(dW / wOk))', to: 'daysText: banded ? holdBand(dW / wOk)', want: ['x14'] },
    { id: 'M29', file: 'cloudfunctions/api/index.js', from: "!isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(Date.parse(d + 'T00:00:00Z')).toISOString().slice(0, 10) === d; }", to: "!isNaN(Date.parse(d + 'T00:00:00Z')); }", want: ['x16'] },
    { id: 'M28', file: 'cloudfunctions/api/index.js', from: 'const k1 = function (n) { return Math.round((Number(n) || 0) / 1000) * 1000; };', to: 'const k1 = function (n) { return Number(n) || 0; };', want: ['x15'] },
    // 187 补二 B 反证：qBoot 不传 forBoard（看板拿到取整份）→ b1、b2、b5 红
    // 2026-10-03 V1-3 甲②（返修 A）反证改（口径变化）：原 F20「qBoot 不传 forBoard → 看板拿取整份」——看板的钱现在整块换成封存快照，取整与否已看不出（forBoard 只剩吨、行数照旧），
    //   改为反证「qBoot 绕过快照、把现算的钱直接给看板 / 库存页」→ b1、b2、b5、i1 红
    { id: 'F20', file: 'cloudfunctions/api/index.js', from: 'const sv = UCW.bootServe(live, doc);', to: 'const sv = { ready: !!doc, unitCost: live, unitCostInv: live.inv };', want: ['b2', 'b5', 'i1'] },   // 2026-10-04 收口：b1 改判额度块不出，不再随快照变红
    { id: 'F7', file: 'cloudfunctions/api/index.js', from: '  res.rem.all = remOf(all, !!opt.forBoard);', to: '  res.rem.all = remOf(all.map(function (x) { return x.mode === \'in\' ? inUnitMin(x) : x; }), !!opt.forBoard);', from2: 'res.inv = { rem: { all: remOf(all) }', to2: 'res.inv = { rem: { all: remOf(all.map(function (x) { return x.mode === \'in\' ? inUnitMin(x) : x; })) }', want: ['i1'] }   // 2026-11-21 问1169：问1201／1203 去掉 bookView 包装，F7 第一刀锚点跟现行原文（res.rem.all = remOf(all, …)），改法与要求（i1 红）不变；2026-10-03 V1-3 甲②（返修 A）期望改（口径变化）：看板在库成本取快照，b1 不再经过现算 rem.cost；库存页无价批数照实时，i1 仍红
  ];
  // 2026-10-10 D 路（Codex 终审：变异轮退出 143 是被外层终止的信号，不能当「应红实红」的证据）：
  //   ① 变异子进程改异步跑，自带超时（D490_MUT_TIMEOUT_MS，默认 10 分钟），超时由本脚本杀掉并以退出码 124 结束、写明哪条没跑完；
  //   ② 收到 SIGTERM / SIGINT（外层超时或并发终止）不再无声被杀：杀掉在跑的子进程、打印「被外部终止，未跑完，不算通过」、退出码 124 / 130；
  //   ③ 每条反证都把子进程里被拒的断言原文（❌ 行）逐条打在「↳ 被拒」后面，应红有没有红看原文，不只看退出码；
  //   ④ D490_ONLY=M13,F1 只跑点名的反证（正常断言照跑）；点名的 id 一个都不在 CASES 里，退出码 2。
  if (ONLY.length && !CASES.some(c => ONLY.indexOf(c.id) >= 0)) { console.log('❌ D490_ONLY 点名的反证都不存在：' + ONLY.join('、')); process.exit(2); }
  const MUT_MS = Number(process.env.D490_MUT_TIMEOUT_MS) || 600000;
  const runChild = (env) => new Promise(resolve => {
    const ch = cp.spawn(process.execPath, [__filename], { env: env }); curChild = ch;
    let so = '', se = '', done = false, timedOut = false;
    const cap = (a, d) => (a.length < 64 * 1024 * 1024 ? a + d : a);
    ch.stdout.on('data', d => { so = cap(so, d); }); ch.stderr.on('data', d => { se = cap(se, d); });
    const tm = setTimeout(() => { timedOut = true; try { ch.kill('SIGKILL'); } catch (e) {} }, MUT_MS);
    ch.on('close', (status, signal) => { if (done) return; done = true; clearTimeout(tm); curChild = null; resolve({ stdout: so, stderr: se, status, signal, timedOut }); });
  });
  let ran = 0, timeouts = 0;
  // 问1169（审核裁，限时 300 秒不放宽）：反证按序号拆三份跑——本文件默认只跑前三分之一（D490_PART=A），后两份在 d8024／d8025 两个壳文件里（D490_PART=B／C）；
  //   D490_PART=ALL 全跑。正向断言每份都跑，反证一条不少、判据一字未动；D490_ONLY 点名时不看份（点名的照跑）
  const PART = String(process.env.D490_PART || 'A').toUpperCase(), per = Math.ceil(CASES.length / 3);
  const inPart = i => PART === 'ALL' || (PART === 'A' ? i < per : PART === 'B' ? i >= per && i < 2 * per : i >= 2 * per);
  console.log('  （反证份 ' + PART + '：共 ' + CASES.length + ' 条，每份 ' + per + ' 条）');
  for (let ci = 0; ci < CASES.length; ci++) {
    const c = CASES[ci];
    if (ONLY.length ? ONLY.indexOf(c.id) < 0 : !inPart(ci)) continue;
    ran++;
    // 一个反证可能要改几刀：同文件第二刀 from2/to2，别的文件 also:[{file, from, to}]，子进程里按顺序都替换
    const env = Object.assign({}, process.env, { D490_CHILD: '1' });
    const list = [{ file: c.file, from: c.from, to: c.to }].concat(c.from2 ? [{ file: c.file, from: c.from2, to: c.to2 }] : [], c.also || []);
    env.D490_MUT = JSON.stringify({ id: c.id, list: list });
    let out = await runChild(env);
    // 子进程被本脚本之外的信号终止（不是本脚本的超时）：不拿它当「应红实红」的证据，原文记下后重跑一次；再被终止就如实红，不无声略过
    if (!out.timedOut && out.signal) {
      console.log('      （' + c.id + ' 子进程被外部信号 ' + out.signal + ' 终止，非断言结果；原因多为外层超时或别处的 pkill，重跑一次）');
      out = await runChild(env);
    }
    const m = /RESULT (\{.*\})/.exec(out.stdout || '');
    const got = m ? JSON.parse(m[1]) : null;
    const red = got ? Object.keys(got).filter(k => !got[k]) : [];
    if (out.timedOut || out.signal) timeouts++;
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0) && (!c.only || red.length === c.want.length), c.id + '（' + c.file.split('/').slice(-2).join('/') + '）应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : (out.timedOut ? '子进程超过 ' + MUT_MS + ' 毫秒被本脚本终止，没跑完' : '子进程没跑完（退出码 ' + out.status + (out.signal ? '，信号 ' + out.signal : '') + '）：' + String(out.stderr || out.stdout).slice(-300)))));
    (out.stdout || '').split('\n').filter(l => /❌/.test(l)).forEach(l => console.log('      ↳ 被拒：' + l.trim()));
  }

  console.log((bad ? '\n❌ d490 有 ' + bad + ' 项不过' : '\n✅ d490 全部通过') + (skip ? '（跳过 ' + skip + ' 项：需 git）' : ''));
  process.exit(timeouts ? 124 : bad ? 1 : 0);   // 页面真本里有定时器，不显式退出进程挂着不走；反证子进程被本脚本超时终止 = 124（区别于断言红的 1）
}
main().catch(e => { console.error(e); process.exit(1); });
