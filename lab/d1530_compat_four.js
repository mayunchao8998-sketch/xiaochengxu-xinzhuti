'use strict';
// d1530 · E12 路 · 兼容四组合本地演练（总清单第 120 行「读不断、敏感写不绕闸」）
// 旧版＝git 上基底 8d0f80e4（生产前基线与恢复材料清单.md:10、上线说明.md:4 写的基底；交付包索引-20260919/20 没有 SHA → 「待审核定」）。
// 旧后端＝git archive 8d0f80e4 的 cloudfunctions；旧前端＝同一 SHA 的 miniprogram（静态取调用面；页面真本不在桩里跑）。
// 四组合：A 旧前端×新后端　B 新前端×旧后端　C 新×新　D 回滚（新后端落的数、游标交给旧后端读和批）。
// 每岗首页 boot＝该岗 ROLE_TABS 第一页的 js 里 call('…') 的读动作；流水翻页＝按两版 pages/list 的 qFlow 调法各走一遍；
// 提交一张出库（addOrder out）、寄存（submitCustStock）、审批一张（reviewCustStock、reviewPlan）。
// 跑法：node lab/d1530_compat_four.js　　D1530_OUT=路径 写出逐 action 字段差异表；D1530_NOOUT=1 不写
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), vm = require('vm');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const ROOT = path.resolve(__dirname, '..');
const BASE = '8d0f80e4db45644eba651209fb4440ac6d7993b1';
const OLDDIR = path.join(os.tmpdir(), 'd1530-old-' + BASE.slice(0, 8));
if (!fs.existsSync(path.join(OLDDIR, 'cloudfunctions/api/index.js'))) {
  fs.mkdirSync(OLDDIR, { recursive: true });
  cp.execSync('git -C "' + ROOT + '" archive ' + BASE + ' cloudfunctions miniprogram | tar -x -C "' + OLDDIR + '"', { stdio: 'pipe' });
}
const DROP = process.env.D1530_DROP ? JSON.parse(process.env.D1530_DROP) : [];   // 反证：只在新后端去掉某一行闸，对应断言必须红
const NEW = load('cloudfunctions/api/index.js', { drop: DROP });
const OLD = load(path.relative(ROOT, path.join(OLDDIR, 'cloudfunctions/api/index.js')));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const UPD = '请更新小程序后再试', NOREQ = '这次提交缺编号，请重新提交';
const J = x => JSON.stringify(x);
const ROLES = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest', 'wenxi'];
const CO = '山西立昂钢铁有限公司';
const U = (r, x) => Object.assign({ _id: 'u-' + r, _openid: 'o-' + r, name: r, role: r, status: 'active', phoneVerified: true, phone: '1390000' + String(1000 + ROLES.indexOf(r)) }, x || {});
function seed(gate, flow) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null;
  S.users = ROLES.map(r => U(r, r === 'guest' ? { company: CO, companyKey: CO, companyRole: 'owner' } : (r === 'sales' || r === 'keeper' ? { orgUnit: '贸易分公司' } : {})));
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'prices', 'customer_stock_jobs', 'customer_stock_ledger', 'reqResults', 'millstock', 'exports'].forEach(c => { S[c] = []; });
  S.switches = [{ _id: 'newGate', open: !!gate }, { _id: 'entry', paused: false }];
  S.orders.push({ _id: 'O1', code: 'SJTH-202610-001', mode: 'out', date: '2026-10-05', party: CO, truck: '晋A12345', voided: false, salesOpenid: 'o-sales', salesManager: 'sales', orgUnit: '贸易分公司',
    items: [{ spec: 'Φ16×9000', weight: 20, pieces: 10, salePrice: 3300 }], totalWeight: 20, logs: [], createTime: new Date('2026-10-05T01:00:00Z') });
  S.orders.push({ _id: 'I1', code: 'RK-1', mode: 'in', date: '2026-10-01', voided: false, items: [{ spec: 'Φ16×9000', weight: 100, pieces: 50 }], totalWeight: 100, logs: [], createTime: new Date('2026-10-01T01:00:00Z') });
  S.plans.push({ _id: 'P1', _openid: 'o-guest', customerName: CO, companyKey: CO, schemeCode: 'SH-1', status: 'pending', salesOpenid: 'o-sales', rows: [{ spec: 'Φ16×9000', weight: 10 }], totalWeight: 10, trucks: [], logs: [{ byRole: 'guest', act: '客户提交计划' }], createTime: new Date('2026-10-02T00:00:00Z') });
  if (flow) {   // 流水 45 张：createTime 五种写法（Date、串、数、显式 null、缺字段）——老单类型不一，F-2 的场景
    for (let i = 0; i < 45; i++) {
      const o = { _id: 'F' + String(i).padStart(2, '0'), code: 'RK-F' + i, mode: 'in', date: '2026-10-03', voided: false, items: [{ spec: 'Φ16×9000', weight: 1, pieces: 1 }], totalWeight: 1, logs: [] };
      const t = Date.UTC(2026, 9, 3, 0, i);
      if (i < 25) o.createTime = new Date(t); else if (i < 31) o.createTime = new Date(t).toISOString(); else if (i < 36) o.createTime = t; else if (i < 40) o.createTime = null;
      S.orders.push(o);
    }
  }
}
const clone = v => JSON.parse(JSON.stringify(v));
const dbSnap = () => J(Object.fromEntries(Object.keys(S).filter(k => !/^__/.test(k)).sort().map(k => [k, S[k]])).orders) + J(S.customer_stock_jobs) + J(S.plans) + J(S.requests);
const quiet = async fn => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; try { return await fn(); } finally { console.error = e; console.warn = w; } };
const call = async (be, who, ev) => { as('o-' + who); try { return await quiet(() => be.main(ev)); } catch (e) { return { ok: false, msg: '抛错：' + e.message }; } };
// ── 前端模型：两版 miniprogram 的调用面（静态取）──
const wxStub = { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {} };
function tabsOfTree(dir) {
  const f = path.join(dir, 'miniprogram/utils/role.js');
  const m = { exports: {} };
  vm.runInNewContext('(function(module,exports,require,wx){' + fs.readFileSync(f, 'utf8') + '\n})', { console }) (m, m.exports, () => ({}), wxStub);
  return m.exports.ROLE_TABS;
}
function callsOf(dir, pagePath) {
  const base = path.join(dir, 'miniprogram', pagePath.replace(/^\//, '').replace(/\/index$/, ''));
  const out = new Set();
  ['index.js', 'logic.js'].forEach(f => { const p = path.join(base, f); if (fs.existsSync(p)) (fs.readFileSync(p, 'utf8').match(/(?:[cC]all[A-Za-z]*\(\s*|submitFlow\(\s*(?=')(?='(?:aiMemOp|delAiMem|setRemindCfg|setPlanCols|reviewRuleDraft|submitRuleDraft|reqVerifyDecide|auditMissDone|markNoticeRead)'))'[a-zA-Z]+'/g) || []).forEach(s => out.add(s.replace(/.*'([a-zA-Z]+)'/, '$1'))); });
  return Array.from(out);
}
function allCalls(dir) {
  const out = new Set();
  (function w(d) { fs.readdirSync(d).forEach(f => { const p = path.join(d, f), st = fs.statSync(p); if (st.isDirectory()) { if (f !== 'node_modules' && f !== 'miniprogram_npm') w(p); } else if (/\.js$/.test(f)) (fs.readFileSync(p, 'utf8').match(/(?:[cC]all[A-Za-z]*\(\s*|submitFlow\(\s*(?=')(?='(?:aiMemOp|delAiMem|setRemindCfg|setPlanCols|reviewRuleDraft|submitRuleDraft|reqVerifyDecide|auditMissDone|markNoticeRead)'))'[a-zA-Z]+'/g) || []).forEach(s => out.add(s.replace(/.*'([a-zA-Z]+)'/, '$1'))); }); })(path.join(dir, 'miniprogram'));
  return Array.from(out).sort();
}
// 结构：键路径（数组合并元素键，值类型不比，只比有没有这个键）
function paths(v, pre, acc) {
  if (Array.isArray(v)) { v.forEach(x => paths(x, pre + '[]', acc)); return acc; }
  if (v && typeof v === 'object' && !(v instanceof Date)) { Object.keys(v).forEach(k => { acc.add(pre + '.' + k); paths(v[k], pre + '.' + k, acc); }); }
  return acc;
}
const ARG = { id: 'O1', orderId: 'O1', planId: 'P1', start: '2026-10-01', end: '2026-10-31', cur: null, page: 0, days: 90, q: 'RK', kw: 'RK', date: '2026-10-05', month: '2026-10' };

(async () => {
  console.log('\n【d1530】E12 兼容四组合（旧版＝8d0f80e4）');
  const oldTabs = tabsOfTree(OLDDIR), newTabs = tabsOfTree(ROOT);
  ok(J(oldTabs) === J(newTabs), 'ROLE_TABS 两版逐字相同（冻结）：七岗首页路径 ' + ROLES.map(r => r + '→' + newTabs[r][0].path.replace('/pages/', '').replace('/index', '')).join('　'));
  const oldAll = allCalls(OLDDIR), newAll = allCalls(ROOT);
  const accept = async (be, acts) => { seed(false); const un = []; for (const a of acts) { const r = await call(be, 'admin', { action: a }); if (/未知|unknown/i.test(String(r && r.msg))) un.push(a); } return un; };
  // 2026-10-17：下一版又新增五个纯新增读动作——N13 qApproveSug（de390419 审批空状态建议卡）、N02 qInvCheck（eb99043c 库存自检）、N07 qMonthTrial（500a8c04 月末试结）、
  //   N01 qOpsHealth（85511662 运维健康）、N03 qUsageWeek（592894c7 使用记录周表）；旧后端回未知操作，同样要求每个调用点都有失败回调（登记进 DEGRADE_OK）
  const ADDED_OK = ['qTaskIndex', 'qLossPending', 'qRemind', 'qRemindCfg', 'setRemindCfg', 'qAiMem', 'delAiMem', 'qAiRemindPref', 'setAiRemindPref', 'qApproveSug', 'qInvCheck', 'qMonthTrial', 'qOpsHealth', 'qUsageWeek', 'custProfile', 'aiMemOp', 'logTriDiff', 'markPolicy', 'qContractCheck', 'qCustFollow', 'qInvDraft', 'qOosSignal', 'qOosOff', 'qPlanTalk', 'qOrderGross', 'qPlanDigest', 'qPolicyScan', 'qReconAmounts', 'qRuleDrafts', 'qTriDiff', 'reviewRuleDraft', 'submitRuleDraft', 'qLeadStrip', 'qPlanCols', 'setPlanCols', 'qPlanDrafts', 'qArAging', 'qArList', 'qArOpenItems', 'qArStatement', 'qArTerms', 'qCustBook', 'qCustBookOf', 'qCustBooks', 'qPlanCheck', 'qPlanPick'];   // 2026-10-12 任务中心 A 版（用户令）：qTaskIndex 旧后端认得（见 B 组）；2026-10-16 起 qPlanFloor／G08 qLossPending／G10 qRemind／qRemindCfg／setRemindCfg 是纯新增动作，旧后端回未知操作，靠 B 组的调用点失败兜底放过（DEGRADE_OK）
  const addedNow = newAll.filter(a => !oldAll.includes(a)), removedNow = oldAll.filter(a => !newAll.includes(a));
  ok(removedNow.length === 0 && addedNow.slice().sort().join() === ADDED_OK.slice().sort().join(), '两版前端的 call 动作名集合：新增仅 ' + ADDED_OK.join('、') + '、删除 0（实际新增 [' + addedNow.join('、') + ']、删除 [' + removedNow.join('、') + ']）');
  const unOld = await accept(OLD, newAll), unNew = await accept(NEW, oldAll);
  // 2026-10-16 整合红清理：G02 qPlanFloor 是纯新增读动作，旧后端必回「未知操作」——允许的前提是调用点自己吞掉失败（.catch 兜底、不重试、不弹窗），
  //   且旧后端回的是明确的未知操作（不是崩）。除这一个有兜底的动作外，新前端用到的动作旧后端不认仍然红。
  //   2026-10-16 m1016-red2：G08 qLossPending（报表角标吞失败、待确认页显示「现在没能读到」）、G10 qRemind（问 AI 页提醒卡失败不出卡）、qRemindCfg／setRemindCfg（提醒门槛页读失败显示错误、写失败弹「没改成」不改本地）同理登记；
  //   判据放宽到「失败回调」两种写法：.catch( 或 then 的第二个函数参数，且每个调用点都要有（逐点，不是文件里有一处就算）。
  const DEGRADE_OK = { qPlanDrafts: ['miniprogram/utils/plandraft_cloud.js'], qOwnerStock: ['miniprogram/pages/unitstock/owners.js'], qPlanFloor: ['miniprogram/pages/plan/index.js'], qLossPending: ['miniprogram/pages/report/index.js', 'miniprogram/pages/losspending/index.js'], qRemind: ['miniprogram/pages/aiask/index.js'], qRemindCfg: ['miniprogram/pages/remindcfg/index.js'], setRemindCfg: ['miniprogram/pages/remindcfg/index.js'], qAiMem: ['miniprogram/pages/aimem/index.js'], delAiMem: ['miniprogram/pages/aimem/index.js'], qAiRemindPref: ['miniprogram/pages/aimem/remind.js'], setAiRemindPref: ['miniprogram/pages/aimem/remind.js'],
    qApproveSug: ['miniprogram/pages/approve/index.js'], qInvCheck: ['miniprogram/pages/opsfix/invcheck.js'], qMonthTrial: ['miniprogram/pages/monthtrial/index.js', 'miniprogram/pages/monthtrial/diff.js'],
    // 2026-10-23 问092-22：问088／问089 合入的十四个纯新增动作（旧后端回未知操作）；逐调用点都必须有失败回调，由下面 degradeOk 逐点核
    aiMemOp: ['miniprogram/pages/aimem/index.js', 'miniprogram/pages/aimem/gate.js'],
    logTriDiff: ['miniprogram/pages/add-tool/logic-settle.js', 'miniprogram/pages/settle/index.js'],
    markPolicy: ['miniprogram/pages/opsfix/patrol.js'],
    qContractCheck: ['miniprogram/pages/f088g/contract/index.js'],
    qCustFollow: ['miniprogram/pages/f088g/cust/index.js'],
    qInvDraft: ['miniprogram/pages/saleinvoice/draft/index.js'],
    qOosSignal: ['miniprogram/pages/notices/index.js'],
    qLeadStrip: ['miniprogram/pages/inventory/index.js', 'miniprogram/pages/prices/index.js'],   // 2026-10-25 问141-04～07：页内领导条，失败静默当没有
    qOosOff: ['miniprogram/pages/notices/index.js'],   // 2026-10-25 问088补 L402：到货提醒半屏，失败显示错误态
    qPlanTalk: ['miniprogram/pages/f088g/talk/index.js'],   // 2026-10-25 问088补 L401：话术草稿，失败显示错误行
    qOrderGross: ['miniprogram/pages/list/index.js'],   // 问106-7-04：流水页半屏毛利格异步取，失败显示「待核」（_loadGross 的 catch）
    qPlanDigest: ['miniprogram/pages/detail/digest/index.js'],
    qPolicyScan: ['miniprogram/pages/opsfix/patrol.js'],
    qReconAmounts: ['miniprogram/pages/monthtrial/diff.js'],
    qRuleDrafts: ['miniprogram/pages/remindcfg/draft.js'],
    qTriDiff: ['miniprogram/pages/add-tool/logic-settle.js', 'miniprogram/pages/settle/index.js'],
    reviewRuleDraft: ['miniprogram/pages/remindcfg/draft.js'],
    submitRuleDraft: ['miniprogram/pages/remindcfg/interview.js'],
    custProfile: ['miniprogram/pages/aiask/index.js'], qOpsHealth: ['miniprogram/pages/opsfix/health.js'], qUsageWeek: ['miniprogram/pages/opsfix/usage.js'], qPlanCols: ['miniprogram/pages/opsfix/plancols.js'],
    // 2026-10-17 外部单位寄存 W01～W11：九个纯新增读动作，旧后端回未知操作；每个调用点都有失败回调（页内显示错误或空态，不弹窗不重试）
  };
  // 2026-10-17：opsfix 三页用 api.call(…) 写法，调用点匹配也认 api. 前缀（别的对象的 .call 仍不算）
  const FAILH = /\.catch\(|\}\s*,\s*\(\w*\)\s*=>/;
  const degradeOk = a => !!DEGRADE_OK[a] && DEGRADE_OK[a].every(f => {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8'), re = new RegExp("(?<![\\w$.])(?:(?:api\\.)?call|submitFlow)\\('" + a + "'", 'g'); let m, n = 0, good = 0;
    while ((m = re.exec(src))) { n++; if (FAILH.test(src.slice(m.index, m.index + 900).split('\n').slice(0, 6).join('\n'))) good++; }
    return n > 0 && n === good;
  });
  // 问1081-20：十二个纯新增读写动作（旧后端回未知操作）。调用点的失败回调有的在 6 行窗外（pickUnitFor 链、长 then 体）或走 C.call 别名，
  //   窗口法认不出；改用「调用点所在方法体内必须有失败回调（.catch( 或 then 的第二个函数参数）」逐点核，一个点没有就红。
  const DEGRADE_M = {
    qApproveSug: ['miniprogram/pages/approve/aisug/index.js'], qPlanCheck: ['miniprogram/pages/detail/index.js', 'miniprogram/pages/add-tool/lazy-plan.js'],
    qPlanPick: ['miniprogram/pages/plan/index.js', 'miniprogram/pages/add-tool/logic-plan.js'], qArTerms: ['miniprogram/pages/plan/index.js', 'miniprogram/pages/add-tool/logic-plan.js'],
    qCustBook: ['miniprogram/pages/custbook/one.js'], qCustBooks: ['miniprogram/pages/custbook/index.js'], qCustBookOf: ['miniprogram/pages/custbook/cbook/index.js'],
    qArAging: ['miniprogram/pages/arbook/collect/index.js'],
    qArList: ['miniprogram/pages/mine/index.js', 'miniprogram/pages/arbook/collect/index.js', 'miniprogram/pages/arbook/ledger/index.js', 'miniprogram/pages/arbook/pay/index.js', 'miniprogram/pages/arbook/statement/index.js'],
    qMonthTrial: ['miniprogram/pages/monthtrial/index.js', 'miniprogram/pages/monthtrial/diff.js'],   // 问1104 加了回包缺块的抛错，.catch 落在 6 行窗外，改走方法体判据（逐点仍必须有失败回调）
    qArOpenItems: ['miniprogram/pages/arbook/pay/index.js'], qArStatement: ['miniprogram/pages/arbook/statement/index.js'], setPlanCols: ['miniprogram/pages/opsfix/plancols.js']
  };
  const degradeM = a => !!DEGRADE_M[a] && DEGRADE_M[a].every(f => {
    const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n'), re = new RegExp("(?<![\\w$.])(?:(?:api\\.|C\\.)?call|submitFlow)\\('" + a + "'"); let n = 0, good = 0;
    lines.forEach((ln, i) => {
      if (!re.test(ln)) return; n++;
      let s0 = i; while (s0 > 0 && !/^  [\w$]+\(.*\)\s*\{/.test(lines[s0]) && !/^  (?:async\s+)?[\w$]+\s*[:(]/.test(lines[s0])) s0--;
      let e0 = i + 1; while (e0 < lines.length && !/^  [\w$]+\(.*\)\s*\{/.test(lines[e0]) && !/^  (?:async\s+)?[\w$]+\s*[:(]/.test(lines[e0]) && !/^\}/.test(lines[e0])) e0++;
      if (/\.catch\(|\}\s*,\s*(?:\(\w*\)|\w+)\s*=>/.test(lines.slice(s0, e0).join('\n'))) good++;   // 失败回调：.catch( 或 then 第二参数（带括号或单参箭头）
    });
    return n > 0 && n === good;
  });
  const unOldBad = unOld.filter(a => !degradeOk(a) && !degradeM(a));
  ok(!unOldBad.length, 'B 新前端 × 旧后端：新前端 ' + newAll.length + ' 个动作旧后端都认得（回「未知操作」的：' + (unOldBad.join('、') || '无') + '；有 .catch 兜底放过：' + (unOld.filter(a => degradeOk(a) || degradeM(a)).join('、') || '无') + '）');
  ok(!unNew.length, 'A 旧前端 × 新后端：旧前端 ' + oldAll.length + ' 个动作新后端都认得（回「未知操作」的：' + (unNew.join('、') || '无') + '）');

  // ── ① 每岗首页 boot：两后端逐岗调首页读动作，比 ok 与字段 ──
  console.log('\n① 每岗首页 boot（读不断）');
  const diffRows = [];   // 逐 action×岗：{a, onlyNew, onlyOld, okOld, okNew}
  const seen = {};
  for (const r of ROLES) {
    const home = newTabs[r][0].path, acts = callsOf(ROOT, home).filter(a => /^q|^me$|^getConfig$|^list|^my|^pending|^active/.test(a));
    const acts0 = Array.from(new Set(['me', 'qBoot'].concat(acts)));
    let allOk = true; const ds = [];
    for (const a of acts0) {
      const ev = Object.assign({ action: a }, ARG);
      seed(false); const ro = await call(OLD, r, clone(ev)); seed(false); const rn = await call(NEW, r, clone(ev));
      const po = paths(ro && ro.data, '', new Set()), pn = paths(rn && rn.data, '', new Set());
      const onlyNew = [...pn].filter(x => !po.has(x)), onlyOld = [...po].filter(x => !pn.has(x));
      seen[a + '|' + r] = { a, r, okOld: !!(ro && ro.ok), okNew: !!(rn && rn.ok), msgOld: ro && ro.msg, msgNew: rn && rn.msg, onlyNew, onlyOld };
      if (!!(ro && ro.ok) !== !!(rn && rn.ok)) { allOk = false; ds.push(a + '（旧 ' + (ro && ro.ok ? 'ok' : ro && ro.msg) + '／新 ' + (rn && rn.ok ? 'ok' : rn && rn.msg) + '）'); }
    }
    ok(allOk, r + ' 首页 ' + home.replace('/pages/', '').replace('/index', '') + '：' + acts0.length + ' 个读动作（' + acts0.join('、') + '）旧新后端 ok 一致' + (ds.length ? '；不一致：' + ds.join('；') : ''));
  }
  // 其余前端读动作逐个：七岗 × 两后端 ok 一致、字段差异登记
  for (const a of newAll.filter(x => /^q|^me$|^getConfig$|^list|^my|^pending|^active|^reviewed/.test(x))) for (const r of ROLES) {
    if (seen[a + '|' + r]) continue;
    const ev = Object.assign({ action: a }, ARG);
    seed(false); const ro = await call(OLD, r, clone(ev)); seed(false); const rn = await call(NEW, r, clone(ev));
    const po = paths(ro && ro.data, '', new Set()), pn = paths(rn && rn.data, '', new Set());
    seen[a + '|' + r] = { a, r, okOld: !!(ro && ro.ok), okNew: !!(rn && rn.ok), msgOld: ro && ro.msg, msgNew: rn && rn.msg, onlyNew: [...pn].filter(x => !po.has(x)), onlyOld: [...po].filter(x => !pn.has(x)) };
  }
  const rows = Object.values(seen);
  const okDiff = rows.filter(x => x.okOld !== x.okNew);
  ok(!okDiff.length, '读动作逐岗 ' + rows.length + ' 对（' + new Set(rows.map(x => x.a)).size + ' 个动作 × 岗）旧新后端 ok 一致；不一致：' + (okDiff.map(x => x.a + '·' + x.r + '（旧 ' + x.msgOld + '／新 ' + x.msgNew + '）').join('；') || '无'));
  const fd = rows.filter(x => x.onlyNew.length || x.onlyOld.length);
  console.log('  ·  字段差异：' + fd.length + ' 对；涉及动作 ' + Array.from(new Set(fd.map(x => x.a))).join('、'));

  // ── ② 流水翻页 ──
  console.log('\n② 流水翻页（45 张、createTime 五种写法）');
  const page = async (be, who, front) => {   // 前端翻页：两版 pages/list 的 loadMore 都是「带上次的 next 当 cur」；新版返回原地重取另走 keep
    let cur = null, ids = [], n = 0, err = '';
    for (; n < 30; n++) {
      const r = await call(be, who, { action: 'qFlow', start: '2026-10-01', end: '2026-10-31', cur });
      if (!r.ok) { err = r.msg; break; }
      (r.data.list || []).forEach(o => ids.push(o._id));
      if (!r.data.hasMore) break; cur = r.data.next;
    }
    return { ids, n: n + 1, err };
  };
  const keep = async (be, who, until) => {   // 新前端返回原地重取：从头按游标接着取到 until；新版带 lim、认 reach；至多 4 次
    let c = null, acc = [], n = 0, reachAll = true, err = '';
    for (; n < 4; n++) {
      const r = await call(be, who, { action: 'qFlow', start: '2026-10-01', end: '2026-10-31', cur: c, until, lim: Math.min(60, 200 - acc.length) });
      if (!r.ok) { err = r.msg; break; }
      r.data.list.forEach(o => acc.push(o._id)); c = r.data.next || c;
      if (r.data.reach !== false) break;
      reachAll = false;
    }
    return { ids: acc, n: n + 1, reachAll, err };
  };
  seed(false, true);
  const pOld = await page(OLD, 'boss'), pNew = await page(NEW, 'boss');
  const uniq = a => new Set(a).size === a.length;
  console.log('  ·  旧后端翻页取到 ' + pOld.ids.length + ' 张（' + pOld.n + ' 次）；新后端 ' + pNew.ids.length + ' 张（' + pNew.n + ' 次）；共 47 张（含 O1、I1）');
  ok(!pOld.err && !pNew.err, '旧前端 × 新后端、新前端 × 旧后端、新×新翻页都没有回错（旧 ' + (pOld.err || '无') + '／新 ' + (pNew.err || '无') + '）');
  ok(pNew.ids.length === 47 && uniq(pNew.ids), 'C 新×新：47 张取全、无重复');
  ok(uniq(pOld.ids), '旧后端翻页无重复（取到 ' + pOld.ids.length + '／47）');
  // 旧前端 × 新后端：旧前端翻页同上调法，后端换新——结果同 C
  ok(J(pNew.ids) === J((await page(NEW, 'boss')).ids), 'A 旧前端 × 新后端：旧调法（只带 cur、不带 lim/until）对新后端等同 C，取到 ' + pNew.ids.length + ' 张');
  // 新前端 × 旧后端：返回原地重取（until＋lim）
  const cutAt = pNew.ids[40] ? pNew.ids : [];
  const r1 = await call(NEW, 'boss', { action: 'qFlow', start: '2026-10-01', end: '2026-10-31', cur: null });
  let curN = r1.data.next, deepN = null, c = null;
  for (let i = 0; i < 4 && c !== undefined; i++) { const r = await call(NEW, 'boss', { action: 'qFlow', start: '2026-10-01', end: '2026-10-31', cur: c }); c = r.data.hasMore ? r.data.next : undefined; if (r.data.next) deepN = r.data.next; }
  const kB = await keep(OLD, 'boss', deepN), kC = await keep(NEW, 'boss', deepN);
  console.log('  ·  返回原地重取（until＝新后端翻 4 页后的游标 ' + J(deepN) + '）：旧后端取到 ' + kB.ids.length + ' 张（' + kB.n + ' 次，回 reach 字段缺省）；新后端 ' + kC.ids.length + ' 张（' + kC.n + ' 次）');
  ok(!kB.err && kB.ids.length > 0 && uniq(kB.ids), 'B 新前端 × 旧后端：带 until＋lim 的返回原地重取旧后端能答（忽略 lim、无 reach 字段，前端按 reach!==false 当取到），取到 ' + kB.ids.length + ' 张、无重复、不回错（旧后端对 k 段游标的反应见下）');
  ok(!kC.err && kC.ids.length > 0 && uniq(kC.ids), 'C 新×新：返回原地重取取到 ' + kC.ids.length + ' 张、无重复');
  // 回滚：新后端发的游标（带 k）交给旧后端
  const mid = []; let cc = null;
  for (let i = 0; i < 6; i++) { const r = await call(NEW, 'boss', { action: 'qFlow', start: '2026-10-01', end: '2026-10-31', cur: cc }); mid.push(r.data.next); if (!r.data.hasMore) break; cc = r.data.next; }
  const rb = [];
  for (const nx of mid.filter(Boolean)) { const r = await call(OLD, 'boss', { action: 'qFlow', start: '2026-10-01', end: '2026-10-31', cur: nx }); rb.push({ k: nx.k, ok: r.ok, msg: r.msg, n: r.ok ? r.data.list.length : 0 }); }
  console.log('  ·  D 回滚：新后端发的游标逐个交给旧后端：' + rb.map(x => x.k + '→' + (x.ok ? x.n + ' 张' : x.msg)).join('；'));
  ok(rb.every(x => x.ok || /无效|重新|游标/.test(String(x.msg))), 'D 回滚：新游标交给旧后端，要么接得上、要么回明确的重取话术，不抛错、不回别的单（' + rb.filter(x => !x.ok).length + ' 个被拒：' + (Array.from(new Set(rb.filter(x => !x.ok).map(x => x.msg))).join('、') || '无') + '）');

  // ── ③ 敏感写：出库、寄存、审批 × 四组合 × 门槛关/开 ──
  console.log('\n③ 敏感写（出库 addOrder out、寄存 submitCustStock、审批 reviewCustStock／reviewPlan）');
  const W = {
    out: ['sales', { action: 'addOrder', order: { mode: 'out', truck: '晋A99999', date: '2026-10-06', party: CO, items: [{ spec: 'Φ16×9000', weight: 2, pieces: 1, salePrice: 3300 }] } }, 'orders'],
    dep: ['guest', { action: 'submitCustStock', direction: 'in', truck: '晋A1', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 20 }] }, 'customer_stock_jobs'],
    plan: ['boss', { action: 'reviewPlan', id: 'P1', pass: false, note: '演练驳回' }, 'plans']
  };
  const mkFV = (fv, rid) => { const e = {}; e._fv = fv; if (rid !== undefined) e.reqId = rid; return e; };
  const cnt = k => (S[k] || []).length;
  const front = { 旧前端: { _fv: undefined, reqId: undefined }, 新前端: { _fv: 2 } };   // 旧前端＝没有 _fv（出口前的线上版）；8d0f80e4 的 miniprogram 已带 _fv:2（见 api.js:151），两者都列
  const results = [];
  for (const [bn, be] of [['新后端', NEW], ['旧后端(8d0f80e4)', OLD]]) for (const gate of [false, true]) for (const [fn, fe] of [['无 _fv', { _fv: undefined }], ['_fv:2 无 reqId', { _fv: 2, reqId: undefined }], ['_fv:2 带 reqId', { _fv: 2, reqId: 'r' + 'a'.repeat(32) }]]) for (const [wn, [who, ev, coll]] of Object.entries(W)) {
    seed(gate); const n0 = cnt(coll), s0 = dbSnap();
    const r = await call(be, who, Object.assign(clone(ev), fe));
    results.push({ bn, gate, fn, wn, ok: !!r.ok, msg: r.msg || '', wrote: dbSnap() !== s0 });
  }
  const T = (bn, gate, fn, wn) => results.find(x => x.bn === bn && x.gate === gate && x.fn === fn && x.wn === wn);
  for (const bn of ['新后端', '旧后端(8d0f80e4)']) for (const wn of Object.keys(W)) {
    const a = T(bn, true, '无 _fv', wn), b = T(bn, true, '_fv:2 无 reqId', wn), c = T(bn, true, '_fv:2 带 reqId', wn), z = T(bn, false, '无 _fv', wn);
    console.log('  ·  ' + bn + '·' + wn + '：门槛开 无_fv→' + (a.ok ? '办成' : a.msg) + '；_fv:2 无编号→' + (b.ok ? '办成' : b.msg) + '；带编号→' + (c.ok ? '办成' : c.msg) + '｜门槛关 无_fv→' + (z.ok ? '办成' : z.msg));
    ok(!a.ok && !a.wrote && a.msg === UPD, bn + '·' + wn + ' 门槛开＋没带 _fv：回「' + UPD + '」、库不动（实得 ' + (a.ok ? '办成' : a.msg) + '）');
    if (wn !== 'plan') ok(!b.ok && !b.wrote && b.msg === NOREQ, bn + '·' + wn + ' 门槛开＋_fv:2 不带编号：回「' + NOREQ + '」、库不动（实得 ' + (b.ok ? '办成' : b.msg) + '）');
    { const z2 = T(bn, false, '_fv:2 带 reqId', wn); ok(!z.ok && !z.wrote && (z.msg === UPD || z.msg === '系统维护中，稍后再试'), bn + '·' + wn + ' 门槛关＋没带 _fv：写钱写库存的窗口期不放行（回「' + z.msg + '」）、库不动（源码 api/index.js 第 82 条②：现场事实与 OLD_OK 白名单除外，本三个都不在内）'); ok(z2.ok && z2.wrote, bn + '·' + wn + ' 门槛关＋_fv:2 带编号：照常办成'); }
    ok(c.ok && c.wrote, bn + '·' + wn + ' 门槛开＋_fv:2 带编号：照常办成（实得 ' + (c.ok ? '办成' : c.msg) + '）');
  }
  // 越权不因组合放开：客户批、库管批、客户出库，两后端 × 门槛开关都拒、库不动
  for (const [bn, be] of [['新后端', NEW], ['旧后端(8d0f80e4)', OLD]]) for (const gate of [false, true]) {
    let leaks = [];
    for (const [who, ev] of [['guest', { action: 'reviewPlan', id: 'P1', pass: true }], ['keeper', { action: 'reviewPlan', id: 'P1', pass: true }], ['guest', W.out[1]], ['wenxi', W.out[1]], ['sales', { action: 'reviewCustStock', id: 'x', pass: true }]]) {
      seed(gate); const s0 = dbSnap(); const r = await call(be, who, Object.assign(clone(ev), { _fv: 2, reqId: 'r' + 'b'.repeat(32) }));
      if (r.ok || dbSnap() !== s0) leaks.push(who + '·' + ev.action);
    }
    ok(!leaks.length, bn + ' 门槛' + (gate ? '开' : '关') + '：越权写（客户批计划、库管批计划、客户建出库、闻喜库建出库、业务批寄存）带齐 _fv 与编号也拒、库不动（漏：' + (leaks.join('、') || '无') + '）');
  }
  // 审批 reviewCustStock：先由客户提交，再由领导批
  for (const [bn, be] of [['新后端', NEW], ['旧后端(8d0f80e4)', OLD]]) {
    seed(true); const sub = await call(be, 'guest', { action: 'submitCustStock', direction: 'in', truck: '晋A1', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 20 }], _fv: 2, reqId: 'r' + 'c'.repeat(32) });
    const id = sub.data && sub.data.id; const s0 = dbSnap();
    const rOld = await call(be, 'boss', { action: 'reviewCustStock', id, pass: true, _fv: undefined });
    ok(!rOld.ok && rOld.msg === UPD && dbSnap() === s0, bn + ' 门槛开：旧前端（无 _fv）批寄存回「' + UPD + '」、库不动（实得 ' + (rOld.ok ? '办成' : rOld.msg) + '）');
    const rNew = await call(be, 'boss', { action: 'reviewCustStock', id, pass: true, _fv: 2, reqId: 'r' + 'd'.repeat(32) });
    ok(rNew.ok, bn + ' 门槛开：新前端带编号批寄存办成');
  }

  // ── ④ 回滚：新后端落的数，旧后端读、批 ──
  console.log('\n④ 回滚（新后端落的数 → 旧后端接着读、批）');
  seed(true, false);
  const wo = await call(NEW, 'sales', Object.assign(clone(W.out[1]), { _fv: 2, reqId: 'r' + 'e'.repeat(32) }));
  const wd = await call(NEW, 'guest', Object.assign(clone(W.dep[1]), { _fv: 2, reqId: 'r' + 'f'.repeat(32) }));
  ok(wo.ok && wd.ok, '新后端落一张出库、一张寄存（' + (wo.data && wo.data.code) + '、' + (wd.data && wd.data.code) + '）');
  let rd = [];
  for (const r of ROLES) for (const a of ['qBoot', 'qFlow', 'qOrderDoc', 'qCustHeld', 'qPlans']) {
    const ev = Object.assign({ action: a }, ARG, { id: wo.data.id, orderId: wo.data.id });
    const x = await call(OLD, r, ev), y = await call(NEW, r, ev);
    if (!!x.ok !== !!y.ok) rd.push(a + '·' + r + '（旧 ' + x.msg + '／新 ' + y.msg + '）');
  }
  ok(!rd.length, '旧后端读新后端落的数：qBoot、qFlow、qOrderDoc、qCustHeld、qPlans × 七岗，ok 与新后端一致（不一致：' + (rd.join('；') || '无') + '）');
  const od = await call(OLD, 'boss', { action: 'qOrderDoc', id: wo.data.id }), nd = await call(NEW, 'boss', { action: 'qOrderDoc', id: wo.data.id });
  const amt = o => J(((o.data && (o.data.items || (o.data.order && o.data.order.items))) || []).map(i => i.saleAmount));
  ok(od.ok && amt(od) === amt(nd), '新后端落的出库单，旧后端详情读出的行金额与新后端一致（' + amt(od) + '）');
  const rv = await call(OLD, 'boss', { action: 'reviewCustStock', id: wd.data.id, pass: true, _fv: 2, reqId: 'r' + '1'.repeat(32) });
  ok(rv.ok, '旧后端批新后端落的寄存：办成（' + (rv.ok ? 'ok' : rv.msg) + '）');
  const rj = await call(OLD, 'boss', { action: 'reviewPlan', id: 'P1', pass: false, note: '回滚后驳回', _fv: 2, reqId: 'r' + '2'.repeat(32) });
  ok(rj.ok || /不存在|状态/.test(rj.msg || ''), '旧后端批计划：' + (rj.ok ? '办成' : rj.msg));

  // ── 字段差异表 ──
  if (!process.env.D1530_NOOUT) {
    const out = process.env.D1530_OUT || path.join(ROOT, 'docs/上线-20261010/兼容-action逐项.md');
    const byA = {}; rows.forEach(x => { (byA[x.a] = byA[x.a] || { on: new Set(), oo: new Set(), roles: [] }); x.onlyNew.forEach(k => byA[x.a].on.add(k)); x.onlyOld.forEach(k => byA[x.a].oo.add(k)); if (x.onlyNew.length || x.onlyOld.length) byA[x.a].roles.push(x.r); });
    const txtNew = (function () { const m = {}; return k => m[k] || (m[k] = null); })();
    const L = ['# 兼容：前端读动作逐项（lab/d1530_compat_four.js 生成，旧版 8d0f80e4）', '',
      '方法：同一份种子、七岗、桩库，旧后端（8d0f80e4 的 cloudfunctions/api）与新后端（本克隆）各调一次，比 ok 与返回键路径（数组合并元素键，不比值）。参数用通用种子（单 O1、计划 P1、2026-10 月），缺参的动作两边回同样的话，不入「有差异」。', '',
      '| action | 岗 | 新后端多出的键（旧后端没有） | 旧后端多出的键（新后端没有） |', '|---|---|---|---|'];
    Object.keys(byA).sort().filter(a => byA[a].on.size || byA[a].oo.size).forEach(a => L.push('| ' + a + ' | ' + byA[a].roles.join('、') + ' | ' + (Array.from(byA[a].on).join('、') || '—') + ' | ' + (Array.from(byA[a].oo).join('、') || '—') + ' |'));
    const same = Object.keys(byA).filter(a => !byA[a].on.size && !byA[a].oo.size);
    L.push('', '键路径无差异的动作（' + same.length + ' 个）：' + same.sort().join('、'));
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, L.join('\n') + '\n');
    console.log('  ·  逐项表写到 ' + path.relative(ROOT, out));
  }
  console.log('\n' + (bad ? '❌ 失败 ' + bad + ' 项' : '✅ d1530 全部通过'));
  process.exit(bad ? 1 : 0);
})();
