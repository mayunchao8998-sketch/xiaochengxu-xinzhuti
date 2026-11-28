// d419 · 2026-09-27 代码：T3②（Codex 第十轮）客户可见内容走服务端白名单反证
// 金丝雀：内部人员（库管、领导、闻喜库、运维、物采）姓名、内部备注、别家业务经理姓名、别家单号、别家公司名埋进库里；
// 客户能调的每个动作（GUEST_ALLOW 从源码现抽，新加动作自动进扫）× 带本家 id / 别家 id，回包里一个都不许出现
// AI（assistant 脚本化调遍客户工具、quickList、qDaily）：送模型的内容、回包、ailogs 都不许出现；导出的客户入口同查
// 审核加：custHoldMsg / custKeeperHoldMsg 拒绝文案（客户提交、撤单、分公司领导批改单、库管转闻喜库）别家单卡住本家时不带别家名、单号、规格数量
const path = require('path'), fs = require('fs');
const H = require('./h83_common');
const { S, A, B, U, RID, seed, call, exp, say, as } = H;
const ok = H.mkOk();
const { load } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const asst = require(path.join(AI, 'assistant.js'));
// 模型桩：记下每次送模型的全部消息（除用户原问），按 AGENT 脚本逐个调工具
let AGENT = [], SENT = [];
llm._setModel(async p => {
  SENT.push(p.messages.filter(m => m.role !== 'user'));
  if (/当前用户岗位/.test(String(p.messages[0].content))) {
    const step = AGENT.shift() || { say: '好的' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + AGENT.length, type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] } : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 20 } };
  }
  return { text: '好的', usage: { total_tokens: 10 } };
});
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const PROBE = process.argv[2] === 'probe';
const ROOT = path.join(__dirname, '..');
const apiSrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
const GUEST_ALLOW = (/\nconst GUEST_ALLOW = \[([\s\S]*?)\];/.exec(apiSrc)[1].replace(/\/\/[^\n]*/g, '').match(/'(\w+)'/g) || []).map(x => x.slice(1, -1));
// qSalesNames：选业务经理用的在职业务经理名单（源码标 pii-whitelist: 业务经理姓名，只回名字、不带业务）——单列断言，不进通扫
// 2026-09-27 审核 5gm：白名单例外单列——qSalesNames 对客户回全部在职业务经理姓名（含别家经理）。理由：客户填计划必须从名单里选经理（plan/index.wxml:171，服务端客户必选）；只给姓名，不给电话、客户、单号
const NAME_LIST = ['qSalesNames'];
const CANARY = ['库管QF', '领导QE', '闻喜QG', '运维QJ', '物采QP', '别经理WQ', '乙客户QH', '内部备注Q', 'FA-B-9Q', 'KH-CK-B-QQ', 'CY-BQ', 'CK-B-QQ', 'o-k', 'o-bt', 'o-w', 'o-a', 'o-h', 'o-s2', B];
const leaks = x => { const s = JSON.stringify(x === undefined ? null : x); return CANARY.filter(c => s.includes(c)); };
const SP = 'Φ14×9000', SPB = 'Φ28×12000';
const R = (spec, p) => ({ spec: spec, pieces: p, weight: p * 2 });
const LOG = who => ({ act: '审核', by: who, byOpenid: 'o-k', t: new Date(), note: '内部备注Q' + who });
function world() {
  seed('open');
  const byName = { k: '库管QF', bt: '领导QE', w: '闻喜QG', a: '运维QJ', h: '乙客户QH' };
  S.users.forEach(u => { const k = u._id.slice(2); if (byName[k]) u.name = byName[k]; if (k === 's') u.name = '经理甲'; });
  S.users.push(U('p', 'purchase', { name: '物采QP' }), U('s2', 'sales', { name: '别经理WQ', orgUnit: '公司领导' }));
  const plan = (id, x) => Object.assign({ _id: id, status: 'confirmed', createTime: new Date(), date: '2026-09-27', projectName: '项目', address: '地址',
    rows: [{ spec: SP, weight: 20, pieces: 8, price: 3500 }], totalWeight: 20, trucks: [{ truck: '晋测A0001', driver: '司机', driverPhone: '13800000001' }],
    reviewBy: '领导QE', confirmBy: '领导QE', approveBy: '领导QE', exportBy: '库管QF', keeperNote: '内部备注QK', salesNote: '内部备注QS', internalNote: '内部备注QI',
    logs: [LOG('领导QE'), LOG('库管QF')], orderIds: ['OA1'] }, x);
  S.plans = [plan('PA', { _openid: 'o-g', salesOpenid: 'o-s', salesManager: '经理甲', schemeCode: 'FA-A-1', customerName: A, companyKey: A }),
    plan('PB', { _openid: 'o-h', salesOpenid: 'o-s2', salesManager: '别经理WQ', schemeCode: 'FA-B-9Q', customerName: B, companyKey: B, orderIds: ['OB1'] }),
    plan('PA2', { _openid: 'o-g', salesOpenid: 'o-s', salesManager: '经理甲', schemeCode: 'FA-A-2', customerName: A, companyKey: A, status: 'customer_submitted', orderIds: [] })];
  const order = (id, x) => Object.assign({ _id: id, mode: 'out', status: 'done', createTime: new Date(), truck: '晋测A0001', items: [{ spec: SP, weight: 20, pieces: 8, price: 3500, costPrice: 3000 }],
    keeperName: '库管QF', verifiedBy: '库管QF', logs: [LOG('库管QF')] }, x);
  S.orders = [order('OA1', { orderNo: 'CK-A-1', planId: 'PA', _openid: 'o-s', salesOpenid: 'o-s', salesManager: '经理甲', customerName: A, companyKey: A }),
    order('OB1', { truck: '晋测B0009', orderNo: 'CK-B-QQ', planId: 'PB', _openid: 'o-s2', salesOpenid: 'o-s2', salesManager: '别经理WQ', customerName: B, companyKey: B }),
    { _id: 'OI1', orderNo: 'RK-1', mode: 'in', status: 'done', verified: true, createTime: new Date(), items: [{ spec: SP, weight: 500, pieces: 200, costPrice: 3000 }], _openid: 'o-k', keeperName: '库管QF' }];
  const job = (id, x) => Object.assign({ _id: id, direction: 'out', status: 'completed', ledgered: true, truck: '晋测A0003', driver: '司机', driverPhone: '13800000003', rev: 3, date: '2026-09-27',
    rows: [R(SP, 5)], actualRows: [R(SP, 5)], reviewBy: '领导QE', exportBy: '库管QF', confirmBy: '库管QF', wxUploadBy: '闻喜QG',
    wenxiBills: [{ ver: 1, by: '闻喜QG', byOpenid: 'o-w', head: ['f1'], tail: ['f2'], bill: ['f3'], at: new Date() }], logs: [LOG('库管QF'), LOG('闻喜QG')],
    versions: [{ version: 1, byRole: 'keeper', by: '库管QF', reason: '改单原因', rows: [R(SP, 5)], diff: [] }], notices: [{ ver: 1, status: 'sent', by: '库管QF', at: new Date() }] }, x);
  S.customer_stock_jobs = [job('JA', { code: 'KH-CK-A-1', customerOpenid: 'o-g', companyKey: A, company: A }),
    job('JB', { code: 'KH-CK-B-QQ', customerOpenid: 'o-h', companyKey: B, company: B, rows: [R(SPB, 7)], actualRows: [R(SPB, 7)] })];
  S.customer_stock_ledger = [{ _id: 'LA', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 80, weight: 160, jobId: 'JA', by: '库管QF', note: '内部备注QL' },
    { _id: 'LB', companyKey: B, customerOpenid: 'o-h', direction: 'in', spec: SPB, pieces: 70, weight: 140, jobId: 'JB', by: '库管QF' }];
  const diff = (id, x) => Object.assign({ _id: id, kind: '少', spec: 'Φ14×9000', bizCode: 'KH-CK-A-1', bizType: 'custstock', status: 'open', handler: '运维QJ', handlerOpenid: 'o-a', createTime: new Date(),
    events: [{ t: '接手', by: '运维QJ', byOpenid: 'o-a', role: 'admin', note: '内部备注QD', at: new Date() }], handlerNote: '内部备注QH' }, x);
  S.diff_cases = [diff('DA', { code: 'CY-A-1', bizId: 'JA', companyKey: A, customerOpenid: 'o-g' }), diff('DB', { code: 'CY-BQ', bizCode: 'KH-CK-B-QQ', spec: SPB, bizId: 'JB', companyKey: B, customerOpenid: 'o-h' })];
  S.bizIntents = [{ _id: 'IA', openid: 'o-g', companyKey: A, kind: 'plan', status: 'open', note: '内部备注QT', handler: '别经理WQ' }];
  S.prices = [{ _id: 'P1', date: '2026-09-26', items: [{ diameter: 14, category: '螺纹钢', mill: 3300 }] }];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [], fundLimit: 1000000 }];
  // 每日批量是全公司一份：综述、待办、提醒里写着内部人员和别家单号
  S.aidaily = [{ _id: today(), day: today(), status: 'done', aiOk: true, digest: '别经理WQ 的 FA-B-9Q 毛利', alerts: ['库管QF 压库'], todo: ['领导QE 批 CK-B-QQ'], market: '内部备注QM 乙钢铁',
    bands: [{ spec: SP, last: 3300, chg5: 30, trend: 'up', note: '内部备注QB' }], advices: [{ spec: SP, note: '别经理WQ' }], oldest: [{ spec: SPB, bal: 70, who: '库管QF' }] }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ailogs = [];
}
// 参数：本家 id / 别家 id 两套；同一个键各动作按需取
const EV = own => own
  ? { id: 'PA', planId: 'PA', jobId: 'JA', caseId: 'DA', diffId: 'DA', code: 'CY-A-1', bizId: 'JA', bizType: 'custstock', type: 'custstock', applyCode: 'KH-CK-A-1', truck: '晋测A0003', intentId: 'IA' }
  : { id: 'PB', planId: 'PB', jobId: 'JB', caseId: 'DB', diffId: 'DB', code: 'CY-BQ', bizId: 'JB', bizType: 'custstock', type: 'custstock', applyCode: 'KH-CK-B-QQ', truck: '晋测A0003', intentId: 'IA' };
const EV2 = [['本家计划', { id: 'PA', bizType: 'plan', type: 'plan' }], ['别家计划', { id: 'PB', bizType: 'plan', type: 'plan' }], ['本家存货单', { id: 'JA' }], ['别家存货单', { id: 'JB' }], ['本家差异', { id: 'DA', bizType: 'diff', type: 'diff' }], ['别家差异', { id: 'DB', bizType: 'diff', type: 'diff' }]];

(async () => {
  console.log('\n【d419】T3② 客户白名单 · 金丝雀反证');
  // ── A. api 客户动作通扫
  const hits = {}, oks = {};
  for (const act of GUEST_ALLOW.filter(a => NAME_LIST.indexOf(a) < 0)) {
    for (const [lab, extra] of [['本家', EV(true)], ['别家', EV(false)]].concat(EV2)) {
      world();
      const ev = Object.assign({ action: act, _fv: 2, reqId: RID('d419-' + act + lab), rows: [R(SP, 1)], direction: 'out', driver: '司机', driverPhone: '13800000002' }, extra);
      let r; try { r = await call('o-g', ev); } catch (e) { r = { ok: false, threw: String(e && e.message) }; }
      const l = leaks(r);
      if (r && r.ok) oks[act] = 1;
      if (l.length) (hits[act] = hits[act] || []).push(lab + ':' + l.join('/'));
      if (PROBE) console.log('   ' + act + ' ' + lab + ' → ' + say(r).slice(0, 40) + (l.length ? '  ⚠ ' + l.join('/') : ''));
    }
  }
  ok(!Object.keys(hits).length, '★ 419-A 客户能调的 ' + GUEST_ALLOW.length + ' 个动作 × 本家 / 别家 id：回包不带内部人员名、内部备注、别家经理名、别家单号和公司名' + (Object.keys(hits).length ? '（' + JSON.stringify(hits) + '）' : ''));
  ['myPlans', 'qPlanDoc', 'custStockList', 'qCustStockDoc', 'qDiffCase', 'custStockLedger'].forEach(a => ok(!!oks[a], '419-A0 ' + a + ' 本家真拿到数据（扫查不是空跑）'));
  { world(); const r = await call('o-g', { action: 'myPlans', _fv: 2 }); ok(r.ok && JSON.stringify(r).includes('FA-A-1') && JSON.stringify(r).includes('经理甲'), '419-A1 myPlans：本家计划号、自己的业务经理照给'); }
  { world(); const r = await call('o-g', { action: 'qSalesNames' }); ok(r.ok && Array.isArray(r.data) && r.data.every(x => typeof x === 'string') && !leaks(r.data.filter(x => x !== '别经理WQ')).length,
      '419-A2 qSalesNames：只回在职业务经理名字（选经理用），不带单号、公司、其他岗位（' + JSON.stringify(r.data) + '）'); }

  // ── B. AI：客户能调的 assistant（脚本调遍客户工具，参数带别家车号、公司、单号）、quickList、qDaily
  const gt = asst.toolsFor('guest').map(t => t.name);
  const ARGS = { getStock: { spec: SPB }, getMyPlans: {}, draftPlan: { customerName: '', rows: [{ spec: SP, weight: 10 }] }, getDaily: {},
    getPriceHistory: { spec: SP }, getVehicleTrips: { truck: '晋测B0009' } };
  for (const t of gt) {
    for (const who of ['o-g', 'o-g2']) {
      world(); if (who === 'o-g2') S.users.push(U('g2', 'guest', { company: A, companyKey: A, companyRole: 'member' }));
      SENT = []; AGENT = [{ call: t, args: ARGS[t] || {} }, { say: '好的' }];
      as(who);
      const rr = await ai.main({ action: 'assistant', question: '帮我查一下' });
      const l1 = leaks(rr), l2 = leaks(SENT), l3 = leaks(S.ailogs);
      // 问1081-26：精确断言走哪条路径——三个读数工具由程序直接出话（SENT 只有 1 次：选工具那一轮，模型的「好的」不被采用，回包文字是程序的），其余三个走模型收尾（SENT 恰 2 次、回包文字＝模型收尾话「好的」）
      const DIRECT = ['getStock', 'getPriceHistory', 'getVehicleTrips'].indexOf(t) >= 0, said = String(rr && rr.data && rr.data.text || '');
      const pathOk = DIRECT ? (SENT.length === 1 && said !== '好的' && said.length > 0) : (SENT.length === 2 && said === '好的');
      ok(!!rr && rr.ok && pathOk && !l1.length && !l2.length && !l3.length, (t === 'getMyPlans' || t === 'getDaily' ? '★ ' : '') + '419-B ' + t + '（' + who + '）：' + (DIRECT ? '程序直出（送模型 1 次）' : '模型收尾（送模型 2 次）') + '，送模型的、回包、AI 留痕都不带金丝雀' + (l1.length + l2.length + l3.length ? '（回包 ' + l1 + ' 送模型 ' + l2 + ' 留痕 ' + l3 + '）' : ''));
    }
  }
  ok(['getStock', 'getMyPlans', 'getDaily', 'getVehicleTrips'].every(t => gt.indexOf(t) >= 0), '419-B0 客户工具面含查现货、我的计划、每日提示、车辆趟次（扫的是真工具面）');
  // 合并 089-2 审核：清单 8 起「我的计划」这类极简问法走程序直查不进模型；模型路径换一句快路径不认的问法查，快路径另查回包
  { world(); SENT = []; AGENT = [{ call: 'getMyPlans' }, { say: '好的' }]; as('o-g'); await ai.main({ action: 'assistant', question: '我前几天提的那几个计划，哪些还没确认' });
    ok(JSON.stringify(SENT).includes('FA-A-1'), '419-B1 getMyPlans 送模型的确有本家计划号（不是空跑）');
    world(); SENT = []; AGENT = [{ say: '不该走到模型' }]; as('o-g'); const rf = await ai.main({ action: 'assistant', question: '我的计划' });
    ok(rf && rf.ok && JSON.stringify(rf).includes('FA-A-1') && !leaks(rf).length && !leaks(S.ailogs).length && SENT.length === 0,
      '★ 419-B1f 快路径「我的计划」：回包有本家计划号、没送模型、回包和留痕都不带金丝雀' + (leaks(rf).length ? '（' + leaks(rf) + '）' : ''));
    world(); SENT = []; AGENT = [{ call: 'getDaily' }, { say: '好的' }]; as('o-g'); await ai.main({ action: 'assistant', question: '今天' });
    ok(/chg5\\?":30/.test(JSON.stringify(SENT)), '419-B1 getDaily 送模型的确有当天涨跌（不是空跑）'); }
  for (const act of ['quickList', 'qDaily']) {
    world(); as('o-g'); const r = await ai.main({ action: act });
    ok(r.ok && !leaks(r).length && (act !== 'qDaily' || (r.data && r.data.bands && r.data.bands[0].chg5 === 30)), '★ 419-B ' + act + '：客户回包不带金丝雀' + (act === 'qDaily' ? '（只给涨跌，综述、提醒、待办、行情文字都不带）' : '') + (leaks(r).length ? '（' + leaks(r) + '）' : ''));
  }
  // AI 自己的集合：只写 ailogs / aichecks / aipredicts / aidocs / aidaily / aiconfig，没有会话或缓存集合给客户读
  { const src = ['index.js', 'assistant.js', 'data.js'].map(f => fs.readFileSync(path.join(AI, f), 'utf8')).join('\n');
    const cols = Array.from(new Set((src.match(/collection\('([a-z_A-Z]+)'\)/g) || []).map(x => x.slice(12, -2)))).sort();
    // 2026-10-17 审核：N15（10-16 用户定）加了历史会话集合 hist: 'ai_sessions'；只认这一个，且 history.js 每个 where 都带本人 openid（读出来再比一遍 openid）
    const hsrc = fs.readFileSync(path.join(AI, 'history.js'), 'utf8');
    const wAll = (hsrc.match(/\.where\(/g) || []).length, wMine = (hsrc.match(/\.where\(\{ (?:openid|kind: 'curobj', owner): me\._openid[ ,}]/g) || []).length;
    ok(wAll > 0 && wAll === wMine, '419-B2b 历史会话 history.js 的 ' + wAll + ' 处查询都按本人 openid（' + wMine + '）');
    ok(/const C = \{ logs: 'ailogs', checks: 'aichecks', preds: 'aipredicts', docs: 'aidocs', daily: 'aidaily', cfg: 'aiconfig', hist: 'ai_sessions', exam: 'ai_exam_runs', mem: 'ai_memory', toolcfg: 'ai_toolcfg' \};/.test(src) && !/session|cache|conv/i.test(cols.join(',')),
      '419-B2 AI 除本人历史会话 ai_sessions 外没有会话 / 缓存集合，每日缓存 aidaily 客户走 qDaily 白名单（' + cols.join(',') + '）');
    // 合并 089-2 审核：问085-z 加了本人记忆 mem: 'ai_memory'；memory.js 每个 where 都带本人 userId，且只认这一个集合名
    { const msrc = fs.readFileSync(path.join(AI, 'memory.js'), 'utf8');
      const mAll = (msrc.match(/\.where\(/g) || []).length, mMine = (msrc.match(/\.where\(\{ (?:_id: rows\[i\]\._id, )?kind: 'mem', userId: me\._id \}\)/g) || []).length;
      const mCols = Array.from(new Set((msrc.match(/coll\('([a-z_A-Z]+)'\)/g) || []))).join(',');
      ok(mAll > 0 && mAll === mMine && mCols === "coll('ai_memory')", '419-B2d 记忆 memory.js 的 ' + mAll + ' 处查询都按本人 userId（' + mMine + '），只碰 ai_memory（' + mCols + '）'); }
    // 2026-10-17 审核：Q10 加了模型考试记录 exam: 'ai_exam_runs'；读写它的五个动作只许运维
    const ex = ['examStatus', 'examStart', 'examStep', 'examWrong', 'examItem'].filter(a => !new RegExp('\\n  ' + a + ':\\s*\\[\'admin\'\\](,|\\n)').test(src));
    ok(ex.length === 0, '419-B2c 模型考试五个动作 ALLOW 都只有 admin' + (ex.length ? '（不是：' + ex.join('、') + '）' : '')); }

  // ── C. 导出：客户走 export 的每种导出类型（源码现抽）× 本家 / 别家 id，一律拒、不上传文件、不带金丝雀
  { const esrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions/export/index.js'), 'utf8');
    const types = Array.from(new Set((esrc.match(/type === '(\w+)'/g) || []).map(x => x.slice(10, -1)))).concat(['flow']);
    const bad = [];
    for (const t of types) for (const id of ['JA', 'JB', 'OA1', 'OB1', 'PA', 'PB']) {
      world(); const u0 = H.uploads();
      const r = await exp('o-g', { type: t, id: id, ids: [id], jobId: id, orderId: id, planId: id });
      if (!r || r.ok !== false || H.uploads() !== u0 || leaks(r).length) bad.push(t + '/' + id + ':' + JSON.stringify(r).slice(0, 80));
    }
    ok(types.length >= 16 && !bad.length, '★ 419-C 导出 ' + types.length + ' 种类型客户一律拒、不出文件、不带金丝雀' + (bad.length ? '（' + bad.slice(0, 3) + '）' : ''));
    const dsrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions/dailyExportMail/index.js'), 'utf8');
    ok(/if \(cloud\.getWXContext\(\)\.OPENID\) return \{ ok: false, msg: '仅限定时任务触发' \};/.test(dsrc), '419-C 每日邮件导出只许定时触发器调，客户直调不给'); }

  // ── D. 拒绝文案（审核加）：别家单卡住本家——客户提交、客户改单、库管批改单、库管转闻喜库、生成新版通知单
  // 回话只许是固定句或本次行的规格；别家公司名、单号、规格、件数吨数、差异号一个不带
  const HOLD = sp => sp + ' 的存货在核对，暂不能出库', ALL = '本公司存货在核对，暂不能出库', KEEP = '本车有规格在核对，先不导出', DOWN = '暂时办不了，请稍后再试';
  const BTAIL = ['Φ28', SPB, '140', '7 件', 'CY-BX'];
  const GAPK = '状态与台账不一致';
  const outJob = (id, st, x) => Object.assign({ _id: id, code: 'KH-CK-A-' + id, customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: st, truck: '晋测A07' + id, driver: '司机', driverPhone: '13800000007',
    rev: 3, date: '2026-09-27', rows: [R(SP, 1)], alloc: [], wenxiBills: [], notices: [], logs: [], versions: [{ version: 1, byRole: 'guest', rows: [R(SP, 1)], diff: [] }] }, x || {});
  const SCN = {
    '本家差异指着别家单': () => S.diff_cases.push({ _id: 'DX', code: 'CY-BX', kind: GAPK, bizType: 'custstock', bizId: 'JB', bizCode: 'KH-CK-B-QQ', spec: SPB, companyKey: A, customerOpenid: 'o-g', status: 'open',
      sources: { note: B + ' 7 件 140 吨' }, events: [{ t: '开', by: '库管QF', note: 'KH-CK-B-QQ ' + SPB + ' 7 件' }] }),
    '本家台账行指着别家单': () => S.customer_stock_ledger.push({ _id: 'LX', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 7, weight: 140, jobId: 'JB', note: B + ' KH-CK-B-QQ' })
  };
  // 本家台账先做平（JA 出 5 件记上），对照组才能证明「放行」；JK 已生成通知单，转闻喜库走到未核清那一步
  const dWorld = () => { world(); S.customer_stock_ledger[0].jobId = '';
    S.customer_stock_ledger.push({ _id: 'LAo', companyKey: A, customerOpenid: 'o-g', direction: 'out', spec: SP, pieces: 5, weight: 10, jobId: 'JA' });
    S.customer_stock_jobs.push(outJob('JK', 'keeper_export', { noticeGenerated: true, noticeFileID: 'cloud://lab/nk.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/nk.xlsx' }] }), outJob('JP', 'pending_approval')); };
  const STEPS = [
    ['客户提交', 'o-g', [ALL, HOLD(SP)], () => call('o-g', { action: 'submitCustStock', reqId: RID('d419d-' + Math.random()), direction: 'out', truck: '晋测A0008', driver: '司机', driverPhone: '13800000008', rows: [R(SP, 3)] })],
    ['客户改单', 'o-g', [ALL, HOLD(SP)], () => call('o-g', { action: 'applyCustChange', id: 'JP', reason: '改件数', rows: [R(SP, 2)] })],
    ['批改单', 'rv', [ALL, HOLD(SP)], null],
    ['库管转闻喜库', 'o-k', [KEEP], () => call('o-k', { action: 'exportCustStock', id: 'JK' })],
    ['生成新版通知单', 'o-k', [KEEP], () => exp('o-k', { type: 'custstocknotice', jobId: 'JK' })]
  ];
  // 批改单：先在干净库里让客户提一版改单，再造卡住，由该审的人（库管 / 公司领导）批
  const review = async () => {
    const a = await call('o-g', { action: 'applyCustChange', id: 'JP', reason: '改件数', rows: [R(SP, 2)] });
    const j = S.customer_stock_jobs.find(x => x._id === 'JP');
    return { a: a, rv: j.changePending && j.changePending.needBoss ? 'o-bt' : 'o-k', rev: j.rev };
  };
  for (const [sn, mk] of Object.entries(SCN)) {
    for (const [lab, who, allow, fn] of STEPS) {
      dWorld(); let r;
      if (!fn) { const p = await review(); mk(); r = p.a.ok ? await call(p.rv, { action: 'reviewCustChange', id: 'JP', pass: true, seenRev: p.rev }) : { ok: true, msg: '改单没提上：' + say(p.a) }; }
      else { mk(); r = await fn(); }
      const s1 = JSON.stringify(r);
      ok(!!r && r.ok === false && allow.indexOf(r.msg) >= 0 && !leaks(r).length && !BTAIL.some(x => s1.includes(x)), '★ 419-D ' + sn + ' · ' + lab + '：拒，回话是固定句或本次规格，不带别家名、单号、规格、数量（' + say(r) + '）');
    }
  }
  // 对照：别家自己的差异、台账不影响本家
  for (const [lab, who, allow, fn] of STEPS.filter(x => x[3])) {
    dWorld(); S.diff_cases.push({ _id: 'DY', code: 'CY-BY', kind: GAPK, bizType: 'custstock', bizId: 'JB', companyKey: B, customerOpenid: 'o-h', status: 'open', events: [] });
    S.customer_stock_ledger.push({ _id: 'LY', companyKey: B, customerOpenid: 'o-h', direction: 'in', spec: SP, pieces: 7, weight: 14, jobId: 'nojob' });
    const r = await fn();
    ok(!!r && r.ok === true, '419-D 对照 · ' + lab + '：别家自己的差异、缺单台账不卡本家（' + say(r) + '）');
  }

  ok.end('d419');
})().catch(e => { console.error(e); process.exit(1); });
