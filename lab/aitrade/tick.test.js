// AI 贸易 T09 · 后台 tick（手册 01 T09、02 §8、04 M11 M12；2026-10-03）
// 规则（T04）未接：用注入的合成规则测续跑 / 接管 / 水位，不代表任何经营口径。
'use strict';
const path = require('path');
const F = require('./fixtures');
const S = F.S;
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const MIN = 60000;
const TM = (id) => ({ id: id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
const READY = { externalEnabled: true, appid: 'wxLAB0000000000', templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ['U-B0'], environment: 'test' };

function cand(i, over) {
  return Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'SPEC-' + String(i).padStart(2, '0'), primaryBusinessRef: 'MS-' + i,
    ownerScope: 'company', material: { i: i }, facts: { i: i }, scenarios: [], sourceManifest: [], policyVersion: 'fixture-1', configRev: 1,
    needs: [{ taskKind: 'decide', role: 'boss' }] }, over || {});
}
// 合成规则：produce 每次按当前 list 出候选
function rule(list, over) {
  const r = Object.assign({ key: 'lab-old-stock', types: ['OLD_STOCK_SALE'], calls: 0 }, over || {});
  r.produce = async (ctx) => { r.calls++; if (r.hook) await r.hook(r.calls, ctx); return r.code ? { code: r.code } : { candidates: list() }; };
  return r;
}
const runDoc = k => (S.ai_trade_runs || []).find(d => d._id === 'RUN_' + k);
const kind = (r, k) => r && r.data && r.data.kinds && r.data.kinds.find(x => x.kind === k);
const tick = opts => M('tick.js').run(opts);
function fresh4(cfgOver) { F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn(cfgOver || {}); }
async function timer() { F.as(undefined, 'wx_trigger'); return F.call({ Message: '', Time: '2026-10-12T05:55:00Z', TriggerName: 'aiTradeTick', Type: 'timer', tcbContext: {}, userInfo: {} }); }   // 2026-10-12 线上真实形状（Type 小写 timer）；大写 Timer 兼容见 auth.test.js T06

T('M11', '定时只信可信来源；关闸（原总开关 / 新配置缺 · 坏 · 读失败 / enabled 关）零写入零发送；手动扫描只给运维、只在测试名单或站外关着时', async ck => {
  for (const [name, setup] of [
    ['原 AI 总开关关', () => { S.aiconfig[0].enabled = false; }],
    ['原 AI 配置读失败', () => { S.__throwOn = { aiconfig: '读超时' }; }],
    ['新配置缺', () => { S.ai_trade_config = []; }],
    ['新配置坏', () => { S.ai_trade_config[0].schemaVersion = 'x'; }],
    ['新服务 enabled=false', () => { S.ai_trade_config[0].enabled = false; }]
  ]) {
    fresh4({ notify: READY });
    await M('store.js').upsertCase(cand(1), { cfg: S.ai_trade_config[0], users: S.users });
    await M('notify.js').enqueue(S.ai_trade_tasks.map(t => t._id), S.ai_trade_config[0], { appid: 'wxLAB0000000000' });
    setup();
    const nb = F.snapNew(), bb = F.snapBiz();
    const r = await timer();
    S.__throwOn = null;
    ck(r.ok && r.data.skipped && r.data.processed === 0 && F.newWrites(nb).length === 0 && F.bizSame(bb).length === 0, name + '：定时 tick 跳过（' + (r.data && r.data.skipped) + '），零写入，排队的通知原样');
  }
  fresh4();
  // 2026-10-12 晚：线上实测 SOURCE=wx_trigger，scfTimerPlugin 不再默认启用；SOURCE 空 / unknown 带登记触发器名恢复为拒，并另加 wx_devtools、不带名两条、小写 timer 真实形状（SOURCE 空 / wx_client）
  for (const [ev, src, oid] of [[{ Type: 'Timer', TriggerName: 'aiTradeTick' }, undefined, undefined], [{ Type: 'Timer', TriggerName: 'aiTradeTick' }, 'unknown', undefined],
    [{ Type: 'timer', TriggerName: 'aiTradeTick' }, undefined, undefined], [{ Type: 'timer', TriggerName: 'aiTradeTick' }, 'wx_client', undefined], [{ Type: 'Timer' }, undefined, undefined], [{ Type: 'Timer', TriggerName: 'aiTradeTick' }, 'wx_http', undefined],
    [{ Type: 'Timer', TriggerName: 'aiTradeTick' }, 'wx_devtools', undefined], [{ action: 'tradeRunScan', mode: 'scan' }, 'wx_client', undefined]]) {
    const nb = F.snapNew();
    F.as(oid, src);
    const r = await F.call(ev);
    ck(r.ok === false && r.code === 'NO_IDENTITY' && F.newWrites(nb).length === 0, '来源 ' + src + '：拒、零写入');
  }
  for (const who of ['B0', 'S1', 'P1', 'K1', 'G1a']) {
    F.as('oT-' + who); const r = await F.call({ action: 'tradeRunScan', mode: 'scan' });
    ck(r.ok === false && r.code === 'UNKNOWN_ACTION', who + ' 调手动扫描：拒');
  }
  F.as('oT-A1');
  const TK = await F.scanTok();
  let r = await F.call({ action: 'tradeRunScan', mode: 'scan', testRunId: 'lab-01', actionToken: TK });
  // T04 接线后口径变化：原 RULES_NOT_READY（规则未接）→ FACTS_NOT_READY（规则已接、库存/成交派生未就绪）；仍不建机会，不是放宽。
  ck(r.ok && kind(r, 'scan').state === 'completed' && !(S.ai_trade_cases || []).length, '运维扫描完整空源完成，不凭空生成经营机会');
  r = await F.call({ action: 'tradeRunScan', mode: 'reconcile', actionToken: TK });
  ck(r.ok === false && r.code === 'SCAN_TOO_SOON', '刚扫完紧接着回核：同受 60 秒间隔（10-04 待办 T07）');
  S.ai_trade_runs.find(x => x._id === 'RUN_scan').lastStartedAt = new Date(Date.now() - 61000).toISOString();
  { const m = S.ai_trade_runs.find(x => x._id === 'RUN_manualgate'); if (m) m.at = Date.now() - 61000; }
  r = await F.call({ action: 'tradeRunScan', mode: 'reconcile', actionToken: TK });
  // 2026-10-04 待办：T08
  ck(r.ok === true && r.data.kind === 'reconcile' && r.data.state === 'completed' && r.data.processed === 0, 'reconcile 已接上（2026-10-04 返修：原 RECONCILE_NOT_READY；空库回核完成，处理 0；详见 reconcile.test.js）');
  for (const bad of [{ mode: 'all' }, {}, { mode: 'scan', testRunId: '../x' }]) {
    r = await F.call(Object.assign({ action: 'tradeRunScan', actionToken: TK }, bad));
    ck(r.ok === false && r.code === 'BAD_REQUEST', '参数越界拒：' + JSON.stringify(bad));
  }
  F.tradeOn({ notify: Object.assign({}, READY, { environment: 'production' }) });
  r = await F.call({ action: 'tradeRunScan', mode: 'scan', actionToken: TK });
  ck(r.ok === false && r.code === 'RUN_SCAN_NOT_ALLOWED', '站外开着且不是测试名单环境：手动扫描拒');
});

T('M12', '45 秒 / 每轮上限停领、下一 tick 续；没扫完不写 completed、不推水位；lease 接管后旧 worker 写进度被 fence 拒；源失败不撤旧机会；kind 互不连带', async ck => {
  // 每轮上限续跑
  fresh4({ worker: { maxCases: 3 } });
  let list = [1, 2, 3, 4, 5, 6, 7].map(i => cand(i));
  const R = rule(() => list);
  let r = await tick({ owner: 'w1', rules: [R] });
  ck(kind(r, 'scan').state === 'partial' && kind(r, 'scan').processed === 3 && runDoc('scan').cursor && !runDoc('scan').watermark && !runDoc('scan').lastCompletedAt, '第 1 轮：3 条停、存游标、不写完成、不推水位');
  F.setClock(F.CLOCK + 5 * MIN);
  r = await tick({ owner: 'w2', rules: [R] });
  ck(kind(r, 'scan').processed === 3 && !runDoc('scan').watermark, '第 2 轮（另一 worker）：接着续 3 条');
  F.setClock(F.CLOCK + 10 * MIN);
  r = await tick({ owner: 'w1', rules: [R] });
  ck(kind(r, 'scan').state === 'completed' && runDoc('scan').watermark && runDoc('scan').cursor === null, '第 3 轮：扫完，写完成、推水位');
  ck(S.ai_trade_cases.length === 7 && S.ai_trade_tasks.length === 7, '7 个机会各一条任务，不重不漏（' + S.ai_trade_cases.length + '/' + S.ai_trade_tasks.length + '）');
  const cfg = S.ai_trade_config.find(d => d._id === 'CONFIG');
  ck(M('tick.js').limitsOf({ worker: { maxCases: 999, budgetMs: 90000 } }).maxCases === 50 && M('tick.js').limitsOf({ worker: { budgetMs: 90000 } }).budgetMs === 45000 && M('tick.js').limitsOf(cfg).maxCases === 3, '资源上限只能调小（50 机会 / 45 秒封顶）');

  // 45 秒到点
  fresh4();
  list = [1, 2].map(i => cand(i));
  const R2 = rule(() => list, { hook: async (n) => { if (n === 1) F.setClock(Date.now() + 46000); } });
  r = await tick({ owner: 'w1', rules: [R2], kinds: ['scan'] });
  ck(kind(r, 'scan').state === 'partial' && kind(r, 'scan').processed === 0 && !runDoc('scan').lastCompletedAt, '读源用掉 46 秒：不再领新作业，留游标，不写完成');
  r = await tick({ owner: 'w1', rules: [R2], kinds: ['scan', 'send'] });
  ck(kind(r, 'scan').state === 'completed' && S.ai_trade_cases.length === 2, '下一 tick 续完');
  const R3 = rule(() => list, { hook: async () => { F.setClock(Date.now() + 46000); } });
  r = await tick({ owner: 'w1', rules: [R3], kinds: ['scan', 'send'], force: true });
  ck(kind(r, 'send').state === 'skipped' && kind(r, 'send').reason === 'BUDGET_SPENT', '预算用完：后面的 kind 这轮不领');

  // 中途被接管：旧 worker 不覆盖新进度
  fresh4({ worker: { maxCases: 50 } });
  list = [1, 2, 3].map(i => cand(i));
  let inner = null;
  const R4 = rule(() => list, { hook: async (n) => {
    if (n === 1) { F.setClock(Date.now() + 3 * MIN); inner = await tick({ owner: 'w2', rules: [rule(() => list)], kinds: ['scan'] }); }
  } });
  r = await tick({ owner: 'w1', rules: [R4], kinds: ['scan'] });
  const d = runDoc('scan');
  ck(kind(inner, 'scan').state === 'completed', '第二 worker 在 lease 过期后接手并扫完');
  ck(kind(r, 'scan').state === 'stale' && d.lease === null && d.cursor === null && d.lastCompletedAt && d.fence === 2, '旧 worker 回来写进度：fence 拒（stale），新进度不被覆盖（fence ' + d.fence + '）');
  ck(S.ai_trade_cases.length === 3 && S.ai_trade_tasks.length === 3, '两 worker 都碰过：机会 / 任务不重复');
  let err = null;
  try { await M('tick.js').save('scan', 'w1', 1, { cursor: { rule: 9 } }); } catch (e) { err = e.code; }
  ck(err === 'FENCE_STALE' && runDoc('scan').cursor === null, '直接拿旧 fence 写游标：FENCE_STALE');
  const a1 = await M('tick.js').acquire('scan', 'w3'), a2 = await M('tick.js').acquire('scan', 'w4');
  ck(a1 && a2 === null, 'lease 未过期：第二个领不到');

  // 完整扫才撤旧机会；源失败不撤、不推水位
  fresh4();
  list = [1, 2, 3].map(i => cand(i));
  const R5 = rule(() => list);
  await tick({ owner: 'w1', rules: [R5], kinds: ['scan'] });
  const wm = runDoc('scan').watermark;
  list = [1, 2].map(i => cand(i));
  R5.code = 'SOURCE_OVER_LIMIT';
  F.setClock(F.CLOCK + 6 * MIN);
  r = await tick({ owner: 'w1', rules: [R5], kinds: ['scan'] });
  ck(kind(r, 'scan').state === 'failed' && runDoc('scan').watermark === wm && runDoc('scan').errorCodes.join() === 'lab-old-stock:SOURCE_OVER_LIMIT', '源读不完：failed、水位不动、错误码可见');
  ck(S.ai_trade_cases.every(c => c.state === 'open'), '源失败：旧机会一个不撤');
  R5.code = null;
  F.setClock(F.CLOCK + 12 * MIN);
  r = await tick({ owner: 'w1', rules: [R5], kinds: ['scan'] });
  const gone = S.ai_trade_cases.filter(c => c.state === 'expired');
  ck(kind(r, 'scan').state === 'completed' && gone.length === 1 && gone[0].expiredReason === 'SCAN_GONE' && runDoc('scan').watermark > wm, '完整扫完：本轮没再出现的 1 个撤掉（SCAN_GONE），水位前进');
  ck(S.ai_trade_tasks.filter(t => t.state === 'invalid').length === 1, '撤掉的机会：任务失效（停提醒）');
  F.setClock(F.CLOCK + 13 * MIN);
  r = await tick({ owner: 'w1', rules: [R5], kinds: ['scan'] });
  ck(kind(r, 'scan').reason === 'NOT_DUE' && R5.calls === 3, '没到扫描间隔：不读源（' + R5.calls + ' 次）');

  // kind 互不连带 + 端到端发送
  fresh4({ notify: READY });
  S.ai_trade_config.push({ _id: M('notify.js').prefId('U-B0'), userId: 'U-B0', rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true });
  list = [1].map(i => cand(i));
  const sends = [];
  const send = async m => { sends.push(m); return { errCode: 0 }; };
  r = await tick({ owner: 'w1', rules: [rule(() => list)], kinds: ['scan', 'send'], send: send, appid: 'wxLAB0000000000', detailPage: 'pages/lab/detail' });
  ck(kind(r, 'scan').state === 'completed' && kind(r, 'send').state === 'done' && sends.length === 1 && S.ai_trade_outbox[0].state === 'accepted', '扫出机会→排队→同一 tick 发出（接口接受）');
  S.__throwOn = { ai_trade_outbox: '读超时' };
  F.setClock(F.CLOCK + 6 * MIN);
  r = await tick({ owner: 'w1', rules: [rule(() => list)], kinds: ['send', 'scan'], send: send, appid: 'wxLAB0000000000', detailPage: 'pages/lab/detail' });
  S.__throwOn = null;
  ck(kind(r, 'send').state === 'failed' && runDoc('send').errorCodes.length === 1, '发送 kind 读失败：记失败');
  ck(kind(r, 'scan').state === 'completed' && runDoc('scan').errorCodes.length === 0, '发送失败不连带扫描：扫描照常完成、无错误码');
  ck(runDoc('send').state === 'idle' && runDoc('send').lease === null, '发送 run 放掉 lease，下轮可再领');
});

T('M13', '手动扫描：不带令牌拒、令牌是别的动作的拒、60 秒内第二次拒（新码 SCAN_TOO_SOON）、过 60 秒再放行；拒绝时零写入', async ck => {
  fresh4();
  F.as('oT-A1');
  const TK = await F.scanTok();
  ck(typeof TK === 'string' && TK.length > 20, '运维从 tradeConfig 拿到扫描令牌');
  for (const who of ['B0', 'S1']) { F.as('oT-' + who); const c = await F.call({ action: 'tradeConfig' }); ck(!c.data.scanToken, who + '：tradeConfig 不发扫描令牌'); }
  F.as('oT-A1');
  let nb = F.snapNew();
  let r = await F.call({ action: 'tradeRunScan', mode: 'scan' });
  ck(r.ok === false && r.code === 'TOKEN_INVALID' && F.newWrites(nb).length === 0, '不带令牌：拒、零写入（' + r.code + '）');
  const cf = await F.call({ action: 'tradeConfig' });
  r = await F.call({ action: 'tradeRunScan', mode: 'scan', actionToken: cf.data.configToken.actionToken });
  ck(r.ok === false && r.code === 'TOKEN_INVALID', '拿技术设置的令牌来扫描：拒（令牌绑动作）');
  r = await F.call({ action: 'tradeRunScan', mode: 'scan', actionToken: TK });
  ck(r.ok === true, '令牌对：第一次放行（' + r.code + '）');
  F.setClock(F.CLOCK + 30000);
  nb = F.snapNew();
  r = await F.call({ action: 'tradeRunScan', mode: 'scan', actionToken: TK });
  ck(r.ok === false && r.code === 'SCAN_TOO_SOON' && r.msg === '刚扫描过，稍后再试' && F.newWrites(nb).length === 0, '30 秒后第二次：拒、零写入（' + r.code + '）');
  F.setClock(F.CLOCK + 61000);
  r = await F.call({ action: 'tradeRunScan', mode: 'scan', actionToken: TK });
  ck(r.ok === true, '过 60 秒：再放行（' + r.code + '）');
});

// 2026-10-12 线上 aitrade 定时 RUN_* 卡死（lease 为 null 时 update 拍平报错）的演练。桩（lab/stubs/wx-server-sdk.js，aitrade 夹具打开 __FLATTEN）按真机拍平对象、父字段为 null 即抛。
// 反证见 tick-mutations.js：去掉 tick.js 的 acquire / save 的 store.whole 任一处，下面对应断言必须红。
T('M15', '线上卡死复现：send 空闲(lease=null)、scan 租约过期(cursor/counts 为 null/空)→ 两个 kind 都能领取收尾；空库连跑；续扫 counts 整体替换；某 kind 抛错不拖死另一个', async ck => {
  const runBase = (k, over) => Object.assign({ _id: 'RUN_' + k, kind: k, fence: 1, cursor: null, watermark: null, lastStartedAt: null, lastCompletedAt: null, counts: {}, errorCodes: [] }, over);
  // a. 线上状态
  fresh4();
  S.ai_trade_runs = [runBase('send', { state: 'idle', lease: null, lastCompletedAt: '2026-10-12T06:25:01.541Z' }),
    runBase('scan', { state: 'running', lease: { owner: 'dead', until: F.CLOCK - 1000 } })];
  const list = () => [1, 2].map(i => cand(i));
  let R = rule(list);
  let r = await tick({ owner: 'w1', rules: [R] });
  ck(kind(r, 'send') && kind(r, 'send').state === 'done', 'a 线上状态：send（lease=null）正常领取并完成（' + JSON.stringify(kind(r, 'send')) + '）');
  ck(kind(r, 'scan') && kind(r, 'scan').state === 'completed', 'a 线上状态：scan 接手并扫完（' + JSON.stringify(kind(r, 'scan')) + '）');
  let d = runDoc('scan'), ds = runDoc('send');
  ck(d.fence === 2 && d.state === 'idle' && d.lease === null && d.lastCompletedAt && d.cursor === null && d.counts.cases === 2, 'a scan：fence 1→2、idle、lease null、有 lastCompletedAt、cursor null、counts.cases=2');
  ck(ds.fence === 2 && ds.state === 'idle' && ds.lease === null && ds.lastCompletedAt !== '2026-10-12T06:25:01.541Z', 'a send：fence 2、idle、lease null、lastCompletedAt 已更新');
  // b. 全新空库连跑三次
  fresh4();
  R = rule(list);
  for (let i = 0; i < 3; i++) {
    r = await tick({ owner: 'w' + i, rules: [R] });
    ck(kind(r, 'send') && kind(r, 'send').state === 'done' && kind(r, 'scan') && (kind(r, 'scan').state === 'completed' || kind(r, 'scan').state === 'skipped'), 'b 空库第 ' + (i + 1) + ' 次：send done、scan ' + JSON.stringify(kind(r, 'scan')));
    ck(['send', 'scan'].every(k => runDoc(k) && runDoc(k).state === 'idle' && runDoc(k).lease === null && runDoc(k).fence === i + 1), 'b 第 ' + (i + 1) + ' 次后：两条 run 都 idle、lease null、fence=' + (i + 1));
    F.setClock(Date.now() + 6 * MIN);
  }
  ck(runDoc('scan').lastCompletedAt && S.ai_trade_cases.length === 2, 'b 三轮后案例 2 个不重复');
  // c. 续扫：cursor 落库、下次续完；counts 整体替换
  fresh4({ worker: { maxCases: 3 } });
  const L7 = () => [1, 2, 3, 4, 5, 6, 7].map(i => cand(i));
  R = rule(L7);
  S.ai_trade_runs = [runBase('scan', { state: 'idle', lease: null, counts: { staleKey: 9, cases: 99 } })];
  r = await tick({ owner: 'w1', rules: [R], kinds: ['scan'] });
  d = runDoc('scan');
  ck(kind(r, 'scan').state === 'partial' && d.cursor && d.cursor.rule === 0 && d.lease === null && d.state === 'idle', 'c 第 1 轮 partial：cursor 落库、lease 释放（' + JSON.stringify(kind(r, 'scan')) + '）');
  F.setClock(Date.now() + MIN); r = await tick({ owner: 'w1', rules: [R], kinds: ['scan'] });
  F.setClock(Date.now() + MIN); r = await tick({ owner: 'w1', rules: [R], kinds: ['scan'] });
  d = runDoc('scan');
  ck(kind(r, 'scan').state === 'completed' && d.cursor === null && d.counts.cases === 7 && d.counts.expired === 0, 'c 续扫完成：cursor 清空、counts 为 {cases:7, expired:0}');
  ck(Object.keys(d.counts).sort().join() === 'cases,expired', 'c counts 整体替换：旧键 staleKey 不残留（' + Object.keys(d.counts).join() + '）');
  // d. 一个 kind 的 acquire 抛错不拖死另一个：第一次 txRetry（send 的 acquire）抛，scan 照跑
  fresh4();
  const st = M('store.js'), orig = st.txRetry; let thrown = 0;
  st.txRetry = function () { if (!thrown++) return Promise.reject(new Error('模拟 acquire 写入失败')); return orig.apply(this, arguments); };
  const errs = []; const ce = console.error; console.error = function () { errs.push(Array.prototype.slice.call(arguments).join(' ')); };
  try { r = await tick({ owner: 'w1', rules: [rule(list)] }); } finally { console.error = ce; st.txRetry = orig; }
  ck(kind(r, 'send') && kind(r, 'send').state === 'failed' && kind(r, 'send').reason === 'KIND_THREW', 'd send 抛错：记 failed / KIND_THREW（' + JSON.stringify(kind(r, 'send')) + '）');
  ck(kind(r, 'scan') && kind(r, 'scan').state === 'completed' && runDoc('scan').state === 'idle', 'd scan 照跑完成、收尾 idle');
  ck(errs.some(x => x.indexOf('模拟 acquire 写入失败') >= 0), 'd console.error 记了错误 message（' + errs.join(' | ') + '）');
});

module.exports = { cases: cases };
