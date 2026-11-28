// d402 · 2026-09-25 U-预付 / 计划防重（设计草稿 d310，审核 5v 派；依据 Codex 第九轮审核回复第 1 项，第 3 项的安全标准同守）
// 2026-09-27 代码 64 落地时从 docs/演练草稿-U防重/d310_intent_dedupe.js 抄进 lab，改号 d402（lab 的 d310 已被 53 占用）；
// 草稿跟 82 对齐一处（审核 09-27 对 d337 定的口径「82 · 5ev ③ 甲为准」）：G-2a 旧前端 + 开关关记预付，82 起回「系统维护中」、不记（原断言「照旧办」）；其余断言不动
// 规格：docs/规格-U预付计划防重-20260925.md
// 只看行为：造数 → 调云函数 → 数库里几笔、回话是什么。桩照 lab/d276、d301。只用假数据，不连线上。
// 事件字段名是规格里的建议名（intentId / payRef / dupOk / openIntent），代码定名后照改这几处常量即可。
// 现在的代码跑：意图 ID、凭证号、近似重复提示都还没有——先红后绿，红的照实报。
// 09-26 审核 5cv：六组旧前端改按新门槛开关分三种（G-1a/b、G-2a～e），补六b 查重读失败关闭（G-5、G-6 各带前提）。
// 09-26 审核 5cv：六组旧前端改按新门槛开关分三种（G-1a/b、G-2a～e），补六b 查重读失败关闭（G-5、G-6 各带前提）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; else good++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const A = '山西测试甲钢铁有限公司', B = '山西测试乙建材有限公司', SP = 'Φ14×9000';
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
const say = r => r ? (r.ok ? '回成功' + (r.again ? '（回放）' : '') : (r.nearDup ? '回近似提示' : r.dup ? '回重复被拦' : r.unknown ? '回结果未明' : r.pending ? '回处理中' : '回拒') + '「' + (r.msg || '') + '」') : '无返回';
const isUnknown = r => !!(r && !r.ok && (r.unknown || r.pending) && !r.notAccepted);

// ── 规格建议名（代码定名后改这里）──
const OPEN = 'openIntent', F_INT = 'intentId', F_REF = 'payRef', F_DUPOK = 'dupOk';
const UPDATE_MSG = '请更新小程序后再试';
const MISS_MSG = '这次提交缺编号，请重新提交', DOWN_MSG = '暂时办不了，请稍后再试';   // 审核 09-26 定（5cv）①②
// 新门槛开关（照 lab/d234、offrun、d323 的写法）：开 = switches 里 newGate open:true；关 = open:false 且 S.__newGate='off'（读不到也按关）
const gate = on => { if (on) { S.switches = [{ _id: 'newGate', open: true }]; S.__newGate = undefined; } else { S.switches = [{ _id: 'newGate', open: false }]; S.__newGate = 'off'; } };
const OLD = { _fv: undefined };   // 旧前端：显式不带 _fv（load 只给没写 _fv 键的事件补 _fv:2），也不补 reqId
// 读故障注入（审核 09-26 定 5cv ②）：桩的 count() 不认 S.__throwOn，这里在演练里包一层，只坏符合 when 的那种读，并记打中几次（前提断言用）
const QP = Object.getPrototypeOf(require('wx-server-sdk').database().collection('plans'));
let FAULT = null;
['get', 'count'].forEach(fn => { const orig = QP[fn]; QP[fn] = async function () {
  if (FAULT && FAULT.col === this.name && FAULT.when(this.w || {})) { FAULT.hits++; const e = new Error('database request timeout (d310 注入)'); e.errCode = -501001; throw e; }
  return orig.apply(this, arguments); }; });

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bt2', 'boss', { orgUnit: '贸易分公司' }), U('k', 'keeper'),
    U('s', 'sales', { orgUnit: '贸易分公司', name: '张业务' }),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner', orgUnit: '贸易分公司' }),
    U('h', 'guest', { company: B, companyKey: B, companyRole: 'owner', orgUnit: '贸易分公司' })];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, byName: '人bt',
    fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: '人bt', at: new Date('2026-09-01T02:00:00Z') }] }];
  S.orders = [{ _id: 'in-stock', code: 'RK-0', mode: 'in', voided: false, date: '2026-08-01', items: [{ spec: SP, weight: 500, pieces: 200 }], totalWeight: 500, settleStatus: 'none' }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.prices = [];
  S.customer_stock_jobs = []; S.customer_stock_ledger = [];
}
const FB = () => ((S.millstock || []).find(d => d._id === 'CONFIG') || {}).fundBatches || [];
const REC = k => (S.reqResults || []).find(x => x._id === k) || {};
let noOpen = 0;
// 开意图：服务端生成并持久化。现在没有这个动作 → 记一次，拿一个本地假编号往下跑（现代码会忽略它，行为照实暴露）
async function intent(who, kind) {
  as(who); const r = await api.main({ action: OPEN, kind: kind });
  const id = r && r.ok && r.data && r.data[F_INT];
  if (id) return String(id);
  noOpen++; return 'IT' + require('crypto').randomBytes(16).toString('hex');
}
// 2026-09-27：不带意图时显式写 intentId: undefined（lab/load.js 对新前端没写这个键的会自动开一个意图）
const fund = (it, x) => Object.assign({ action: 'addFundBatch', date: '2026-09-25', amount: 500000, note: '' }, it ? { [F_INT]: it } : { [F_INT]: undefined }, x || {});
const plan = (it, x) => Object.assign({ action: 'submitPlan', salesManager: '张业务', projectName: '闻喜项目', address: '山西省运城市闻喜县', delivery: 'self',
  rows: [{ cat: '螺纹钢', spec: SP, weight: 10, pieces: 4, quotePrice: 3100 }] }, it ? { [F_INT]: it } : { [F_INT]: undefined }, x || {});
const go = async (who, ev) => { as(who); return api.main(ev); };
const livePlans = () => S.plans.filter(p => ['rejected', 'canceled'].indexOf(p.status) < 0);

(async () => {
  console.log('\n【d402】U-预付 / 计划防重：业务意图 ID、凭证号、近似重复只提示');

  console.log('\n〇 · 意图 ID 由服务端生成');
  seed();
  as('o-bt'); let r0 = await api.main({ action: OPEN, kind: 'fund' });
  ok(!!(r0 && r0.ok && r0.data && typeof r0.data[F_INT] === 'string' && r0.data[F_INT].length >= 16), 'O-1 开一笔预付：服务端回意图 ID（' + say(r0) + '）　为什么：前端自造的编号换设备带不过去，也证明不了是同一件事');
  const persisted = r0 && r0.ok && r0.data && (S.bizIntents || []).some(d => d._id === r0.data[F_INT] && d.openid === 'o-bt' && d.kind === 'fund');
  ok(!!persisted, 'O-2 意图落库（提交人、种类）　为什么：「持久化」才能在重开页面、换设备、30 天后都认得出');

  console.log('\n一 · 预付：同一意图');
  seed();
  let I = await intent('o-bt', 'fund');
  const R1 = rid();
  let r = await go('o-bt', fund(I, { reqId: R1 }));
  const n1 = FB().length, firstId = r.ok && r.data && ((r.data.batch && r.data.batch.id) || r.data.id);
  ok(r.ok && n1 === 2, '护栏 A-0 第一次提交记上（' + say(r) + '，' + n1 + ' 笔）');
  r = await go('o-bt', fund(I, { reqId: R1 }));
  ok(r.ok && FB().length === n1, 'A-1 同意图、同 reqId 再来（断网重试）：只一笔（' + say(r) + '，' + FB().length + ' 笔）　为什么：第一层 reqId 管同一次提交的重试，要保留');
  r = await go('o-bt', fund(I, { reqId: rid() }));
  const rid2 = r.ok && r.data && ((r.data.batch && r.data.batch.id) || r.data.id);
  ok(r.ok && FB().length === n1, '★ A-2 同意图、换 reqId（重开页面以为没交再交）：仍一笔、回原结果（' + say(r) + '，' + FB().length + ' 笔）　为什么：Codex「同一意图后续提交沿用该 ID」「已办成后再交回原结果」');
  ok(!!firstId && rid2 === firstId, 'A-3 回的就是第一次那一笔（' + firstId + ' / ' + rid2 + '）　为什么：回原结果，不是回一张新单');
  r = await go('o-bt', fund(I, { reqId: rid(), amount: 480000 }));
  ok(FB().length === n1 && !FB().some(b => Number(b.amount) === 480000), 'A-4 意图已办成、金额改了再交：不新建（' + say(r) + '）　为什么：已办成的意图不再办第二件；要另记一笔得开新意图（审核 09-25 定：见规格 §3.2）');
  I = await intent('o-bt', 'fund');
  const R5 = rid();
  r = await go('o-bt', fund(I, { reqId: R5, date: '2026-09-24', amount: 120000 }));
  Object.assign(REC(R5), { code: 'pending', done: undefined, at: new Date(Date.now() - 61000), atMs: Date.now() - 61000 });   // 办了、回话丢了，占位停在 pending 超 60 秒
  const n5 = FB().length;
  r = await go('o-bt', fund(I, { reqId: rid(), date: '2026-09-24', amount: 120000 }));
  ok(isUnknown(r) && FB().length === n5, '★ A-5 同意图上一次结果未明、换 reqId 再交：回结果未明，不再入账（' + say(r) + '，' + n5 + ' → ' + FB().length + ' 笔）　为什么：Codex 第 3 项——没证明原执行不可能再写，不许换号重办；意图层不能成为绕过它的口子');
  // 设计 09-26 复核：#50 / 58 已落——reqRootReply 对「void」和「查无痕迹」都回 none，意图层只许在根那条 code === 'void' 时占用
  seed();
  I = await intent('o-bt', 'fund');
  const R5b = rid();
  await go('o-bt', fund(I, { reqId: R5b, date: '2026-09-23', amount: 130000 }));
  const cfg5b = (S.millstock || []).find(d => d._id === 'CONFIG') || {};
  cfg5b.fundBatches = (cfg5b.fundBatches || []).filter(b => Number(b.amount) !== 130000);   // 造「原执行查不到痕迹」：批次、编号痕迹都抹掉
  ['reqTrail', 'doneReqs'].forEach(f => { if (Array.isArray(cfg5b[f])) cfg5b[f] = cfg5b[f].filter(x => x !== R5b); });
  if (cfg5b.lastReqId === R5b) delete cfg5b.lastReqId;
  Object.assign(REC(R5b), { code: 'error', done: undefined, at: new Date(Date.now() - 61000), atMs: Date.now() - 61000 });
  const n5x = FB().length;
  r = await go('o-bt', fund(I, { reqId: rid(), date: '2026-09-23', amount: 130000 }));
  ok(isUnknown(r) && FB().length === n5x, '★ A-5b 同意图上一次 error、业务上查不到痕迹、换 reqId：仍回结果未明，不入账（' + say(r) + '，' + n5x + ' → ' + FB().length + ' 笔）　为什么：查无痕迹 ≠ 没受理（REQ_VOID_OK 为空，#50）；reqRootReply 回 none 时只有 void 才能占用（设计 09-26 复核）');
  Object.assign(REC(R5b), { code: 'verify' });
  r = await go('o-bt', fund(I, { reqId: rid(), date: '2026-09-23', amount: 130000 }));
  ok(!!(r && !r.ok && r.verify && r.msg === '这一次在等运维核实') && FB().length === n5x, 'A-5c 上一次已转运维核实、同意图换 reqId：回「这一次在等运维核实」，不入账（' + say(r) + '）　为什么：50b 核实期间整条链不办，意图层照回（设计 09-26 复核）');
  seed();
  I = await intent('o-bt', 'fund');
  r = await go('o-a', fund(I, { reqId: rid() }));
  ok(!r.ok && FB().length === 1, 'A-6 拿别人的意图 ID 提交：拒、不记（' + say(r) + '）　为什么：意图绑提交人，和 reqId 同理，不能借别人的编号回放或占用');

  console.log('\n二 · 预付：凭证号');
  seed();
  r = await go('o-bt', fund(await intent('o-bt', 'fund'), { reqId: rid(), [F_REF]: 'HX20260925001' }));
  const n21 = FB().length;
  const r22 = await go('o-bt2', fund(await intent('o-bt2', 'fund'), { reqId: rid(), [F_REF]: ' hx2026 0925001 ' }));
  ok(r.ok && n21 === 2 && !r22.ok && FB().length === 2, '★ B-1 同一凭证号两次（不同意图、不同人、大小写空格不同）：只一笔（' + say(r22) + '）　为什么：Codex「预付优先用外部付款/凭证唯一号」——凭证号是硬去重键');
  ok(!!(r22 && r22.dup && /09-25|2026-09-25/.test(String(r22.msg || '') + JSON.stringify(r22.hit || {}))), 'B-2 被拦时点出已记的那一笔（日期、金额）　为什么：F11「被拦」要点出冲突的那一张，不让人去猜');
  ok(FB().filter(b => String(b[F_REF] || '').replace(/\s/g, '').toUpperCase() === 'HX20260925001').length === 1, 'B-3 那一笔上存着凭证号（规范化后）　为什么：唯一键要落在数据上，不能只在内存比');

  console.log('\n三 · 预付：同额不同凭证（真两笔）');
  seed();
  const c1 = await go('o-bt', fund(await intent('o-bt', 'fund'), { reqId: rid(), [F_REF]: 'HX20260925001' }));
  const Ic2 = await intent('o-bt', 'fund');
  const c2 = await go('o-bt', fund(Ic2, { reqId: rid(), [F_REF]: 'HX20260925002' }));
  if (c2.nearDup) await go('o-bt', fund(Ic2, { reqId: rid(), [F_REF]: 'HX20260925002', [F_DUPOK]: true }));   // 就算提示了，确认后也要两笔
  ok(c1.ok && FB().filter(b => Number(b.amount) === 500000).length === 2,'护栏 C-1 同日同额、凭证号不同：两笔都记上、不合并（' + say(c2) + '，50 万 ' + FB().filter(b => Number(b.amount) === 500000).length + ' 笔）　为什么：Codex「既可能把两笔真实同额款合并」——同额不是同一笔');
  ok(c2.ok && !c2.nearDup, '护栏 C-2 凭证号不同的不弹近似提示（审核 09-25 定：两张外部唯一号不同已证明是两笔，规格 §4.2，请审核定）');
  seed();
  S.millstock[0].fundBatches.push({ id: 'FBx', date: '2026-09-25', amount: 500000, note: '', byName: '人a', at: new Date(Date.now() - 20 * 60000), seq: 1 });
  const c3 = await go('o-bt', fund(await intent('o-bt', 'fund'), { reqId: rid(), [F_REF]: 'HX20260925003' }));
  ok(c3.ok || c3.nearDup, '护栏 C-3 已有同日同额（无凭证）、这次有凭证：不硬拦（' + say(c3) + '）　为什么：不许用「日期＋金额＋经办人＋序号」当硬键');

  console.log('\n四 · 预付：近似重复只提示');
  seed();
  await go('o-bt', fund(await intent('o-bt', 'fund'), { reqId: rid() }));
  const n4 = FB().length;
  const I4 = await intent('o-bt2', 'fund');
  const d1 = await go('o-bt2', fund(I4, { reqId: rid() }));
  ok(!d1.ok && d1.nearDup === true && FB().length === n4, '★ D-1 同日同额、都没凭证、换人换意图：回近似提示标记，先不记（' + say(d1) + '，' + FB().length + ' 笔）　为什么：Codex「近似重复给人工核对提示」——要人看一眼再定');
  ok(!!(d1 && d1.nearDup && d1.msg && String(d1.msg).length <= 40 && d1.similar), 'D-2 提示一句 ≤40 字，带上相近那一笔（' + (d1 && d1.msg ? String(d1.msg).length + ' 字' : '无') + '）　为什么：现场文案要短，点出是哪一笔');
  ok(!(d1 && !d1.ok && !d1.nearDup), '护栏 D-3 不是硬拒（没有只回一句拒绝、无路可走）　为什么：Codex「绝不自动合并」「不能硬拦真实重复」');
  const d4 = await go('o-bt2', fund(I4, { reqId: rid(), [F_DUPOK]: true }));
  ok(d4.ok && FB().length === n4 + 1, '★ D-4 点「仍要新建」（同意图、新 reqId、带确认）：记上第二笔（' + say(d4) + '，' + FB().length + ' 笔）　为什么：真的两笔同额同日要能记');
  const lastB = FB()[FB().length - 1] || {};
  ok(!!(lastB[F_DUPOK] || lastB.dupAck), 'D-5 这一笔留「确认仍要新建」的痕迹（谁、何时、像哪一笔）（审核 09-25 定）　为什么：事后对账能查到这是人确认过的');
  const d6 = await go('o-bt2', fund(I4, { reqId: rid(), [F_DUPOK]: true }));
  ok(FB().length === n4 + 1, 'D-6 「仍要新建」连点两下：还是只多一笔（' + say(d6) + '）　为什么：确认以后照样受意图 ID 管');

  console.log('\n五 · 计划：同一意图 / 近似重复');
  seed();
  let P = await intent('o-s', 'plan');
  r = await go('o-s', plan(P, { reqId: rid() }));
  const pid = r.ok && r.data && r.data.id;
  ok(r.ok && livePlans().length === 1, '护栏 E-0 业务经理提一张（' + say(r) + '）');
  r = await go('o-s', plan(P, { reqId: rid() }));
  ok(r.ok && livePlans().length === 1 && (!r.data || !r.data.id || r.data.id === pid), '★ E-1 同意图、换 reqId 再提：仍一张、回原单（' + say(r) + '，' + livePlans().length + ' 张）　为什么：计划也用意图 ID 防误点（Codex 第 1 项）');
  const P2 = await intent('o-s', 'plan');
  const e2 = await go('o-s', plan(P2, { reqId: rid() }));
  ok(!e2.ok && e2.nearDup === true && livePlans().length === 1, '★ E-2 新意图、内容一样、刚提过：回近似提示标记（' + say(e2) + '）　为什么：Codex「内容相似只能提示」——现在是 3 分钟硬拦，没有「仍要新建」的路');
  ok(!!(e2 && e2.nearDup && e2.msg && String(e2.msg).length <= 40), 'E-3 计划提示一句 ≤40 字、点出那一张');
  const e4 = await go('o-s', plan(P2, { reqId: rid(), [F_DUPOK]: true }));
  ok(e4.ok && livePlans().length === 2, '★ E-4 点「仍要新建」：第二张提上（' + say(e4) + '，' + livePlans().length + ' 张）　为什么：Codex「不能硬拦真实重复计划」');
  seed();
  await go('o-g', plan(await intent('o-g', 'plan'), { reqId: rid() }));
  const e5 = await go('o-h', plan(await intent('o-h', 'plan'), { reqId: rid(), salesManager: '张业务' }));
  ok(e5.ok && !e5.nearDup && !/JH|SH/.test(String(e5.msg || '')), '护栏 E-5 另一家公司提一样的内容：不提示、不露甲公司的单号（' + say(e5) + '）　为什么：近似比对只在本公司 / 本人可见范围内（隔离 1.4）');

  console.log('\n五b · 近似窗口边界（审核 09-25 定：预付同打款日、计划 30 分钟）');
  seed();
  await go('o-bt', fund(await intent('o-bt', 'fund'), { reqId: rid(), date: '2026-09-24' }));
  const n5b = FB().length;
  const d7 = await go('o-bt2', fund(await intent('o-bt2', 'fund'), { reqId: rid(), date: '2026-09-25' }));
  ok(d7.ok && !d7.nearDup && FB().length === n5b + 1, 'D-7 同额、都没凭证、打款日差一天：不提示、直接记（' + say(d7) + '）　为什么：窗口是「同打款日」，隔天同额是常事');
  seed();
  const mins = m => new Date(Date.now() - m * 60000);
  await go('o-s', plan(await intent('o-s', 'plan'), { reqId: rid() }));
  S.plans.forEach(p => { p.createTime = mins(31); });
  const e6 = await go('o-s', plan(await intent('o-s', 'plan'), { reqId: rid() }));
  ok(e6.ok && !e6.nearDup && livePlans().length === 2, 'E-6 同内容、上一张 31 分钟前：不提示、直接提（' + say(e6) + '）　为什么：计划窗口 30 分钟，过了就是新的一单');
  seed();
  await go('o-s', plan(await intent('o-s', 'plan'), { reqId: rid() }));
  S.plans.forEach(p => { p.createTime = mins(25); });
  const e7 = await go('o-s', plan(await intent('o-s', 'plan'), { reqId: rid() }));
  ok(!e7.ok && e7.nearDup === true && livePlans().length === 1, 'E-7 同内容、上一张 25 分钟前：回近似提示（' + say(e7) + '）　为什么：还在 30 分钟窗口里（现在代码只看 3 分钟，会直接提）');

  console.log('\n六 · 没带意图 ID：新前端缺编号；旧前端跟新门槛开关走（审核 09-26 定 5cv ①，更正 5aa「一律请更新」）');
  // 原 G-1 / G-2「没带意图一律回请更新、不给过渡」（审核 09-25 定）已由 5cv ① 更正，拆成下面几条
  seed(); gate(true);
  r = await go('o-bt', fund(null, { reqId: rid() }));
  ok(!r.ok && r.msg === MISS_MSG && FB().length === 1, 'G-1a 新前端（_fv 2）预付带了 reqId 没带意图：回「' + MISS_MSG + '」，不记（' + say(r) + '）　为什么：新前端一定会先开意图，没带就是这次提交不完整，同 50d 缺 reqId（审核 09-26 定 5cv）');
  r = await go('o-s', plan(null, { reqId: rid() }));
  ok(!r.ok && r.msg === MISS_MSG && livePlans().length === 0, 'G-1b 新前端计划没带意图：同上（' + say(r) + '）（审核 09-26 定 5cv）');
  seed(); gate(false);
  r = await go('o-bt', fund(null, OLD));
  ok(!r.ok && r.msg === '系统维护中，稍后再试' && FB().length === 1, 'G-2a 旧前端、开关关着：预付回「系统维护中」、不记（82 · 5ev ③ 甲：写钱的旧前端窗口期停；原草稿「照旧办」写在 82 之前）（' + say(r) + '，' + FB().length + ' 笔）');
  r = await go('o-s', plan(null, OLD));
  ok(r.ok && livePlans().length === 1, 'G-2b 旧前端、开关关着：计划照旧办（' + say(r) + '，' + livePlans().length + ' 张）（审核 09-26 定 5cv）');
  r = await go('o-s', plan(null, OLD));
  ok(!r.ok && /刚提交过一张一样的计划/.test(String(r.msg || '')) && livePlans().length === 1, 'G-2c 旧前端、开关关着、3 分钟内同内容再提：原来的硬拦仍在，不出第二张（' + say(r) + '）　为什么：旧路径没有意图可用，删了硬拦就一点防误点都没了（审核 09-26 定 5cv）');
  seed(); gate(true);
  r = await go('o-bt', fund(null, OLD));
  ok(!r.ok && r.msg === UPDATE_MSG && FB().length === 1, 'G-2d 旧前端、开关开着：预付回「' + UPDATE_MSG + '」，不记（' + say(r) + '）（审核 09-26 定 5cv）');
  r = await go('o-s', plan(null, OLD));
  ok(!r.ok && r.msg === UPDATE_MSG && livePlans().length === 0, 'G-2e 旧前端、开关开着：计划回「' + UPDATE_MSG + '」，不建（' + say(r) + '）（审核 09-26 定 5cv）');
  gate(true);
  seed();
  const Iv = await intent('o-bt', 'fund');
  r = await go('o-bt', fund(Iv, { reqId: rid(), [F_INT]: 'x' }));
  ok(!r.ok && FB().length === 1, 'G-3 意图 ID 格式不对 / 服务端没发过：拒、不记（' + say(r) + '）　为什么：意图 ID 只认服务端发的');

  seed(); S.__missing = ['bizIntents']; delete S.bizIntents;
  r = await go('o-bt', fund('IT' + require('crypto').randomBytes(16).toString('hex'), { reqId: rid() }));
  S.__missing = [];
  ok(!r.ok && r.msg === '暂时办不了，请稍后再试' && FB().length === 1, 'G-4 意图集合线上没建 / 读不出：回「暂时办不了，请稍后再试」，不记（' + say(r) + '）　为什么：失败关闭，同 reqResults 集合没建（50）、55 系统忙（设计 09-26 复核）');

  console.log('\n六b · 查重读失败：失败关闭（审核 09-26 定 5cv ②，并进 64）');
  seed();
  await go('o-s', plan(await intent('o-s', 'plan'), { reqId: rid(), schemeCode: 'KH-0925-01' }));
  const n65 = livePlans().length;
  FAULT = { col: 'plans', when: w => w.extCode !== undefined, hits: 0 };
  r = await go('o-s', plan(await intent('o-s', 'plan'), { reqId: rid(), schemeCode: 'KH-0925-01' }));
  const hit5 = FAULT.hits; FAULT = null;
  ok(n65 === 1 && hit5 > 0, '前提 G-5 客户编号查重那一次读真的坏了（打中 ' + hit5 + ' 次）　为什么：故障没打进去，下面这条绿了也不算数');
  ok(!r.ok && r.msg === DOWN_MSG && livePlans().length === n65, '★ G-5 同客户同编号、查重读失败：回「' + DOWN_MSG + '」，不建第二张（' + say(r) + '，' + n65 + ' → ' + livePlans().length + ' 张）　为什么：现在 count 出错当「没重复」放行（actSubmitPlan extCode 段），同编号会出两张；55 口径失败关闭（审核 09-26 定 5cv）');
  seed();
  await go('o-s', plan(await intent('o-s', 'plan'), { reqId: rid() }));
  const n66 = livePlans().length;
  // 只坏「按内容比对」的读：按人 / 按公司 / 按总吨数 / 按时间找相近的那一种（现码 3 分钟那条是 _openid + totalWeight）。
  // 不碰库存占用（status locked / issuing）、发号查撞号（schemeCode）、按单取（_id）、客户编号（extCode，上一条管）。代码的比对读换了条件就改这里
  FAULT = { col: 'plans', when: w => w._id === undefined && w.schemeCode === undefined && w.extCode === undefined
    && (w.totalWeight !== undefined || w.createTime !== undefined || w.companyKey !== undefined || w._openid !== undefined), hits: 0 };
  r = await go('o-s', plan(await intent('o-s', 'plan'), { reqId: rid() }));
  const hit6 = FAULT.hits; FAULT = null;
  ok(n66 === 1 && hit6 > 0, '前提 G-6 近似比对那一次读真的坏了（打中 ' + hit6 + ' 次）');
  ok(!r.ok && r.msg === DOWN_MSG && !r.nearDup && livePlans().length === n66, '★ G-6 新意图同内容、近似比对读失败：回「' + DOWN_MSG + '」，不建、也不是跳过提示直接办（' + say(r) + '，' + n66 + ' → ' + livePlans().length + ' 张）　为什么：读不出就不知道有没有相近的，放过去等于没提示（审核 09-26 定 5cv）');

  console.log('\n七 · 第一层（reqId / 墓碑）照旧');
  seed();
  const K7 = rid(), I7 = await intent('o-bt', 'fund');
  await go('o-bt', fund(I7, { reqId: K7 }));
  r = await go('o-bt', fund(I7, { reqId: K7, amount: 1 }));
  ok(!r.ok && r.msg === '这次提交的内容和上次不一样，请重新提交' && FB().length === 2, '护栏 H-1 同 reqId 换内容：照旧拒（' + say(r) + '）　为什么：reqId 五样核对是另一层，Codex 要保留');
  Object.assign(REC(K7), { at: new Date(Date.now() - 31 * 86400000), atMs: Date.now() - 31 * 86400000 });
  as(''); await api.main({ Type: 'Timer', nowMs: Date.now() });
  r = await go('o-bt', fund(I7, { reqId: K7 }));
  ok(REC(K7).tomb === true && FB().length === 2, '护栏 H-2 第 31 天同 reqId 迟到：墓碑挡住、不重办（' + say(r) + '）');
  r = await go('o-bt', fund(I7, { reqId: rid() }));
  ok(FB().length === 2, '★ H-3 第 31 天同意图换 reqId：仍不重办（' + say(r) + '，' + FB().length + ' 笔）　为什么：意图 ID 是永久业务去重键，不跟 reqResults 30 天走');

  console.log('\n（openIntent 没有、用本地假编号顶的次数：' + noOpen + '）');
  console.log('\n合计 ' + good + ' ✅ / ' + bad + ' ❌');
  console.log(bad ? '❌ d402 有 ' + bad + ' 处不对' : '✅ d402 全部通过');
  process.exit(bad ? 1 : 0);
})();
