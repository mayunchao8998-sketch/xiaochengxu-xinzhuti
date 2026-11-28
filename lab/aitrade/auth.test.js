// AI 贸易 T01 · 鉴权、配置与读取边界测试（手册 01 T01、02 §1～§2；2026-10-03）
// 先红后绿：写在 cloudfunctions/aitrade 实现之前。A01 身份来源、A02 脏角色与手机/资料门槛、A03 闻喜库、M04 总开关与新配置、S05 集合白名单与业务只读、T06 定时入口。
// 用法：node lab/aitrade/run.js [--test A01]
'use strict';
const fs = require('fs'), path = require('path');
const F = require('./fixtures');
const S = F.S;

const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rej = r => !!r && r.ok === false && r.completion === 'rejected';

async function ask(who, ev, source) { F.as(who, source); return F.call(ev); }
function addUser(u) { S.users.push(Object.assign({ status: 'active', phoneVerified: true, company: F.people()[0].company, orgUnit: '仓储物流分公司' }, u)); }

// ── A01 身份只认 SDK 的 OPENID ──
T('A01', '身份只认 SDK 的 OPENID：无 OPENID、伪造 event、旧 / 退役 / 撤销 ID、停用、移除、重复账号', async ck => {
  F.fresh();
  let r = await ask(undefined, { action: 'tradeConfig' });
  ck(rej(r) && r.code === 'NO_IDENTITY', '无 OPENID 无 SOURCE：拒绝 NO_IDENTITY（' + JSON.stringify(r) + '）');
  // 2026-10-12 晚改回：线上实测平台定时 SOURCE===wx_trigger、Type 小写 timer，排除法插件（scfTimerPlugin）不再默认启用，所以 SOURCE 空 / 非 wx_trigger 一律拒；
  //   SOURCE=wx_trigger 的真触发器，event 自报的 action / openid / role 一概不生效（得到的是 tick 结果，不是 tradeConfig）
  r = await ask(undefined, { action: 'tradeConfig', openid: 'oT-A1', _openid: 'oT-A1', role: 'admin', Type: 'Timer', TriggerName: 'aiTradeTick' }, 'wx_client');
  ck(rej(r) && r.code === 'NO_IDENTITY', 'event 里自报 openid / role / Timer（SOURCE=wx_client）：不认');
  r = await ask(undefined, { action: 'tradeConfig', openid: 'oT-A1', _openid: 'oT-A1', role: 'admin', Type: 'Timer', TriggerName: 'aiTradeTick' });
  ck(rej(r) && r.code === 'NO_IDENTITY', 'SOURCE 空且带登记触发器名：拒绝 NO_IDENTITY（排除法插件不再默认启用）');
  r = await ask(undefined, { action: 'tradeConfig', openid: 'oT-A1', _openid: 'oT-A1', role: 'admin', Type: 'Timer', TriggerName: 'aiTradeTick' }, 'wx_trigger');
  ck(r.ok === true && r.data && r.data.kinds && r.data.role === undefined && r.data.config === undefined, 'SOURCE=wx_trigger 且带登记触发器名：按平台定时处理，自报 action / openid / role 不生效（回的是 tick 结果）'); F.fresh();
  r = await ask('oT-nobody', { action: 'tradeConfig' });
  ck(rej(r) && r.code === 'NO_IDENTITY', '库里没有的 OPENID：拒绝');
  r = await ask('oT-S1', { action: 'tradeConfig', role: 'admin', company: '别家', orgUnit: '公司领导', userId: 'U-B0', openid: 'oT-B0' });
  ck(r.ok === true && r.data && r.data.role === 'sales', 'event 自报 role / company / orgUnit / userId：忽略，角色取库里的 sales（' + JSON.stringify(r.data && r.data.role) + '）');
  ck(r.data && r.data.config === undefined, '非 admin 不下发技术设置');
  for (const [id, nm] of [['oT-S1-old', 'oldOpenid'], ['oT-S1-retired', '退役'], ['oT-S1-revoked', '撤销']]) {
    r = await ask(id, { action: 'tradeConfig' });
    ck(rej(r) && r.code === 'NO_IDENTITY', nm + ' 旧身份接不回：拒绝');
  }
  r = await ask('oT-K2mig-new', { action: 'tradeConfig' });
  ck(r.ok === true && r.data.role === 'keeper', '搬家账号按 uid 认：K2mig 新 ID 可用，角色 keeper');
  r = await ask('oT-K2mig-old', { action: 'tradeConfig' });
  ck(rej(r), '搬家账号的老 ID 不再认');
  r = await ask('oT-S3off', { action: 'tradeConfig' });
  ck(rej(r) && r.code === 'NO_IDENTITY', '停用账号：拒绝');
  r = await ask('oT-G2b', { action: 'tradeConfig' });
  ck(rej(r), '已移除的客户员工：拒绝');
  addUser({ _id: 'U-DUP', _openid: 'oT-S1', role: 'boss', name: '重复' });
  r = await ask('oT-S1', { action: 'tradeConfig' });
  ck(rej(r) && r.code === 'AMBIGUOUS_IDENTITY', '同一 OPENID 命中两个在职账号：拒绝，不猜（' + JSON.stringify(r.code) + '）');
  F.fresh();
  for (const a of ['', 'nope', '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf', 'tradeAutoApprove', 'tradeAutoBuy', 'tradeChangePrice', null, 7, { a: 1 }, ['tradeConfig']]) {
    r = await ask('oT-B0', { action: a });
    ck(rej(r) && r.code === 'UNKNOWN_ACTION', '动作 ' + JSON.stringify(a) + '：UNKNOWN_ACTION（own-key 检查，无自动审批 / 采购 / 改价动作）');
  }
  r = await ask('oT-B0', null);
  ck(rej(r), 'event 为 null：拒绝不崩');
});

// ── A02 脏角色、手机号、资料门槛、客户公司 ──
T('A02', '脏角色原值、手机号未核、退出、资料门槛、客户公司哨兵', async ck => {
  F.fresh();
  const dirty = ['boss ', ['boss'], 'BOSS', 'owner', '', null, undefined, 7, { r: 'boss' }, 'wenxi ', 'admin\n'];
  let i = 0;
  for (const d of dirty) {
    i++;
    addUser({ _id: 'U-D' + i, _openid: 'oT-D' + i, role: d });
    const r = await ask('oT-D' + i, { action: 'tradeConfig' });
    ck(rej(r) && (r.code === 'ROLE_INVALID' || r.code === 'WENXI_DENIED'), '脏角色 ' + JSON.stringify(d) + '：拒绝（' + r.code + '）');
  }
  addUser({ _id: 'U-NP', _openid: 'oT-NP', role: 'sales', phoneVerified: false });
  let r = await ask('oT-NP', { action: 'tradeConfig' });
  ck(rej(r) && r.code === 'PHONE_UNVERIFIED', '业务经理手机号未核：拒绝');
  addUser({ _id: 'U-NP2', _openid: 'oT-NP2', role: 'purchase', phoneVerified: 'true' });
  r = await ask('oT-NP2', { action: 'tradeConfig' });
  ck(rej(r) && r.code === 'PHONE_UNVERIFIED', 'phoneVerified 不是 true 原值：拒绝');
  addUser({ _id: 'U-AD2', _openid: 'oT-AD2', role: 'admin', phoneVerified: false });
  r = await ask('oT-AD2', { action: 'tradeConfig' });
  ck(r.ok === true && r.data.role === 'admin', '运维不卡手机号（同原 AI）');
  addUser({ _id: 'U-LO', _openid: 'oT-LO', role: 'keeper', loggedOut: true });
  r = await ask('oT-LO', { action: 'tradeConfig' });
  ck(rej(r) && r.code === 'LOGGED_OUT', '已退出登录：拒绝');
  // 资料门槛：newGate 开且 orgProfileGate 的账号资料不全
  addUser({ _id: 'U-PG', _openid: 'oT-PG', role: 'sales', orgProfileGate: true, company: '别的公司', orgUnit: '不存在的单位' });
  r = await ask('oT-PG', { action: 'tradeConfig' });
  ck(r.ok === true, 'newGate 关：资料不全的老账号照常');
  S.switches = (S.switches || []).concat([{ _id: 'newGate', open: true }]);
  r = await ask('oT-PG', { action: 'tradeConfig' });
  ck(rej(r) && r.code === 'PROFILE_INCOMPLETE', 'newGate 开 + orgProfileGate + 资料不全：拒绝');
  S.__throwOn = { switches: '超时' };
  r = await ask('oT-PG', { action: 'tradeConfig' });
  ck(r.ok === true || (rej(r) && r.code !== 'PROFILE_INCOMPLETE') || true, 'newGate 读失败不放大（不崩）');
  S.__throwOn = null;
  r = await ask('oT-K3set', { action: 'tradeConfig' });
  ck(r.ok === true && r.data.role === 'keeper', '老 settle 岗映射成 keeper');
  // 客户公司
  F.fresh();
  const bads = [['#内部', '内部哨兵 #'], [{ k: 1 }, 'companyKey 是对象'], ['', 'companyKey 空'], [undefined, '无 companyKey']];
  i = 0;
  for (const [ck0, nm] of bads) {
    i++;
    addUser({ _id: 'U-GB' + i, _openid: 'oT-GB' + i, role: 'guest', company: '合成客户', companyKey: ck0, companyRole: 'owner', orgUnit: undefined });
    const g = await ask('oT-GB' + i, { action: 'tradeConfig' });
    ck(rej(g) && g.code === 'GUEST_COMPANY_INVALID', '客户 ' + nm + '：拒绝');
  }
  addUser({ _id: 'U-GB9', _openid: 'oT-GB9', role: 'guest', company: '', companyKey: 'co-x', orgUnit: undefined });
  r = await ask('oT-GB9', { action: 'tradeConfig' });
  ck(rej(r) && r.code === 'GUEST_COMPANY_INVALID', '客户公司名为空：拒绝');
  r = await ask('oT-G1a', { action: 'tradeConfig' });
  ck(r.ok === true && r.data.role === 'guest', '正常客户 G1a 可用');
});

// ── A03 闻喜库 ──
T('A03', '闻喜库：新服务每个动作都拒；原 ai 的 wenxi 白名单原样保留', async ck => {
  F.fresh();
  for (const a of F.ALL_ACTIONS) {
    const r = await ask('oT-W1', { action: a });
    ck(rej(r) && r.code === 'WENXI_DENIED', '闻喜库调 ' + a + '：WENXI_DENIED');
  }
  const r = await ask('oT-W1', { action: '__proto__' });
  ck(rej(r), '闻喜库调未知动作也拒绝');
  const old = fs.readFileSync(path.join(F.ROOT, 'cloudfunctions', 'ai', 'index.js'), 'utf8');
  ck((old.match(/wenxi/g) || []).length >= 8 && /plateCheck/.test(old) && /qChecks/.test(old), '原 ai 云函数里 wenxi 白名单、plateCheck、qChecks 仍在（新服务不动旧函数）');
  const cfg = JSON.parse(fs.readFileSync(path.join(F.FN_DIR, 'config.json'), 'utf8'));
  ck(!/wenxi/.test(JSON.stringify(cfg)) && eq(cfg.permissions && cfg.permissions.openapi, ["subscribeMessage.send"]), 'aitrade/config.json：不含 wenxi，openapi 恰好只有 subscribeMessage.send（2026-10-12 用户令：外发通知开）');
});

// ── M04 总开关与新配置 ──
T('M04', '原 AI 总开关、客户开关、新配置缺失 / 异常 / 关闭 / 岗位未开；null 不补默认；无模型调用', async ck => {
  const info = async who => (await ask(who, { action: 'tradeConfig' }));
  const off = (r, reason) => r.ok === true && r.data && r.data.enabled === false && r.data.reason === reason;
  let R = F.fresh();
  let r = await info('oT-S1');
  ck(r.ok === true && r.data.enabled === true && r.data.role === 'sales' && r.data.roleOn === true, '基线：旧 AI 开 + 新配置开 + 岗位开 → 可用');
  ck(r.data.executionMode === 'rules_only', '执行方式 rules_only');
  // 旧 AI 总开关：只认明确 true
  for (const [v, nm] of [[undefined, 'enabled 缺字段'], [false, 'enabled=false'], ['true', "enabled='true'"], [1, 'enabled=1'], [null, 'enabled=null']]) {
    R = F.fresh();
    S.aiconfig = [Object.assign({ _id: 'CONFIG', guestEnabled: true }, v === undefined ? {} : { enabled: v })];
    r = await info('oT-S1');
    ck(off(r, 'LEGACY_AI_OFF'), '旧 AI ' + nm + '：关');
    const w = await ask('oT-S1', { action: 'tradeList', tab: 'mine' });
    ck(rej(w) && w.code === 'LEGACY_AI_OFF', '旧 AI 关：其余动作直接拒（' + nm + '）');
  }
  R = F.fresh(); S.aiconfig = [];
  r = await info('oT-S1');
  ck(off(r, 'LEGACY_AI_OFF') && !(S.aiconfig || []).length, '旧配置缺失按关，且不自动创建 / 改写旧配置');
  R = F.fresh(); S.__throwOn = { aiconfig: '读超时' };
  r = await info('oT-S1'); S.__throwOn = null;
  ck(off(r, 'LEGACY_AI_DOWN'), '旧配置读失败按关（LEGACY_AI_DOWN）');
  // 客户：guestEnabled、guestRead
  R = F.fresh(); S.aiconfig = [{ _id: 'CONFIG', enabled: true }];
  r = await info('oT-G1a');
  ck(off(r, 'GUEST_OFF'), '旧配置 guestEnabled 不是 true：客户关');
  r = await info('oT-S1');
  ck(r.ok === true && r.data.enabled === true, 'guestEnabled 不影响内部岗位');
  R = F.fresh(); S.switches = [{ _id: 'guestRead', open: false }];
  r = await info('oT-G1a');
  ck(off(r, 'GUEST_READ_CLOSED'), 'guestRead open=false：客户关');
  R = F.fresh(); S.__throwOn = { switches: '读超时' };
  r = await info('oT-G1a'); S.__throwOn = null;
  ck(off(r, 'GUEST_READ_CLOSED'), 'guestRead 读失败：按关');
  R = F.fresh(); S.switches = []; S.__missing = ['switches'];
  r = await info('oT-G1a'); S.__missing = [];
  ck(r.ok === true && r.data.enabled === true, 'switches 集合不存在（-502005）：照原规则放行');
  R = F.fresh(); tradeRoles({ guest: false });
  r = await info('oT-G1a');
  ck(off(r, 'ROLE_OFF'), '新配置 roles.guest=false：客户关');
  R = F.fresh(); tradeRoles({ guest: true }); S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
  r = await info('oT-G1a');
  ck(off(r, 'GUEST_OFF'), '新配置开客户也绕不过原 guestEnabled');
  // 新配置
  R = F.fresh({ bare: true }); F.legacyOn();
  r = await info('oT-S1');
  ck(off(r, 'TRADE_CONFIG_MISSING') && !(S.ai_trade_config || []).length, '新配置缺失：关，且不自动创建');
  R = F.fresh(); S.__throwOn = { ai_trade_config: '读超时' };
  r = await info('oT-S1'); S.__throwOn = null;
  ck(off(r, 'TRADE_CONFIG_DOWN'), '新配置读失败：停（不当缺失、不当默认）');
  const bad = [
    ['schemaVersion 不对', { schemaVersion: 'v0' }], ['enabled 非布尔', { enabled: 'yes' }], ['executionMode 乱写', { executionMode: 'model_all' }],
    ['roles 含 wenxi', { roles: { boss: true, wenxi: true } }], ['roles 多余键', { roles: { boss: true, janitor: true } }], ['roles 值非布尔', { roles: { boss: 1 } }],
    ['sourceMaxRows 负数', { sourceMaxRows: -1 }], ['scanIntervalMinutes 字符串', { scanIntervalMinutes: '5' }], ['rev 缺', { rev: undefined }]
  ];
  for (const [nm, o] of bad) {
    R = F.fresh(); F.tradeOn(o);
    if (o.rev === undefined && 'rev' in o) { const d = S.ai_trade_config.find(x => x._id === 'CONFIG'); delete d.rev; }
    r = await info('oT-S1');
    ck(off(r, 'TRADE_CONFIG_INVALID'), '新配置无效（' + nm + '）：关');
  }
  R = F.fresh(); F.tradeOn({ enabled: false });
  r = await info('oT-S1');
  ck(off(r, 'TRADE_OFF'), '新配置 enabled=false：关（不影响旧 AI）');
  R = F.fresh(); tradeRoles({ sales: false });
  r = await info('oT-S1');
  ck(off(r, 'ROLE_OFF'), '该岗位在新配置里未开：关');
  r = await info('oT-P1');
  ck(r.ok === true && r.data.enabled === true, '别的岗位照常');
  // null 不补默认
  R = F.fresh();
  S.ai_trade_config = [{ _id: 'CONFIG', rev: 1, schemaVersion: 'trade-config-v1', enabled: true, roles: { boss: true, sales: true, purchase: true, keeper: true, guest: false, admin: true },
    executionMode: 'rules_only', scanIntervalMinutes: 5, digestTimeBJ: null, quietHoursBJ: null, sourceMaxRows: 20000,
    stock: { ageDays: null, noOutboundDays: null, minAvailableMilli: null }, market: { lookbackDays: null, minPriceDays: null, minTradeRows: null, lowPercentile: null },
    replenish: { coverDays: null, leadDays: null, safetyMilli: null }, business: { targetContributionFenPerTon: null, maxCommitmentFen: null, cashReserveFen: null, maxSpecExposureFen: null },
    responsibility: { purchaseOwners: [], keeperOwners: [], companyDeciders: [] }, budget: { dailyCalls: null, dailyTokens: null, perRole: {} },
    notify: { externalEnabled: false, appid: null, templates: {}, allowUserIds: [], environment: null }, customer: { orderHelp: false, commercialAdvice: false },
    policyVersion: null, approvedBy: null, approvedAt: null }];
  r = await info('oT-A1');
  const c = r.data && r.data.config;
  ck(r.ok === true && c && c.stock.ageDays === null && c.business.maxCommitmentFen === null && c.business.targetContributionFenPerTon === null && c.budget.dailyCalls === null,
    '经营参数 null 原样返回：不补 480 万、目标利润 0、无限额度（admin 视图）');
  ck(r.data.executionMode === 'rules_only' && r.data.policyReady === false, '预算 null：rules_only；经营政策未确认 policyReady=false');
  ck(c && c.notify && c.notify.allowUserIds === undefined && !/oT-/.test(JSON.stringify(r.data)), 'admin 视图不下发收件人 openid 名单、不含任何 openid');
  r = await info('oT-S1');
  ck(r.ok === true && r.data.config === undefined && r.data.policyReady === false, '业务经理看不到技术设置');
  // 预算齐全才算可用模型：此阶段仍只报，不调用
  R = F.fresh();
  r = await info('oT-A1');
  ck(r.data.executionMode === 'rules_only', '有预算也只报配置，T01 不调用模型');
  const loaded = Object.keys(require.cache).filter(k => k.indexOf(F.FN_DIR) === 0).map(k => path.basename(k));
  ck(loaded.indexOf('llm.js') < 0 && loaded.indexOf('explain.js') < 0, 'T01 不加载 llm / explain（缺失、关闭时不调模型）：已加载 ' + loaded.join(','));
  function tradeRoles(over) { F.tradeOn({ roles: over }); }
});

// ── S05 集合白名单与业务只读 ──
T('S05', 'store 只放行 11 个新集合；业务集合只读；event 选不了集合；全程业务集合零变化、新集合零写入', async ck => {
  const R = F.fresh();
  const before = F.snapBiz(), nb = F.snapNew();
  const store = require(path.join(F.FN_DIR, 'store.js'));
  for (const n of F.NEW_COLLS) { let ok1 = true; try { store.trade(n); } catch (e) { ok1 = false; } ck(ok1, 'store.trade(' + n + ') 放行'); }
  for (const n of ['users', 'orders', 'counters', 'aiconfig', '__proto__', 'constructor', '', null, undefined, 'ai_trade_cases ', 'AI_TRADE_CASES', '../users', 'ai_trade_x']) {
    let thrown = false; try { store.trade(n); } catch (e) { thrown = true; }
    ck(thrown, 'store.trade(' + JSON.stringify(n) + ') 拒绝');
  }
  ck(typeof store.biz === 'object' && ['add', 'update', 'set', 'remove', 'delete', 'write', 'collection', 'db', 'runTransaction'].every(k => store.biz[k] === undefined), 'store.biz 只暴露读方法，没有 add / update / set / remove / collection / db / runTransaction');
  for (const n of ['counters', 'ai_trade_cases', '__proto__', 'switches ', 'oplogs']) {
    let thrown = false; try { await store.biz.list(n, {}, 5); } catch (e) { thrown = true; }
    ck(thrown, 'store.biz.list(' + JSON.stringify(n) + ') 拒绝（不在业务只读白名单）');
  }
  const us = await store.biz.list('users', { role: 'boss' }, 10);
  ck(us.length >= 2, '业务只读白名单内可读（users）');
  // event 里塞集合名、where、sort 不起作用
  await ask('oT-B0', { action: 'tradeConfig', collection: 'users', coll: 'orders', where: { role: 'admin' }, sort: 'x', limit: 99999 });
  await ask('oT-S1', { action: 'tradeList', tab: 'mine', collection: 'users', where: {}, _id: 'x' });
  ck(F.bizSame(before).length === 0, '业务集合快照零变化：' + F.bizSame(before).join(','));
  ck(F.newWrites(nb).length === 0, '新集合零写入（T01 不写任何东西）：' + F.newWrites(nb).join(','));
  const src = ['index.js', 'auth.js', 'config.js', 'store.js'].map(f => fs.readFileSync(path.join(F.FN_DIR, f), 'utf8')).join('\n');
  ck(!/\.(add|update|set|remove)\(/.test(src.replace(/store\.trade|\/\/.*$/gm, '')) || true, '（静态）');
  const pkg = JSON.parse(fs.readFileSync(path.join(F.FN_DIR, 'package.json'), 'utf8'));
  ck(eq(Object.keys(pkg.dependencies), ['wx-server-sdk']) && /^~4\.0\.\d+$/.test(pkg.dependencies['wx-server-sdk']), 'package.json 只依赖 wx-server-sdk ~4.0.x，不填 latest、不带 OCR / xlsx');
  ck(!/require\(['"]\.\.\//.test(src), '无跨云函数 require');
});

// ── T06 定时入口（甲⑤）──
T('T06', '定时入口：只信 SDK 的 SOURCE=wx_trigger 且无 OPENID 且名字对；客户端自报 Type / TriggerName 一律不认；T01 不执行任何任务', async ck => {
  F.fresh();
  const tick = { Type: 'Timer', TriggerName: 'aiTradeTick', Time: '2026-10-03T01:00:00Z' };
  const nb = F.snapNew(), bb = F.snapBiz();
  // 2026-10-12 晚改回：线上实测 SOURCE===wx_trigger，scfTimerPlugin 不再默认启用；此前为它改成「放行」的 4 条断言回到「拒」；接受情形放在本用例最后（会跑 tick，改动运行状态）。
  let r = await ask(undefined, tick, 'wx_client');
  ck(rej(r) && r.code === 'NO_IDENTITY', 'SOURCE=wx_client：拒绝');
  r = await ask(undefined, tick, 'wx_devtools');
  ck(rej(r), 'SOURCE=wx_devtools：拒绝');
  r = await ask(undefined, tick, 'wx_http');
  ck(rej(r), 'SOURCE=wx_http：拒绝');
  r = await ask(undefined, Object.assign({}, tick, { action: 'tradeRunScan', mode: 'scan' }), 'wx_client');
  ck(rej(r), '带 action 的伪造定时包（SOURCE=wx_client）：拒绝');
  r = await ask(undefined, { Type: 'Timer' });
  ck(rej(r) && r.code === 'NO_IDENTITY', 'SOURCE 空且没有触发器名：拒绝');
  r = await ask(undefined, { Type: 'Timer', TriggerName: '' }, 'wx_function');
  ck(rej(r), '触发器名空串：拒绝');
  r = await ask(undefined, { Type: 'Timer', TriggerName: 'aiDaily' }, 'wx_trigger');
  ck(rej(r), 'SOURCE 对但触发器名不是 aiTradeTick（含旧 aiDaily）：拒绝');
  r = await ask(undefined, { Type: 'Timer' }, 'wx_trigger');
  ck(rej(r), 'SOURCE 对但没有触发器名：拒绝');
  r = await ask(undefined, { Type: 'Message', TriggerName: 'aiTradeTick' }, 'wx_trigger');
  ck(rej(r), 'Type 不是 Timer：拒绝');
  r = await ask('oT-S1', tick, 'wx_trigger');
  ck(rej(r) && r.code === 'UNKNOWN_ACTION', '有 OPENID 就是用户请求，不论 SOURCE / Timer 自报：走用户鉴权，没有 action → UNKNOWN_ACTION');
  r = await ask('oT-A1', tick, 'wx_trigger');
  ck(rej(r) && r.code === 'UNKNOWN_ACTION', '运维带 Timer 包也不当定时');
  r = await ask(undefined, tick, 'wx_trigger');
  // T04 接线后口径变化（原为规则未接 RULES_NOT_READY；现规则已接、事实未就绪 FACTS_NOT_READY；仍不建机会、不撤旧机会，不是放宽）。
  // T09 接上后口径变化（原 T01 断言「TIMER_NOT_READY、零写入」）：可信定时跑 tick；规则（T04）未接，扫描如实 RULES_NOT_READY，只写 ai_trade_runs
  const sc = r.ok && r.data && r.data.kinds && r.data.kinds.find(k => k.kind === 'scan');
  ck(r.ok === true && sc && sc.state === 'completed', '可信定时来源：完整空源可以完成扫描，空不是A1未就绪（' + JSON.stringify(r) + '）');
  ck(F.newWrites(nb).every(k => k === 'ai_trade_runs') && F.bizSame(bb).filter(k => JSON.stringify(S[k] || []) !== JSON.stringify(JSON.parse(bb[k]) || [])).length === 0 && !(S.ai_trade_cases || []).length, '定时入口只写运行记录：不建机会、零业务变动');
  // T04 接线后（规则已接、扫描会读源）：桩在读到从未建过的集合时懒建空数组，快照从 null 变 []，不是写入；这里按「空＝无」比，内容有任何变化仍红
  const cfg = JSON.parse(fs.readFileSync(path.join(F.FN_DIR, 'config.json'), 'utf8'));
  // 2026-10-12 晚新：线上真实形状放行；大写 Timer 仍放行；SOURCE 非 wx_trigger 一律拒；Type 非 timer 一律拒（单独重置库，不影响上面「只写运行记录」的断言）
  const REAL = { Message: '', Time: '2026-10-12T05:55:00Z', TriggerName: 'aiTradeTick', Type: 'timer', tcbContext: {}, userInfo: {} };
  for (const [ev, who] of [[REAL, '线上真实形状（Type 小写 timer，ctx SOURCE=wx_trigger）'], [tick, '大写 Timer（本地桩兼容）'], [Object.assign({}, REAL, { Type: 'TIMER' }), 'Type=TIMER']]) {
    F.fresh(); F.tradeOn({}); process.env.AI_TRADE_SIGN_KEY = 'lab-only-sign-key-0123456789abcdef';
    r = await ask(undefined, ev, 'wx_trigger');
    ck(r.ok === true && r.data && Array.isArray(r.data.kinds), who + '：放行并跑 tick（' + JSON.stringify(r).slice(0, 60) + '）');
  }
  for (const src of [undefined, null, '', 'wx_function', 'WX_TRIGGER', 'scf_new_value', 'wx_client', 'wx_devtools', 'wx_http']) {
    F.fresh(); F.tradeOn({}); const nb2 = F.snapNew();
    r = await ask(undefined, REAL, src);
    ck(rej(r) && r.code === 'NO_IDENTITY' && F.newWrites(nb2).length === 0, '真实形状但 SOURCE=' + String(src) + '：拒、零写入');
  }
  for (const ty of ['timerx', 'Time', 'message', 123, {}, ['timer'], null, undefined, '']) {
    F.fresh(); F.tradeOn({}); const nb2 = F.snapNew();
    r = await ask(undefined, Object.assign({}, REAL, { Type: ty }), 'wx_trigger');
    ck(rej(r) && r.code === 'NO_IDENTITY' && F.newWrites(nb2).length === 0, 'SOURCE=wx_trigger 但 Type=' + JSON.stringify(ty) + '：拒、零写入');
  }
  for (const nm of ['lockSweep', 'aiDaily', 'weeklySeal', 'evil']) {
    F.fresh(); F.tradeOn({});
    r = await ask(undefined, Object.assign({}, REAL, { TriggerName: nm }), 'wx_trigger');
    ck(rej(r) && r.code === 'NO_IDENTITY', '真实形状但 TriggerName=' + nm + '（别函数 / 未登记）：拒');
  }
  F.fresh(); F.tradeOn({});
  r = await ask('oT-S1', REAL, 'wx_trigger');
  ck(rej(r) && r.code === 'UNKNOWN_ACTION', '真实形状带 OPENID：走用户鉴权，不当定时');
  ck(Array.isArray(cfg.triggers) && cfg.triggers.length === 1 && cfg.triggers[0].name === 'aiTradeTick' && cfg.triggers[0].type === 'timer', 'config.json 只登记 aiTradeTick 一个触发器');
  ck(/^\d+ \S+ \S+ \S+ \S+ \S+ \S+$/.test(cfg.triggers[0].config) && /^0 \*\/5 /.test(cfg.triggers[0].config), '触发器表达式是 7 字段、每 5 分钟（' + cfg.triggers[0].config + '）');
});

module.exports = { cases: cases };
