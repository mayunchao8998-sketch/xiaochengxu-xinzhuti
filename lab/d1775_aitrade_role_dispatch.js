// d1775 · 2026-10-12 用户令：智能体建议的询价、库存核实「按岗位分，不按名字分」；外发通知开。
//   甲 询价（quote）派给当前所有有效采购岗、库存核实（verify）派给当前所有有效库管岗；不再读 purchaseOwners / keeperOwners；一个都没有＝待分派。
//     决定类（decide）仍只认 companyDeciders；转交目标＝该岗位有效人员；安排核实的候选库管＝所有有效库管岗（上限 20）。
//   乙 config.json 带 subscribeMessage.send；tradeConfig 下发订阅模板 id；设置页打开微信通知先 wx.requestSubscribeMessage，拒绝则开关不置开。
// 每处修改带撤修反证：把改的那句换回去，对应断言必须红（子进程只跑该项）。
// 用法：node lab/d1775_aitrade_role_dispatch.js              （全跑＋反证）
//       node lab/d1775_aitrade_role_dispatch.js --only R01   （子进程用）
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const HERE = __dirname, ROOT = path.join(HERE, '..');
const F = require('./aitrade/fixtures');
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cases = [];
const T = (id, name, fn, mut) => cases.push({ id: id, name: name, fn: fn, mut: mut });
const REC = 'cloudfunctions/aitrade/recipients.js', FB = 'cloudfunctions/aitrade/feedback.js', VJ = 'cloudfunctions/aitrade/verify.js', NJ = 'cloudfunctions/aitrade/notify.js', ST = 'miniprogram/pages/aitrade/settings.js';

const cand = over => Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'quote', role: 'purchase' }, { taskKind: 'verify', role: 'keeper' }] }, over || {});
const cfg = () => F.S.ai_trade_config.find(c => c._id === 'CONFIG');
const ids = list => list.map(x => x.userId).filter(Boolean).sort();
const idsOf = (kind) => (F.S.ai_trade_tasks || []).filter(t => !t.docKind && t.taskKind === kind).map(t => t.userId).sort();
// 在 K1 / P1 的基础上加一位同岗位的人
const addUser = (id, role, over) => {
  const base = F.S.users.find(u => u._id === (role === 'purchase' ? 'U-P1' : 'U-K1'));
  const u = Object.assign({}, base, { _id: id, _openid: 'oT-' + id.slice(2), role: role }, over || {});
  F.S.users.push(u); return u;
};
const setup = async (resp) => {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  F.tradeOn({ responsibility: Object.assign({ companyDeciders: ['U-B0'] }, resp || {}) });
};
const up = over => M('store.js').upsertCase(cand(over), { cfg: cfg(), users: F.S.users });
const userOf = id => F.S.users.find(u => u._id === id);
const KEEPERS = ['U-K1', 'U-K2mig', 'U-K3set'];   // 夹具里的三位库管岗（K3set 是老结算岗，roleOf 算库管）

T('R01', '名单为空 / 名单写了别人 / 根本没有这两个字段：询价仍派给全部有效采购岗、库存核实派给全部有效库管岗', async ck => {
  for (const [label, resp] of [['名单为空', { purchaseOwners: [], keeperOwners: [] }], ['名单写了别的岗的人', { purchaseOwners: ['U-S1', 'U-K1'], keeperOwners: ['U-P1', 'U-B0'] }], ['没有这两个字段', {}]]) {
    await setup(resp);
    addUser('U-P2', 'purchase');
    await up();
    ck(idsOf('quote').join() === 'U-P1,U-P2', label + '：询价派给全部有效采购岗 P1、P2（' + idsOf('quote').join() + '）');
    ck(idsOf('verify').join() === KEEPERS.join(), label + '：库存核实派给全部有效库管岗（含老结算岗）（' + idsOf('verify').join() + '）');
    ck(!(F.S.ai_trade_tasks || []).some(t => t.taskKind === 'verify' && !t.userId) && !(F.S.ai_trade_tasks || []).some(t => t.taskKind === 'quote' && !t.userId), label + '：没有待分派');
  }
  // 直接用 resolve：cfg 整个没有 responsibility 也一样
  const r = M('recipients.js').resolve([{ taskKind: 'quote', role: 'purchase' }, { taskKind: 'verify', role: 'keeper' }], {}, F.S.users);
  ck(ids(r.filter(x => x.taskKind === 'quote')).join() === 'U-P1,U-P2' && ids(r.filter(x => x.taskKind === 'verify')).join() === KEEPERS.join(), '配置里没有 responsibility：照样按岗位');
  // 带 userId 的业务归属人照旧
  const r2 = M('recipients.js').resolve([{ taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'verify', role: 'keeper', userId: 'U-K1' }], {}, F.S.users);
  ck(r2.length === 2 && r2[0].userId === 'U-S1' && r2[1].userId === 'U-K1', 'needs 里带 userId 的（业务归属人）照旧，不展开成全岗位');
}, [REC, 'ROLE_POOL[nd.taskKind] && nd.role === ROLE_POOL[nd.taskKind]', 'false']);

T('R02', '新增一个有效库管后下一次自动带上；停用 / 登出 / 换岗后自动不带', async ck => {
  await setup({});
  await up();
  ck(idsOf('verify').join() === KEEPERS.join(), '起点：三位库管岗');
  addUser('U-K9', 'keeper');
  await up({ primaryBusinessRef: 'MS-2', specKey: 'HRB400E|18|12' });
  const t2 = (F.S.ai_trade_tasks || []).filter(t => !t.docKind && t.taskKind === 'verify' && t.caseId === F.S.ai_trade_cases[1]._id).map(t => t.userId).sort();
  ck(t2.join() === KEEPERS.concat('U-K9').join(), '新增 K9 后下一次自动带上（' + t2.join() + '）');
  const R = () => M('recipients.js').resolve([{ taskKind: 'verify', role: 'keeper' }], cfg(), F.S.users).map(x => x.userId).join();
  userOf('U-K9').status = 'disabled';
  ck(R() === KEEPERS.join(), '停用 K9：自动不带');
  userOf('U-K9').status = 'active'; userOf('U-K9').loggedOut = true;
  ck(R() === KEEPERS.join(), 'K9 登出：自动不带');
  userOf('U-K9').loggedOut = false; userOf('U-K9').role = 'purchase';
  ck(R() === KEEPERS.join(), 'K9 换成采购岗：不再是库管，不带');
  userOf('U-K9').role = 'settle';
  ck(R() === KEEPERS.concat('U-K9').join(), '结算岗（settle）沿用 roleOf 算库管：带上');
}, [REC, "valid(u, nd.role, nd.taskKind, gateOn) && typeof u._id === 'string' && !selfBookOff(u)).map(u => u._id);   // 按岗位", "valid(u, nd.role, nd.taskKind, gateOn) && typeof u._id === 'string' && !selfBookOff(u)).map(u => u._id).slice(0, 1);   // 按岗位"]);

T('R03', '一个有效的人都没有：待分派（userId=null），不派给别的岗', async ck => {
  await setup({ purchaseOwners: ['U-P1'], keeperOwners: KEEPERS });
  userOf('U-P1').status = 'disabled';
  F.S.users.forEach(u => { if (u.role === 'keeper' || u.role === 'settle') u.status = 'disabled'; });
  await up();
  const q = (F.S.ai_trade_tasks || []).filter(t => t.taskKind === 'quote'), v = (F.S.ai_trade_tasks || []).filter(t => t.taskKind === 'verify');
  ck(q.length === 1 && q[0].userId === null && q[0].state === 'unassigned', '没有有效采购岗（名单里的 P1 停用了）：一条待分派');
  ck(v.length === 1 && v[0].userId === null && v[0].state === 'unassigned', '没有有效库管岗：一条待分派');
  ck(!(F.S.ai_trade_tasks || []).some(t => ['U-S1', 'U-S2', 'U-A1', 'U-B1', 'U-B2'].indexOf(t.userId) >= 0), '没有顺手派给销售 / 运维 / 别的领导');
}, [REC, "if (!ok.length) out.push({ taskKind: nd.taskKind, role: nd.role, userId: null });", "if (!ok.length) out.push({ taskKind: nd.taskKind, role: nd.role, userId: nd.taskKind === 'verify' ? 'U-A1' : null });"]);

T('R04', '决定类仍只认 companyDeciders；诊断仍给运维', async ck => {
  await setup({ companyDeciders: ['U-B0'] });
  await up();
  ck(idsOf('decide').join() === 'U-B0', '公司领导 B1、B2 不在名单：不派（' + idsOf('decide').join() + '）');
  await setup({ companyDeciders: [] });
  await up();
  const d = (F.S.ai_trade_tasks || []).filter(t => t.taskKind === 'decide');
  ck(d.length === 1 && d[0].userId === null, '名单为空：决定类待分派（不按岗位派给全部领导）');
  const r = M('recipients.js').resolve([{ taskKind: 'diagnose', role: 'admin' }], cfg(), F.S.users);
  ck(r.length === 1 && r[0].userId === 'U-A1', '诊断仍给运维');
}, [REC, "const ROLE_POOL = { quote: 'purchase', verify: 'keeper' };", "const ROLE_POOL = { quote: 'purchase', verify: 'keeper', decide: 'boss' };"]);

T('R05', '转交只能转给该岗位的有效人员（询价→采购岗、核实→库管岗，不看名单）；决定类仍须在名单里', async ck => {
  await setup({ purchaseOwners: [], keeperOwners: [], companyDeciders: ['U-B0'] });
  await up();
  addUser('U-P9', 'purchase'); addUser('U-K9', 'keeper'); addUser('U-K8off', 'keeper', { status: 'disabled' });
  const actorOf = async uid => (await M('auth.js').resolveActor('oT-' + uid)).actor;
  const asg = async (kind, userId, target, rid) => {
    const t = F.S.ai_trade_tasks.find(x => !x.docKind && x.taskKind === kind && x.userId === userId), cs = F.S.ai_trade_cases[0], a = await actorOf('B0');
    const tk = M('token.js').issue(a, { action: 'tradeAssign', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs.rev, version: cs.currentVersion, generation: t.generation || 0 });
    F.as('oT-B0');
    return F.call({ action: 'tradeAssign', taskId: t._id, targetUserId: target, reason: '岗位制', expectedRev: t.rev, actionToken: tk.actionToken, bizKey: tk.bizKey, reqId: rid });
  };
  let r = await asg('quote', 'U-P1', 'U-S1', 'r05-q-sales-01');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '询价转给销售：拒（' + r.code + '）');
  r = await asg('quote', 'U-P1', 'U-K1', 'r05-q-keepr-01');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '询价转给库管：拒（' + r.code + '）');
  r = await asg('quote', 'U-P1', 'U-P9', 'r05-q-ok-00001');
  ck(r.ok === true, '询价转给有效采购 P9（不在任何名单里）：可以（' + r.code + '）');
  r = await asg('verify', 'U-K1', 'U-P1', 'r05-v-purch-01');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '核实转给采购：拒（' + r.code + '）');
  r = await asg('verify', 'U-K1', 'U-K8off', 'r05-v-off-00001');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '核实转给停用的库管：拒（' + r.code + '）');
  r = await asg('verify', 'U-K1', 'U-K9', 'r05-v-ok-00001');
  ck(r.ok === true, '核实转给有效库管 K9（不在任何名单里）：可以（' + r.code + '）');
  r = await asg('decide', 'U-B0', 'U-B2', 'r05-d-nolist-01');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '决定类转给不在 companyDeciders 的公司领导：仍拒（' + r.code + '）');
}, [FB, 'const pool = recipients.poolOf(task);', "const pool = task.taskKind === 'quote' ? 'purchaseOwners' : task.taskKind === 'verify' ? 'keeperOwners' : recipients.poolOf(task);"]);

T('R05b', '转交的岗位校验：valid 撤掉后，转给不是该岗位的人会放行', async ck => {
  await setup({});
  await up();
  const actorOf = async uid => (await M('auth.js').resolveActor('oT-' + uid)).actor;
  const t = F.S.ai_trade_tasks.find(x => !x.docKind && x.taskKind === 'quote'), cs = F.S.ai_trade_cases[0], a = await actorOf('B0');
  const tk = M('token.js').issue(a, { action: 'tradeAssign', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs.rev, version: cs.currentVersion, generation: t.generation || 0 });
  F.as('oT-B0');
  const r = await F.call({ action: 'tradeAssign', taskId: t._id, targetUserId: 'U-S1', reason: '岗位制', expectedRev: t.rev, actionToken: tk.actionToken, bizKey: tk.bizKey, reqId: 'r05b-q-sales-1' });
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '询价转给销售：拒（' + r.code + '）');
}, [FB, '!recipients.valid(u, task.role, task.taskKind, await gate.newGateOn(store.biz)) || !sameCo', '!sameCo']);

T('R06', '安排核实的候选库管＝全部有效库管岗（不看 keeperOwners）；上限 20；停用的不在候选里', async ck => {
  await setup({ keeperOwners: ['U-K1'] });
  await up();
  const detailTargets = async () => { F.as('oT-B0'); const t = F.S.ai_trade_tasks.find(x => !x.docKind && x.taskKind === 'decide' && x.userId === 'U-B0'); const d = await F.call({ action: 'tradeDetail', taskId: t._id }); return d.ok && d.data.verify ? d.data.verify.targets.map(x => x.id) : null; };
  let tg = await detailTargets();
  ck(tg && tg.join() === KEEPERS.join(), '名单只写 K1：候选仍是全部三位有效库管岗（' + (tg && tg.join()) + '）');
  addUser('U-K9', 'keeper'); userOf('U-K1').status = 'disabled';
  tg = await detailTargets();
  ck(tg && tg.join() === ['U-K2mig', 'U-K3set', 'U-K9'].join(), '加 K9、停用 K1：候选随之变化（' + (tg && tg.join()) + '）');
  for (let i = 0; i < 25; i++) addUser('U-KX' + String(i).padStart(2, '0'), 'keeper', { status: 'active' });
  tg = await detailTargets();
  ck(tg && tg.length === 20, '库管岗异常多（共 ' + (3 + 1 + 25 - 1) + ' 位有效）：候选封顶 20（' + (tg && tg.length) + '）');
}, [VJ, 'canRead(u, cs)).slice(0, 20);', 'canRead(u, cs));']);

T('R06b', '候选只查在岗库管岗：老结算岗算库管；停用的不进候选', async ck => {
  await setup({});
  await up();
  addUser('U-K9off', 'keeper', { status: 'disabled' });
  F.as('oT-B0'); const t = F.S.ai_trade_tasks.find(x => !x.docKind && x.taskKind === 'decide' && x.userId === 'U-B0');
  const d = await F.call({ action: 'tradeDetail', taskId: t._id });
  const tg = d.ok && d.data.verify ? d.data.verify.targets.map(x => x.id) : [];
  ck(tg.indexOf('U-K3set') >= 0, '老结算岗 K3set 在候选里（roleOf 沿用）');
  ck(tg.indexOf('U-K9off') < 0, '停用的 K9off 不在候选里');
}, [VJ, "for (const role of ['keeper', 'settle'])", "for (const role of ['keeper'])"]);

T('R06c', '候选的有效性判断：撤掉按岗位查询里的在岗过滤和 valid，停用的库管就混进候选', async ck => {
  await setup({});
  await up();
  addUser('U-K9off', 'keeper', { status: 'disabled' });
  F.as('oT-B0'); const t = F.S.ai_trade_tasks.find(x => !x.docKind && x.taskKind === 'decide' && x.userId === 'U-B0');
  const d = await F.call({ action: 'tradeDetail', taskId: t._id });
  const tg = d.ok && d.data.verify ? d.data.verify.targets.map(x => x.id) : [];
  ck(tg.indexOf('U-K9off') < 0 && tg.indexOf('U-K1') >= 0, '停用的不在候选里，在岗的在');
}, [VJ, "u && recipients.valid(u, 'keeper', 'verify', gateOn) && canRead(u, cs)", 'u && canRead(u, cs)',
  "{ status: 'active', role: role }", '{ role: role }']);

T('R07', '外发通知：config.json 的 openapi 恰好只有 subscribeMessage.send', async ck => {
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloudfunctions/aitrade/config.json'), 'utf8'));
  ck(Array.isArray(c.permissions.openapi) && c.permissions.openapi.length === 1 && c.permissions.openapi[0] === 'subscribeMessage.send', 'openapi = ["subscribeMessage.send"]');
  const nsrc = fs.readFileSync(path.join(ROOT, NJ), 'utf8'), app = JSON.parse(fs.readFileSync(path.join(ROOT, 'miniprogram/app.json'), 'utf8'));
  const sp = (app.subpackages || []).find(x => x.root === 'pages/aitrade');
  ck(/const DETAIL_PAGE = 'pages\/aitrade\/detail'/.test(nsrc) && sp && sp.pages.indexOf('detail') >= 0, '通知点开的详情页 pages/aitrade/detail 已接上且在分包里注册');
}, null);

T('R08', 'tradeConfig 下发订阅模板 id：外发开且模板齐备才有；关着 / 模板未验证 / 借用审批模板＝空', async ck => {
  const READY = { externalEnabled: true, appid: 'wxLAB0000000000', environment: 'production', allowUserIds: [],
    templates: { important: { id: 'TMPL-IMP-0001', verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } }, ordinary: { id: 'TMPL-ORD-0001', verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } } } };
  const ask = async notify => { F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ notify: notify }); F.as('oT-B0'); const r = await F.call({ action: 'tradeConfig' }); return r.ok ? r.data.notifyTmplIds : null; };
  let v = await ask(READY);
  ck(Array.isArray(v) && v.join() === 'TMPL-IMP-0001,TMPL-ORD-0001', '齐备：下发重要、一般两个模板 id（' + JSON.stringify(v) + '）');
  v = await ask(Object.assign({}, READY, { templates: { important: READY.templates.important, ordinary: READY.templates.important } }));
  ck(Array.isArray(v) && v.join() === 'TMPL-IMP-0001', '两类共用同一个模板 id：只下发一个（' + JSON.stringify(v) + '）');
  v = await ask(Object.assign({}, READY, { externalEnabled: false }));
  ck(Array.isArray(v) && v.length === 0, '外发总开关关着：不下发（' + JSON.stringify(v) + '）');
  v = await ask(Object.assign({}, READY, { templates: { important: Object.assign({}, READY.templates.important, { verified: false }), ordinary: READY.templates.ordinary } }));
  ck(Array.isArray(v) && v.join() === 'TMPL-ORD-0001', '重要模板未验证：只下发验证过的（' + JSON.stringify(v) + '）');
  v = await ask(Object.assign({}, READY, { templates: { important: Object.assign({}, READY.templates.important, { id: 'OkjyRpAkO5kCFnX-j7QWh4Yy_6aIUIZpeAfcEXM-Sjw' }), ordinary: READY.templates.ordinary } }));
  ck(Array.isArray(v) && v.join() === 'TMPL-ORD-0001', '借用了旧审批模板：不下发（' + JSON.stringify(v) + '）');
}, [NJ, "if (n.externalEnabled !== true) return [];", '']);

// ---- 设置页：打开微信通知先要订阅授权 ----
async function loadSettings(wxExtra, tmplIds) {
  const MP = path.join(ROOT, 'miniprogram'), writes = [];
  const reg = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
  const sp = path.join(MP, 'pages/aitrade/settings.js'); delete require.cache[sp];
  let page = null, reads = 0;
  const pref = { rev: 2, mutedTypes: [], externalOptIn: false };
  reg('utils/aiTrade.js', { epochOf: () => 0,
    read: () => { reads++; return Promise.resolve({ ok: true, data: { role: 'boss', quietHours: '22:00～08:00', executionMode: 'rules_only', preference: pref, preferenceToken: { actionToken: 'pt', bizKey: 'pk' }, notifyTmplIds: tmplIds } }); },
    write: (a, d) => { writes.push([a, d]); return Promise.resolve({ ok: true }); } });
  global.wx = Object.assign({ getDeviceInfo: () => ({ benchmarkLevel: 50 }), getSetting: o => o.success({ subscriptionsSetting: { mainSwitch: true } }) }, wxExtra || {});
  global.Page = def => { page = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.assign(this.data, o); } }); };
  require(sp);
  page.onLoad(); page._alive = true; await page.reload();
  return { page: page, writes: writes };
}
const tick = () => new Promise(r => setImmediate(r));

T('R09', '设置页：打开微信通知先 wx.requestSubscribeMessage（模板 id 来自后端）；全部同意才保存开启', async ck => {
  let asked = null;
  const { page, writes } = await loadSettings({ requestSubscribeMessage: o => { asked = o.tmplIds; o.success({ 'TMPL-IMP-0001': 'accept', 'TMPL-ORD-0001': 'accept', errMsg: 'ok' }); } }, ['TMPL-IMP-0001', 'TMPL-ORD-0001']);
  page.onExt({ detail: { value: true } }); await tick(); await tick();
  ck(asked && asked.join() === 'TMPL-IMP-0001,TMPL-ORD-0001', '向微信要的模板 id 就是后端下发的两个（' + JSON.stringify(asked) + '）');
  ck(writes.length === 1 && writes[0][0] === 'tradeSavePreference' && writes[0][1].externalOptIn === true, '同意后才保存 externalOptIn=true');
}, [ST, 'tmplIds: tm,', 'tmplIds: [],']);

T('R10', '设置页：用户拒绝授权 / 调不起来：开关不置开、不写偏好、有提示；关闭不要授权', async ck => {
  let a = await loadSettings({ requestSubscribeMessage: o => o.success({ 'TMPL-IMP-0001': 'reject', 'TMPL-ORD-0001': 'accept' }) }, ['TMPL-IMP-0001', 'TMPL-ORD-0001']);
  a.page.onExt({ detail: { value: true } }); await tick(); await tick();
  ck(a.writes.length === 0 && a.page.data.ext === false && a.page.data.busy === false && /授权/.test(a.page.data.msg), '拒绝其中一个：不保存、开关回到关、提示没开启授权');
  a = await loadSettings({ requestSubscribeMessage: o => o.fail({ errMsg: 'fail' }) }, ['TMPL-IMP-0001']);
  a.page.onExt({ detail: { value: true } }); await tick(); await tick();
  ck(a.writes.length === 0 && a.page.data.ext === false, '调用失败：不保存、开关回到关');
  let called = 0;
  a = await loadSettings({ requestSubscribeMessage: o => { called++; o.success({}); } }, ['TMPL-IMP-0001']);
  a.page.data.ext = true; a.page.onExt({}); await tick(); await tick();
  ck(called === 0 && a.writes.length === 1 && a.writes[0][1].externalOptIn === false, '关闭：不要授权，直接保存关');
  a = await loadSettings({ requestSubscribeMessage: o => { called++; o.success({}); } }, []);
  a.page.onExt({ detail: { value: true } }); await tick(); await tick();
  ck(called === 0 && a.writes.length === 1 && a.writes[0][1].externalOptIn === true, '后端没下发模板（外发未配齐）：不要授权，只存偏好，发送仍由后端挡');
}, [ST, "if (tm.every(function (id) { return res && res[id] === 'accept'; })) { save(); return; }", 'save(); return;']);

T('R11', '设置页：微信通知开关由点击（tap）触发，switch 本身只展示（真机订阅授权只认 tap 手势）', async ck => {
  const wxml = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/aitrade/settings.wxml'), 'utf8'), wxss = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/aitrade/settings.wxss'), 'utf8');
  const sw = /<switch[^>]*>/.exec(wxml);
  ck(sw && !/bindchange|catchchange/.test(sw[0]) && !/disabled/.test(sw[0]) && /color="#46594E"/.test(sw[0]), 'switch 标签没有 bindchange、没有 disabled，颜色 #46594E 不变');
  ck(/<view[^>]*class="swt"[^>]*catchtap="onExt"[^>]*>\s*<switch/.test(wxml) && !/bindchange="onExt"/.test(wxml), '开关外包一层可点的 view，点击绑在 catchtap="onExt"');
  ck(/\.swt switch\s*\{\s*pointer-events:\s*none/.test(wxss), 'switch 用 pointer-events:none 只展示');
  // 点击处理里先同步调起订阅授权（前面不隔异步）：同一 tick 内就应已调用
  let asked = 0;
  const { page } = await loadSettings({ requestSubscribeMessage: o => { asked++; o.success({ 'TMPL-IMP-0001': 'accept' }); } }, ['TMPL-IMP-0001']);
  page.onExt({}); ck(asked === 1, 'tap 同步调起 wx.requestSubscribeMessage（同一调用栈内）');
}, ['miniprogram/pages/aitrade/settings.wxml', 'catchtap="onExt"', 'bindchange="onExt"']);

// ---- runner ----
async function runCases(only) {
  let n = 0, bad = 0;
  for (const c of cases) {
    if (only && only !== c.id) continue;
    console.log('\n【' + c.id + '】' + c.name);
    try { await c.fn((cond, msg) => { n++; if (cond) console.log('  ✅ ' + msg); else { bad++; console.log('  ❌ ' + msg); } }); }
    catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
  }
  return { n: n, bad: bad };
}
function mutantRun(c) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd1775-'));
  try {
    for (const rel of ['cloudfunctions/aitrade', 'lab/aitrade', 'lab/stubs', 'miniprogram/utils', 'miniprogram/pages/aitrade']) fs.cpSync(path.join(ROOT, rel), path.join(tmp, rel), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'miniprogram/app.json'), path.join(tmp, 'miniprogram/app.json'));
    fs.mkdirSync(path.join(tmp, 'lab'), { recursive: true });
    for (const f of fs.readdirSync(HERE)) if (/^(load|clock_after_launch)\.js$/.test(f)) fs.copyFileSync(path.join(HERE, f), path.join(tmp, 'lab', f));
    try { fs.symlinkSync(path.join(HERE, 'node_modules'), path.join(tmp, 'lab', 'node_modules')); } catch (e) { /* 没有就算 */ }
    try { fs.symlinkSync(path.join(HERE, 'vendor'), path.join(tmp, 'lab', 'vendor')); } catch (e) { /* 没有就算 */ }
    fs.copyFileSync(__filename, path.join(tmp, 'lab', path.basename(__filename)));
    const f = path.join(tmp, c.mut[0]); let src = fs.readFileSync(f, 'utf8');
    for (let i = 1; i < c.mut.length; i += 2) { if (src.split(c.mut[i]).length !== 2) return { applied: false }; src = src.replace(c.mut[i], () => c.mut[i + 1]); }
    fs.writeFileSync(f, src);
    const o = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename)), '--only', c.id], { encoding: 'utf8', timeout: 120000 });
    const m = /通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    return { applied: true, red: !m || Number(m[2]) > 0, line: m ? m[0] : '子进程没跑完' };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
(async () => {
  const oi = process.argv.indexOf('--only'), only = oi > 0 ? process.argv[oi + 1] : null;
  console.log('\n【d1775】智能体建议 · 询价／库存核实按岗位派；外发通知');
  const r = await runCases(only);
  let n = r.n, bad = r.bad;
  F.realClock && F.realClock();
  if (only) console.log('\nd1775：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  if (!only) {
    console.log('\n【反证】每项改回旧写法一处，子进程只跑该项，须变红');
    for (const c of cases) {
      if (!c.mut) continue;
      const m = mutantRun(c); n++;
      const ok = m.applied && m.red;
      if (!ok) bad++;
      console.log('  ' + (ok ? '✅' : '❌') + ' 反证 ' + c.id + '：' + c.mut[0] + ' 改回 → ' + (m.applied ? (m.red ? '变红（' + m.line + '）' : '仍绿（' + m.line + '）') : '改坏点没找到'));
    }
    console.log('\nd1775：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  }
  process.exit(bad ? 1 : 0);
})();
