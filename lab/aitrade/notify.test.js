// AI 贸易 T06 · 个人任务箱 / 已读 / 提醒偏好 / 通知队列（手册 01 T06、02 §2 §4 §8、04 M06～M09、M10 部分；2026-10-03）
// N01～N03 是本轮加的任务箱 / 已读 / 偏好用例（04 没单列编号）；M10 只测「客户商业推荐未许可不发」这一半，订单帮助路径在 T07/T08。
'use strict';
const path = require('path');
const F = require('./fixtures');
const S = F.S;
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const MIN = 60000, HOUR = 3600000;

async function actorOf(uid) { const r = await M('auth.js').resolveActor('oT-' + uid); if (!r.actor) throw new Error('actor ' + uid + ' ' + JSON.stringify(r.error)); return r.actor; }
const cfgOf = () => S.ai_trade_config.find(d => d._id === 'CONFIG');
const TM = (id) => ({ id: id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
const READY = { externalEnabled: true, appid: 'wxLAB0000000000', templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ['U-B0', 'U-K1', 'U-B1'], environment: 'test' };
function cand(over) {
  return Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1', ownerScope: 'company',
    material: { ageDays: 40 }, facts: { ageDays: 40 }, scenarios: [{ id: 'sell' }], sourceManifest: [], policyVersion: 'fixture-1', configRev: 1,
    needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'keeper' }] }, over || {});
}
const up = c => M('store.js').upsertCase(c, { cfg: cfgOf(), users: S.users });
function optIn(uid, over) {
  const id = M('notify.js').prefId('U-' + uid);
  S.ai_trade_config = S.ai_trade_config.filter(d => d._id !== id).concat([Object.assign({ _id: id, userId: 'U-' + uid, rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true }, over || {})]);
}
function fresh3(notifyOver, cfgOver) {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  F.tradeOn(Object.assign({ notify: Object.assign({}, READY, notifyOver || {}) }, cfgOver || {}));
  optIn('B0'); optIn('K1'); optIn('B1');
  F.singleKeeper();   // 2026-10-12 询价/核实按岗位派后，夹具里另两位库管岗（K2mig、K3set）也会收到——本文件测的是通知机制，保持原先只有 K1 一位库管
}
// 假发送：记次数，按 mode 回
function sender(mode) {
  const f = async (msg) => { f.n++; f.msgs.push(msg); if (typeof mode === 'function') return mode(msg); if (mode === 'ok') return { errCode: 0 };
    if (mode === 'net') throw new Error('ESOCKETTIMEDOUT'); const e = new Error('api ' + mode); e.errCode = mode; throw e; };
  f.n = 0; f.msgs = []; return f;
}
const deps = (send, over) => Object.assign({ cfg: cfgOf(), appid: 'wxLAB0000000000', detailPage: 'pages/lab/detail', send: send }, over || {});
const ob = () => S.ai_trade_outbox || [];
const obOf = uid => ob().filter(o => o.userId === 'U-' + uid);
async function drain(owner, send, over) {
  const N = M('notify.js'), out = [];
  for (const j of await N.claim(owner, 10)) {
    try { out.push(await N.processOne(j, owner, deps(send, over))); } catch (e) { out.push({ id: j.id, state: 'error', code: e.code }); }
  }
  return out;
}
const taskOf = (uid, kind) => (S.ai_trade_tasks || []).find(t => t.userId === 'U-' + uid && (!kind || t.taskKind === kind));
async function as(uid, ev) { F.as('oT-' + uid); return F.call(ev); }

T('N01', '个人任务箱：只看本人＋当前岗位；列表与计数同一查询；翻页（同时间也）不重不漏；读失败明说不回 0；参数越界拒', async ck => {
  fresh3();
  for (let i = 1; i <= 5; i++) await up(cand({ specKey: 'SPEC-' + i, primaryBusinessRef: 'MS-' + i, priorityClass: i === 5 ? 'watch' : 'ordinary' }));
  const mine = S.ai_trade_tasks.filter(t => t.userId === 'U-B0');
  mine.forEach((t, i) => { t.updatedAt = i < 2 ? '2026-10-03T00:00:00.000Z' : '2026-10-03T00:0' + i + ':00.000Z'; });   // 两条同时间
  let r = await as('B0', { action: 'tradeList', tab: 'mine', limit: 1 });
  const seen = [];
  let pages = 0;
  while (r.ok) { pages++; r.data.items.forEach(x => seen.push(x.taskId)); if (!r.data.nextCursor || pages > 10) break; r = await as('B0', { action: 'tradeList', tab: 'mine', limit: 1, cursor: r.data.nextCursor }); }
  ck(seen.length === 4 && new Set(seen).size === 4, 'mine 每页 1 条翻完：4 条普通任务不重不漏（' + seen.length + '，' + pages + ' 页）');
  // 2026-10-03 审核 9938f10 两审查员建议 I：更新时间换成 store.iso() 真实写出的串（不是手写样例），游标编码→解码→翻页走一遍；
  //   日后 iso() 格式一变（比如带时区偏移），游标闸会把它拒成 BAD_REQUEST，这里先红
  const dn0 = Date.now; let tk = Date.parse('2026-10-03T01:00:00.000Z');
  Date.now = () => (tk += 7);
  try { mine.forEach((t, i) => { t.updatedAt = i === 1 ? mine[0].updatedAt : M('store.js').iso(); }); } finally { Date.now = dn0; }   // 再造一对同时间
  const isoU = mine.map(t => t.updatedAt);
  r = await as('B0', { action: 'tradeList', tab: 'mine', limit: 1 });
  const seen2 = [], curs = []; pages = 0;
  while (r.ok) { pages++; r.data.items.forEach(x => seen2.push(x.taskId)); if (!r.data.nextCursor || pages > 10) break; curs.push(r.data.nextCursor); r = await as('B0', { action: 'tradeList', tab: 'mine', limit: 1, cursor: r.data.nextCursor }); }
  const decU = curs.map(c => { try { return JSON.parse(Buffer.from(c, 'base64url').toString('utf8')).u; } catch (e) { return null; } });
  ck(r.ok && seen2.length === 4 && new Set(seen2).size === 4 && curs.length === 3 && decU.every(u => isoU.indexOf(u) >= 0),
    'store.iso() 真实时间做游标：编码→解码→翻页 4 条不重不漏、3 个游标解出的时间都是 iso() 原串（' + seen2.length + ' 条，' + (r.ok ? '' : r.code + '，') + decU.join(' / ') + '）');
  r = await as('B0', { action: 'tradeList', tab: 'mine' });
  ck(r.ok && r.data.counts.mine === r.data.items.length && r.data.counts.mine === 4, '计数与列表同一查询：counts.mine=' + (r.ok && r.data.counts.mine) + '、列表 ' + (r.ok && r.data.items.length));
  ck(r.data.counts.watch === 1 && r.data.counts.inbox === 5 && r.data.counts.unread === 5, '观察单列 1、站内 5、未读 5（' + JSON.stringify(r.data.counts) + '）');
  ck(r.data.items.every(x => x.unread === true && x.type === 'OLD_STOCK_SALE' && !('facts' in x) && !('userId' in x)), '条目只有任务层字段（不带事实、不带处理人）');
  ck(r.data.asOfBJ === '2026-10-03', 'asOfBJ 北京日');
  const desc = r.data.items.map(x => x.updatedAt);
  ck(desc.every((u, i) => i === 0 || desc[i - 1] >= u), '按更新时间降序');
  r = await as('S2', { action: 'tradeList', tab: 'inbox' });
  ck(r.ok && r.data.items.length === 0 && Object.keys(r.data.counts).every(k => r.data.counts[k] === 0), '别人（S2）：列表空、计数全 0，不漏条数');
  S.users.find(u => u._id === 'U-B0').role = 'admin';
  r = await as('B0', { action: 'tradeList', tab: 'inbox' });
  // 问163-2：运维在列表里可见公司领导的决策任务（代点），但不当作本人任务：未读数 0；换成非运维岗位（sales）旧岗任务仍一条不列
  // 问421／问444／问454：运维看全部——同 caseId 合成一条，条目的 parts 里领导决策和库管核实都在；未读数只算本人（0）；系统故障任务不进列表
  ck(r.ok && r.data.counts.unread === 0 && r.data.counts.inbox === 5 && r.data.items.length === 5 && r.data.items.every(x => x.taskKind !== 'diagnose' && x.parts.some(p => p.taskKind === 'decide') && x.parts.some(p => p.taskKind === 'verify' && p.role === 'keeper')), '换岗（boss→admin）后运维看全部：5 件、每件合成一条且含领导决策＋库管核实两部分，未读数只算本人（0）');
  S.users.find(u => u._id === 'U-B0').role = 'sales';
  r = await as('B0', { action: 'tradeList', tab: 'inbox' });
  ck(r.ok && r.data.items.length === 0 && r.data.counts.inbox === 0, '换岗（boss→sales）后旧岗任务不再列出（原来给我≠现在有权）');
  S.users.find(u => u._id === 'U-B0').role = 'boss';
  S.__throwOn = { ai_trade_tasks: '读超时' };
  r = await as('B0', { action: 'tradeList', tab: 'mine' });
  S.__throwOn = null;
  ck(r.ok === false && r.code === 'LIST_READ_FAILED' && r.completion === 'unknown' && !r.data, '读失败：LIST_READ_FAILED / unknown，不回空列表 / 0');
  for (const bad of [{ tab: 'all' }, { tab: 'mine', limit: 21 }, { tab: 'mine', limit: 0 }, { tab: 'mine', cursor: 'xx' }, { tab: 'mine', cursor: Buffer.from(JSON.stringify({ u: { $gt: '' }, i: 'x' })).toString('base64url') }, { tab: 'mine', cursor: Buffer.from(JSON.stringify({ u: '2026-10-03', i: 'x' })).toString('base64url') }, { tab: 'mine', cursor: Buffer.from(JSON.stringify({ u: '2026-10-03T00:00:00.000Z', i: 'x'.repeat(200) })).toString('base64url') }, { tab: 'mine', type: { $ne: 1 } }, { tab: '__proto__' }]) {
    r = await as('B0', Object.assign({ action: 'tradeList' }, bad));
    ck(r.ok === false && r.code === 'BAD_REQUEST', '越界参数拒：' + JSON.stringify(bad));
  }
  r = await as('B0', { action: 'tradeList', tab: 'mine', type: 'PLAN_CHANGE' });
  ck(r.ok && r.data.items.length === 0 && r.data.counts.mine === 0, '按类型筛：计数随筛选同变');
  r = await as('W1', { action: 'tradeList' });
  ck(r.ok === false && r.code === 'WENXI_DENIED', '闻喜库调不到（' + r.code + '）');
});

T('N02', '已读：只记 readAt / open→read，不加 rev、不算完成；同目标重发回首次结果；别人的任务拒；未读计数同步', async ck => {
  fresh3();
  await up(cand());
  const a = await actorOf('B0'), k = taskOf('B0', 'decide');
  const tk = M('token.js').issue(a, { action: 'tradeMarkRead', targetKind: 'task', targetId: k._id, rev: k.rev, caseRev: null, version: k.version, generation: k.generation });
  const ev = { action: 'tradeMarkRead', taskId: k._id, reqId: 'req-read-0001', bizKey: tk.bizKey, actionToken: tk.actionToken };
  let r = await as('B0', ev);
  const k2 = taskOf('B0', 'decide');
  ck(r.ok && r.completion === 'done' && k2.state === 'read' && !!k2.readAt && k2.rev === k.rev, '已读：state=read、readAt 有、rev 不变（' + k.rev + '→' + k2.rev + '）');
  ck(k2.result === null && S.ai_trade_cases[0].state === 'open', '不算完成：任务无结果、case 仍待定');
  r = await as('B0', Object.assign({}, ev, { reqId: 'req-read-0002' }));
  ck(r.ok && r.again === true, '换 reqId 同目标再点：回首次结果（again）');
  r = await as('B0', { action: 'tradeList', tab: 'inbox' });
  ck(r.data.counts.unread === 0 && r.data.items.find(x => x.taskId === k._id).unread === false, '未读计数同步为 0');
  const ak = await actorOf('K1');
  const tk2 = M('token.js').issue(ak, { action: 'tradeMarkRead', targetKind: 'task', targetId: k._id, rev: k.rev, caseRev: null, version: k.version, generation: k.generation });
  r = await as('K1', { action: 'tradeMarkRead', taskId: k._id, reqId: 'req-read-k1-01', bizKey: tk2.bizKey, actionToken: tk2.actionToken });
  ck(r.ok === false && r.code === 'TASK_NOT_FOUND', '保管员拿领导任务号标已读：拒（' + r.code + '）');
  r = await as('K1', { action: 'tradeMarkRead', taskId: k._id, reqId: 'req-read-k1-02', bizKey: tk.bizKey, actionToken: tk.actionToken });
  ck(r.ok === false && r.code === 'TOKEN_INVALID', '借领导的令牌：拒');
});

T('N03', '本人提醒偏好：tradeConfig 给偏好与令牌；保存走令牌＋rev；关站外 / 静音类型撤掉已排队通知、站内不动；不并入全局配置', async ck => {
  fresh3();
  S.ai_trade_config = S.ai_trade_config.filter(d => !/^PREF_/.test(d._id));
  let r = await as('K1', { action: 'tradeConfig' });
  ck(r.ok && r.data.preference && r.data.preference.rev === 0 && r.data.preference.externalOptIn === false && r.data.preferenceToken && r.data.preferenceToken.bizKey, '没设过：rev 0、站外默认不收，带保存令牌');
  ck(!/U-K1|oT-K1/.test(JSON.stringify(r.data)), '不下发 userId / openid');
  const cfg0 = JSON.stringify(cfgOf());
  let tk = r.data.preferenceToken;
  r = await as('K1', { action: 'tradeSavePreference', externalOptIn: true, expectedRev: 0, reqId: 'req-pref-0001', bizKey: tk.bizKey, actionToken: tk.actionToken });
  ck(r.ok && r.data.rev === 1 && r.data.externalOptIn === true, '保存：rev 1、站外开');
  ck(JSON.stringify(cfgOf()) === cfg0, '全局 CONFIG 一字不变');
  r = await as('K1', { action: 'tradeSavePreference', externalOptIn: false, expectedRev: 0, reqId: 'req-pref-0002', bizKey: tk.bizKey, actionToken: tk.actionToken });
  ck(r.ok === false && r.code === 'REQUEST_PAYLOAD_CONFLICT', '旧令牌（同 bizKey）换内容：拒');
  await up(cand());
  await M('notify.js').enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  ck(obOf('K1').length === 1 && obOf('K1')[0].state === 'pending', '保管员站外通知已排队');
  const b0Before = JSON.stringify(obOf('B0'));
  r = await as('K1', { action: 'tradeConfig' }); tk = r.data.preferenceToken;
  r = await as('K1', { action: 'tradeSavePreference', mutedTypes: ['OLD_STOCK_SALE'], expectedRev: 1, reqId: 'req-pref-0003', bizKey: tk.bizKey, actionToken: tk.actionToken });
  ck(r.ok && r.data.rev === 2, '静音老库存类：保存');
  ck(obOf('K1')[0].state === 'cancelled' && obOf('K1')[0].reason === 'USER_PREFERENCE' && JSON.stringify(obOf('B0')) === b0Before, '本人已排队的撤掉（USER_PREFERENCE），别人的一字不动');
  ck(['open', 'read'].indexOf(taskOf('K1').state) >= 0, '站内任务照常（不剥夺站内功能）');
  for (const bad of [{ mutedTypes: ['NOPE'] }, { mutedTypes: 'OLD_STOCK_SALE' }, { externalOptIn: 'yes' }, {}, { reviewAt: '2026-02-30' }]) {
    r = await as('K1', Object.assign({ action: 'tradeSavePreference', expectedRev: 2, reqId: 'req-pref-bad', bizKey: tk.bizKey, actionToken: tk.actionToken }, bad));
    ck(r.ok === false && /BAD_/.test(r.code), '非法偏好拒：' + JSON.stringify(bad) + '（' + r.code + '）');
  }
  r = await as('K1', { action: 'tradeConfig' }); tk = r.data.preferenceToken;
  r = await as('K1', { action: 'tradeSavePreference', externalOptIn: true, expectedRev: 1, reqId: 'req-pref-0004', bizKey: tk.bizKey, actionToken: tk.actionToken });
  ck(r.ok === false && r.code === 'REV_CONFLICT', 'expectedRev 旧：REV_CONFLICT');
  delete process.env.AI_TRADE_SIGN_KEY;
  r = await as('K1', { action: 'tradeConfig' });
  ck(r.ok && r.data.preferenceToken === null && r.data.preference.rev === 2, '签名钥匙缺：偏好照读、令牌 null（不能保存，不回落旧钥匙）');
});

T('M06', '站外发不了的每一种：总开关关 / APPID 不对 / 模板缺 · 未验 · 用审批模板 / 主体环境不明 / 测试名单外 / 未订阅 / 静音 / 摘要时间缺 / 详情页未接：发送 0、留原因、站内照常', async ck => {
  const N = () => M('notify.js');
  const tries = [
    ['EXTERNAL_OFF', { externalEnabled: false }],
    ['APPID_UNKNOWN', { appid: 'wxOTHER00000000' }],
    ['APPID_UNKNOWN', { appid: null }],
    ['TEMPLATE_NOT_READY', { templates: {} }],
    ['TEMPLATE_NOT_READY', { templates: { important: Object.assign(TM('TM-x'), { verified: false }) } }],
    ['TEMPLATE_NOT_READY', { templates: { important: Object.assign(TM('TM-x'), { purpose: 'approval' }) } }],
    ['TEMPLATE_IS_APPROVAL', { templates: { important: TM(N.call ? 'OkjyRpAkO5kCFnX-j7QWh4Yy_6aIUIZpeAfcEXM-Sjw' : '') } }],
    ['TEMPLATE_IS_APPROVAL', { templates: { important: TM('PM1slg6kDSTVihewKuP8sxD4rfkSFkS5RyA_dboF7Ew') } }],
    ['ENV_UNKNOWN', { environment: null }],
    ['NOT_IN_ALLOWLIST', { allowUserIds: ['U-K1'] }]
  ];
  for (const [want, over] of tries) {
    fresh3(over);
    await up(cand());
    const r = await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
    const b0 = obOf('B0')[0];
    const s = sender('ok'); await drain('w1', s);
    ck(b0 && b0.state === 'blocked' && b0.reason === want && s.n === 0 + (want === 'NOT_IN_ALLOWLIST' ? 1 : 0) && obOf('B0')[0].state === 'blocked', want + '：领导这条 blocked、原因可见、没发（' + (b0 && b0.reason) + '）');
  }
  fresh3(); optIn('B0', { externalOptIn: false });
  await up(cand());
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  ck(obOf('B0')[0].reason === 'NOT_OPTED_IN', '本人没开站外：NOT_OPTED_IN（微信 optIn 不替代真实订阅，见 M07 拒授权）');
  fresh3(); optIn('B0', { mutedTypes: ['OLD_STOCK_SALE'] });
  await up(cand());
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  ck(obOf('B0')[0].reason === 'MUTED', '本人静音此类：MUTED');
  fresh3({}, { digestTimeBJ: null });
  await up(cand({ priorityClass: 'ordinary' }));
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  ck(obOf('B0')[0].reason === 'DIGEST_NOT_SET', '普通摘要没配时间：DIGEST_NOT_SET（不拿默认时间顶）');
  fresh3();
  await up(cand({ priorityClass: 'watch' }));
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  ck(ob().length === 0, '观察类：只在站内，不排站外');
  fresh3();
  await up(cand());
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  const s = sender('ok');
  const out = await drain('w1', s, { detailPage: null });
  ck(s.n === 0 && out.every(o => o.state === 'blocked' && o.reason === 'DETAIL_PAGE_NOT_READY'), '详情页没接上（显式传 null）：站外不发、blocked DETAIL_PAGE_NOT_READY（2026-10-12 起默认已接上 pages/aitrade/detail，见下条）');
  { const nsrc = require('fs').readFileSync(path.join(F.FN_DIR, 'notify.js'), 'utf8'), app = JSON.parse(require('fs').readFileSync(path.join(F.ROOT, 'miniprogram', 'app.json'), 'utf8'));
    const sp = (app.subpackages || []).find(x => x.root === 'pages/aitrade');
    ck(/const DETAIL_PAGE = 'pages\/aitrade\/detail'/.test(nsrc) && sp && sp.pages.indexOf('detail') >= 0, '默认详情页 pages/aitrade/detail 已接上，且在 app.json 分包 pages/aitrade 里注册'); }
  const r = await as('B0', { action: 'tradeList', tab: 'mine' });
  ck(r.ok && r.data.items.length === 1, '站外全被挡时站内任务照常可见可办');
  const code = require('fs').readFileSync(path.join(F.FN_DIR, 'notify.js'), 'utf8');
  ck(!/pages\/approve|subscribeTmpl|SUBSCRIBE_TMPLS|NOTICE_ALLOW/.test(code.replace(/\/\/.*$/gm, '')), '不复用审批通知页面 / 模板表 / 名单开关');
});

T('M07', '发送三种结果分开：接口接受 accepted / 网络未明 unknown（不重发）/ 拒授权 refused（不重试）；用户打开记在任务 readAt，不改发送态', async ck => {
  fresh3();
  await up(cand());
  await M('notify.js').enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  let s = sender('ok');
  await drain('w1', s);
  const b0 = obOf('B0')[0];
  ck(s.n === 2 && b0.state === 'accepted' && !!b0.acceptedAt, '接口接受：accepted（' + s.n + ' 条）');
  ck(s.msgs.every(m => m.page === 'pages/lab/detail?taskId=' + encodeURIComponent(m.page.split('taskId=')[1]) && Object.keys(m.data).length === 2 && m.data.thing1.value === '有新的经营任务'), '站外最少文本：只有标题＋时间，点开直达任务详情');
  ck(!/元|吨|HRB|客户|价/.test(JSON.stringify(s.msgs.map(m => m.data))), '站外不带金额 / 吨数 / 规格 / 客户');
  ck(s.msgs.find(m => m.touser === 'oT-B0') && !s.msgs.some(m => /^U-/.test(m.touser)), '收件人取当前 openid');
  const a = await actorOf('B0'), k = taskOf('B0', 'decide');
  const tk = M('token.js').issue(a, { action: 'tradeMarkRead', targetKind: 'task', targetId: k._id, rev: k.rev, version: k.version, generation: k.generation });
  await as('B0', { action: 'tradeMarkRead', taskId: k._id, reqId: 'req-open-00001', bizKey: tk.bizKey, actionToken: tk.actionToken });
  ck(taskOf('B0', 'decide').readAt && obOf('B0')[0].state === 'accepted', '用户打开：任务 readAt 有，发送态仍 accepted（已接受 ≠ 已读）');

  fresh3();
  await up(cand());
  await M('notify.js').enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  s = sender('net');
  await drain('w1', s);
  F.setClock(F.CLOCK + 10 * MIN);
  await drain('w2', s);
  ck(s.n === 2 && obOf('B0')[0].state === 'unknown' && obOf('B0')[0].reason === 'SEND_RESULT_UNKNOWN', '网络未明：unknown，下一轮不重发（共 ' + s.n + ' 次）');
  fresh3();
  await up(cand());
  await M('notify.js').enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  s = sender(43101);
  await drain('w1', s); F.setClock(F.CLOCK + HOUR); await drain('w1', s);
  ck(s.n === 2 && obOf('B0')[0].state === 'refused', '拒授权 43101：refused，不再重试（共 ' + s.n + ' 次）');
  fresh3();
  await up(cand());
  await M('notify.js').enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  s = sender(45009);
  for (let i = 0; i < 5; i++) { await drain('w1', s); F.setClock(Date.now() + HOUR); }
  ck(s.n === 6 && obOf('B0')[0].state === 'failed' && obOf('B0')[0].attempt === 3, '明确的限流类错误：最多 3 次后 failed（领导这条 3 次，共 ' + s.n + '）');
  fresh3();
  await up(cand());
  await M('notify.js').enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  s = sender(40037);
  await drain('w1', s);
  ck(obOf('B0')[0].state === 'blocked' && /TEMPLATE_REJECTED/.test(obOf('B0')[0].reason), '模板被接口拒：blocked，不重试');
});

T('M08', '同版本同人同渠道只排一次、并发只领一次；lease 过期第二 worker 接手，旧 fence 提交拒；发送中过期记 unknown 不重发；无变化不天天发', async ck => {
  fresh3();
  const c = await up(cand());
  const N = M('notify.js');
  await Promise.all([1, 2, 3].map(() => N.enqueue(c.taskIds, cfgOf(), { appid: 'wxLAB0000000000' })));
  ck(ob().length === 2, '三次并发排队：每人一条（' + ob().length + '）');
  await up(cand());
  await N.enqueue(c.taskIds, cfgOf(), { appid: 'wxLAB0000000000' });
  F.setClock(F.CLOCK + 24 * HOUR);
  await N.enqueue(c.taskIds, cfgOf(), { appid: 'wxLAB0000000000' });
  ck(ob().length === 2, '同事件再扫、第二天再排：不新增（' + ob().length + '）');
  F.setClock(F.CLOCK);
  const [a, b] = await Promise.all([N.claim('w1', 10), N.claim('w2', 10)]);
  ck(a.length + b.length === 2 && new Set(a.concat(b).map(j => j.id)).size === 2, '两 worker 并发领：每条只被领一次（' + a.length + '+' + b.length + '）');

  fresh3();
  await up(cand());
  await N.enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  const j1 = (await M('notify.js').claim('w1', 10)).find(j => j.id === obOf('B0')[0]._id);
  F.setClock(F.CLOCK + 3 * MIN);
  const j2 = (await M('notify.js').claim('w2', 10)).find(j => j.id === obOf('B0')[0]._id);
  ck(j1 && j2 && j2.fence === j1.fence + 1, 'lease 过期：第二 worker 接手，fence ' + (j1 && j1.fence) + '→' + (j2 && j2.fence));
  const s = sender('ok');
  let err = null; try { await M('notify.js').processOne(j1, 'w1', deps(s)); } catch (e) { err = e.code; }
  const r1 = await M('notify.js').processOne(j1, 'w1', deps(s)).catch(e => ({ state: 'error', code: e.code }));
  ck(s.n === 0 && (r1.state === 'stale' || r1.code === 'FENCE_STALE'), '旧 worker 持旧 fence：不发、提交拒（' + JSON.stringify(r1) + '）');
  let rr = null; try { await M('notify.js').renew(j1.id, 'w1', j1.fence); } catch (e) { rr = e.code; }
  ck(rr === 'FENCE_STALE', '旧 worker 续租拒');
  const r2 = await M('notify.js').processOne(j2, 'w2', deps(s));
  ck(r2.state === 'accepted' && s.n === 1, '新 worker 发出、只发一次');

  fresh3();
  await up(cand());
  await M('notify.js').enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  const id0 = obOf('B0')[0]._id;
  const jj = (await M('notify.js').claim('w1', 10)).find(j => j.id === id0);
  let n2 = null;
  const slow = sender(async () => { F.setClock(F.CLOCK + 5 * MIN); n2 = (await M('notify.js').claim('w2', 10)).map(j => j.id); return { errCode: 0 }; });
  const r3 = await M('notify.js').processOne(jj, 'w1', deps(slow)).catch(e => ({ state: 'error', code: e.code }));
  ck(slow.n === 1 && obOf('B0')[0].state === 'unknown' && r3.code === 'FENCE_STALE', '发送中 lease 过期被接手：记 unknown、不重发；旧 worker 回来提交 accepted 被拒（' + obOf('B0')[0].state + '）');
  F.setClock(F.CLOCK + HOUR);
  const s2 = sender('ok'); await drain('w3', s2);
  ck(!s2.msgs.some(m => m.touser === 'oT-B0'), 'unknown 之后谁都不再自动重发这条');
  ck(Array.isArray(n2) && n2.indexOf(id0) < 0, '接手过期 sending 时不领它去发（第二 worker 只领到过期 leased 的别人那条）');
});

T('M09', '免打扰：普通延到摘要点、重要延到免打扰结束；转交 / 停用 / 失效 / 新版本：发送前撤旧队列', async ck => {
  fresh3();
  F.setClock(Date.parse('2026-10-03T15:00:00Z'));   // 北京 23:00
  const N = () => M('notify.js');
  await up(cand());
  await up(cand({ specKey: 'SPEC-O', primaryBusinessRef: 'MS-O', priorityClass: 'ordinary' }));
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  const imp = obOf('B0').find(o => o.notificationType === 'important'), ord = obOf('B0').find(o => o.notificationType === 'ordinary');
  ck(imp.nextAt === Date.parse('2026-10-04T00:00:00Z'), '重要（北京 23:00 出）：延到免打扰结束 08:00（' + new Date(imp.nextAt + 8 * HOUR).toISOString().slice(0, 16) + '）');
  ck(ord.nextAt === Date.parse('2026-10-04T01:00:00Z'), '普通：延到次日摘要 09:00');
  let s = sender('ok'); await drain('w1', s);
  ck(s.n === 0, '免打扰中领不到、不发');
  F.setClock(Date.parse('2026-10-04T00:00:00Z')); await drain('w1', s);
  ck(s.n === 2 && obOf('B0').find(o => o.notificationType === 'ordinary').state === 'pending', '08:00 只发重要（' + s.n + ' 条），普通等 09:00');
  F.setClock(Date.parse('2026-10-04T01:00:00Z')); await drain('w1', s);
  ck(s.n === 4, '09:00 发普通摘要');
  // 到点领了、处理时已进免打扰：放回、不发
  fresh3();
  F.setClock(Date.parse('2026-10-03T13:59:00Z'));
  await up(cand());
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  const jobs = await N().claim('w1', 10);
  F.setClock(Date.parse('2026-10-03T14:00:30Z'));
  s = sender('ok');
  for (const j of jobs) await N().processOne(j, 'w1', deps(s));
  ck(s.n === 0 && ob().every(o => o.state === 'pending' && o.reason === 'QUIET_HOURS'), '领到后进了免打扰：放回 pending，不发');

  // 转交：旧收件人那条撤
  fresh3();
  await up(cand());
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  cfgOf().responsibility.companyDeciders.push('U-B1');   // 口径变化（审核 57d2492 回复 第4项）：决定任务转交目标须在公司决策人名单里，夹具把 B1 补进名单
  const ad = await actorOf('A1'), k = taskOf('B0', 'decide');
  const tk = M('token.js').issue(ad, { action: 'tradeAssign', targetKind: 'task', targetId: k._id, rev: k.rev, caseRev: null, version: k.version, generation: k.generation });
  const ra = await M('feedback.js').assign(ad, { taskId: k._id, targetUserId: 'U-B1', reason: '合成：转交', reqId: 'req-assign-001', bizKey: tk.bizKey, expectedRev: k.rev, actionToken: tk.actionToken }, { cfg: cfgOf() });
  ck(ra.ok, '运维技术分派给 B1');
  await N().enqueue([ra.data.taskId], cfgOf(), { appid: 'wxLAB0000000000' });
  s = sender('ok'); await drain('w1', s);
  ck(obOf('B0')[0].state === 'cancelled' && obOf('B0')[0].reason === 'TASK_CHANGED' && !s.msgs.some(m => m.touser === 'oT-B0'), '转交后旧收件人（B0）队列撤销、不发');
  ck(s.msgs.some(m => m.touser === 'oT-B1'), '接手人（B1）收到');
  // 停用
  fresh3();
  await up(cand());
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  S.users.find(u => u._id === 'U-K1').status = 'disabled';
  s = sender('ok'); await drain('w1', s);
  ck(obOf('K1')[0].state === 'cancelled' && obOf('K1')[0].reason === 'RECIPIENT_INVALID' && !s.msgs.some(m => m.touser === 'oT-K1'), '收件人停用：撤、不发');
  // 失效
  fresh3();
  const c = await up(cand());
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  await M('store.js').expireCase(c.caseId, '合成：条件消失');
  s = sender('ok'); await drain('w1', s);
  ck(s.n === 0 && ob().every(o => o.state === 'cancelled'), '机会失效：停提醒（全部撤）');
  // 新版本：旧版本那条撤，新版本另排一条
  fresh3();
  const c2 = await up(cand());
  await N().enqueue(c2.taskIds, cfgOf(), { appid: 'wxLAB0000000000' });
  const c3 = await up(cand({ material: { ageDays: 60 } }));
  await N().enqueue(c3.taskIds, cfgOf(), { appid: 'wxLAB0000000000' });
  s = sender('ok'); await drain('w1', s);
  const v = obOf('B0').map(o => o.version + ':' + o.state).sort().join(',');
  ck(v === '1:cancelled,2:accepted', '出新版本：旧版本那条撤、新版本发（' + v + '）');
  // 配置关站外：发送前重核
  fresh3();
  await up(cand());
  await N().enqueue(S.ai_trade_tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  F.tradeOn({ notify: Object.assign({}, READY, { externalEnabled: false }) });
  s = sender('ok'); await drain('w1', s);
  ck(s.n === 0 && ob().every(o => o.state === 'blocked' && o.reason === 'EXTERNAL_OFF'), '排队后关了站外：发送前重核、不发');
});

T('M10', '（部分）客户商业推荐未许可不发站外；订单帮助类可排；内部岗位不受此项影响', async ck => {
  fresh3();
  const N = M('notify.js');
  const g = { userId: 'U-G1a', role: 'guest', priorityClass: 'important' };
  const cfgN = cfgOf();
  const pref = { externalOptIn: true, mutedTypes: [] };
  cfgN.notify.allowUserIds = ['U-G1a'];
  ck(N.blockReason(cfgN, Object.assign({ type: 'OLD_STOCK_SALE' }, g), pref, 'wxLAB0000000000') === 'COMMERCIAL_NOT_ALLOWED', '客户 · 老库存推荐：commercialAdvice 未开 → 不发');
  ck(N.blockReason(cfgN, Object.assign({ type: 'QUICK_TRADE' }, g), pref, 'wxLAB0000000000') === 'COMMERCIAL_NOT_ALLOWED', '客户 · 快卖：不发');
  ck(N.blockReason(cfgN, Object.assign({ type: 'CUSTOMER_PLAN_HELP' }, g), pref, 'wxLAB0000000000') === null, '客户 · 订单帮助：可发');
  ck(N.blockReason(cfgN, { type: 'OLD_STOCK_SALE', userId: 'U-G1a', role: 'sales', priorityClass: 'important' }, pref, 'wxLAB0000000000') === null, '内部岗位同类：不受客户商业开关影响');
});

T('M10c', '（04 M10 余下）客户普通推荐关闭时订单帮助照常走完整发送路径；商业类走同一路径被拦、不发', async ck => {
  fresh3({ allowUserIds: ['U-B0', 'U-K1', 'U-B1', 'U-G1a'] }); optIn('G1a');
  F.setClock(Date.parse('2026-10-03T02:00:00Z'));
  const g = over => cand(Object.assign({ scopeKey: 'co:co-g1', ownerScope: 'company', needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] }, over));
  ck(!(cfgOf().customer && cfgOf().customer.commercialAdvice === true), '前提：客户商业推荐未开');
  await up(g({ type: 'CUSTOMER_PLAN_HELP', specKey: 'SPEC-H', primaryBusinessRef: 'MS-H' }));
  await up(g({ type: 'OLD_STOCK_SALE', specKey: 'SPEC-C', primaryBusinessRef: 'MS-C' }));
  const tasks = S.ai_trade_tasks.filter(t => t.userId === 'U-G1a');
  await M('notify.js').enqueue(tasks.map(t => t._id), cfgOf(), { appid: 'wxLAB0000000000' });
  const s = sender('ok'); await drain('w-m10c', s);
  const by = type => ob().find(o => (tasks.find(t => t._id === o.taskId) || {}).type === type);
  ck(by('CUSTOMER_PLAN_HELP') && by('CUSTOMER_PLAN_HELP').state === 'accepted', '订单帮助：走真发送路径，已被接口接受：' + JSON.stringify(by('CUSTOMER_PLAN_HELP') && by('CUSTOMER_PLAN_HELP').state));
  const c = by('OLD_STOCK_SALE');
  ck(!c || (c.state === 'blocked' && c.reason === 'COMMERCIAL_NOT_ALLOWED'), '商业推荐：同路径被拦（blocked／COMMERCIAL_NOT_ALLOWED）或根本不入队：' + JSON.stringify(c && [c.state, c.reason]));
  ck(s.n === 1 && s.msgs.every(m => !/涨价|缺货|紧缺|限量|抢/.test(JSON.stringify(m))), '只发出 1 条订单帮助通知，内容不含涨价／缺货类字样');
});

T('A05', '（04 A05）G1 员工公司内按原规则；G2、内部哨兵、公司切换后的旧单不能借旧通知看见（队列取消＋详情拒）', async ck => {
  fresh3({ allowUserIds: ['U-B0', 'U-K1', 'U-B1', 'U-G1a', 'U-G1b'] }); optIn('G1a'); optIn('G1b');
  F.setClock(Date.parse('2026-10-03T02:00:00Z'));
  const mk = (uid, spec) => cand({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', specKey: spec, primaryBusinessRef: 'MS-' + spec, facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000 } }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: uid }] });
  await up(mk('U-G1a', 'A')); await up(mk('U-G1b', 'B'));
  const ta = taskOf('G1a'), tb = taskOf('G1b');
  const det = (who, id) => as(who, { action: 'tradeDetail', taskId: id });
  // 公司内：员工、负责人各自只读自己名下的任务（原规则），互相拿对方 taskId 也是找不到
  ck((await det('G1a', ta._id)).ok && (await det('G1b', tb._id)).ok, 'G1 负责人、员工各读自己的任务');
  ck((await det('G1b', ta._id)).code === 'TASK_NOT_FOUND' && (await det('G1a', tb._id)).code === 'TASK_NOT_FOUND', 'G1 同公司他人的任务：找不到（按原规则，不因同公司放宽）');
  // 别的公司／哨兵
  ck((await det('G2a', ta._id)).code === 'TASK_NOT_FOUND' && (await det('G2a', ta.caseId)).code === 'TASK_NOT_FOUND', 'G2 拿 G1 的 taskId／caseId：找不到');
  S.users.push(Object.assign({}, S.users.find(x => x._id === 'U-G1a'), { _id: 'U-GS', _openid: 'oT-GS', name: '合成哨兵', companyKey: '#内部' }));
  const rs = await det('GS', ta._id);
  ck(rs.ok === false && rs.code === 'GUEST_COMPANY_INVALID' && !JSON.stringify(rs).includes('companyOrderMilli'), '内部哨兵（companyKey=#内部）拿 G1 的 taskId：拒绝且不漏事实：' + rs.code);
  // 公司切换：旧通知已入队，切换后发送前取消，且详情也拒
  await M('notify.js').enqueue([ta._id], cfgOf(), { appid: 'wxLAB0000000000' });
  ck(obOf('G1a').some(o => o.state === 'pending'), '前提：G1a 有一条待发的旧通知');
  S.users.find(x => x._id === 'U-G1a').companyKey = 'co-g2'; S.users.find(x => x._id === 'U-G1a').company = '合成客户二';
  const s = sender('ok'); const out = await drain('w-a05', s);
  ck(s.n === 0 && obOf('G1a').every(o => o.state === 'cancelled' && o.reason === 'RECIPIENT_SCOPE_CHANGED'), '切换公司后旧通知取消、一条都没发出：' + JSON.stringify(obOf('G1a').map(o => [o.state, o.reason])));
  const rd = await det('G1a', ta._id);
  ck(rd.ok === false && rd.code === 'TASK_NOT_FOUND' && !JSON.stringify(rd).includes('companyOrderMilli'), '切换后凭旧通知里的 taskId 打开详情：找不到、不漏事实');
  const rl = await as('G1a', { action: 'tradeList', tab: 'mine' });
  ck(rl.ok && !JSON.stringify(rl).includes(ta._id), '切换后任务箱也不含旧任务');
});

T('A07c', '真实站外通知内容：走真发送路径抓 msg，只有固定标题＋时间＋详情页指针，事实里的敏感串（手机号、成本、客户名）一个都不带', async ck => {
  fresh3();
  const SECRET = ['13800000000', '客户甲公司', '成本价', '毛利'];
  await up(cand({ facts: { ageDays: 40, note: '13800000000 客户甲公司 成本价 毛利' }, material: { ageDays: 40, customer: '客户甲公司' } }));
  const t = taskOf('B0', 'decide'); const s = sender('ok');
  await M('notify.js').enqueue([t._id], cfgOf(), deps(s));
  await drain('w-a07c', s);
  const m = s.msgs[0], blob = JSON.stringify(m || {});
  ck(s.n === 1 && m && m.data.thing1.value === '有新的经营任务' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(m.data.time2.value), '真实 msg：固定标题＋时间');
  ck(SECRET.every(x => blob.indexOf(x) < 0), 'msg 里没有事实里的敏感串：' + SECRET.filter(x => blob.indexOf(x) >= 0).join());
  ck(m.page === 'pages/lab/detail?taskId=' + encodeURIComponent(t._id), '只带详情页指针');
});

module.exports = { cases: cases };
