// d306 · 2026-09-25 本机代码：审核 5ak 第 50b 条——运维核实页 pages/reqverify 真开一次（服务端 + 页面同跑）
// 列件（动作中文名、摘要打码、痕迹、提交人）；按痕迹出按钮（有痕迹没完成不出「没办」，查询出错出「重查」）；判定先弹后果警示、再填依据；非运维进不来；待办 go 到这一页
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 20));
const RID = s => 'r' + require('crypto').createHash('sha1').update(String(s)).digest('hex').slice(0, 32);
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const FUND = { date: '2026-09-24', amount: 500000, note: '司机电话 13812345678' };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('boss', 'boss', { name: '王领导', orgUnit: '公司领导' }), U('admin', 'admin', { name: '张运维' })];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: 'x', at: new Date() }] }];
}
const callAs = who => async (a, d) => { as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; };

(async () => {
  console.log('\n【d306】50b 运维核实页');
  seed();
  const K1 = RID('pg-1'), K2 = RID('pg-2');
  S.__crashAfterWrite = { action: 'addFundBatch' };
  as('o-boss'); await api.main(Object.assign({ action: 'addFundBatch', reqId: K1 }, FUND));
  S.__crashAfterWrite = null;
  as('o-boss'); await api.main({ action: 'reqVerifyOpen', id: K1, body: FUND });
  // 第二件：一点痕迹没有
  S.reqResults.push({ _id: K2, openid: 'o-boss', action: 'addFundBatch', obj: '', digest: 'x', seenRev: null, code: 'error', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000, dv: 2 });
  as('o-boss'); await api.main({ action: 'reqVerifyOpen', id: K2 });
  as('o-admin'); const t = await api.main({ action: 'qTodo' });
  const row = ((t.data && t.data.mine) || []).find(x => x.go === 'reqverify');
  const NAV = fs.readFileSync(path.join(__dirname, '../miniprogram/utils/todonav.js'), 'utf8'), APPJ = JSON.parse(fs.readFileSync(path.join(__dirname, '../miniprogram/app.json'), 'utf8'));
  ok(row && row.n === 2 && /reqverify:\s*'\/pages\/reqverify\/index'/.test(NAV) && require('./apppages.js')(APPJ).indexOf('pages/reqverify/index') >= 0 && !JSON.stringify(APPJ.tabBar || {}).includes('reqverify'), '★ 50b-p1 运维待办 go:reqverify 落到新页；新页登记在 app.json、不进页签');

  global.wx.setStorageSync('user_role', 'admin');
  const modals = [];
  const pg = mkPage('pages/reqverify/index.js', { call: callAs('o-admin'), alert() {}, modal(o) { modals.push(o); } });
  pg.onLoad({}); for (let i = 0; i < 4; i++) await flush();
  const L = pg.data.list || [], a = L.find(x => /partial|有痕迹/.test(x.tr)) || {}, b = L.find(x => /没查到/.test(x.tr)) || {};
  ok(L.length === 2 && /调整预付额度/.test(a.t) && /138\*\*\*\*5678/.test(a.sum) && !/13812345678/.test(JSON.stringify(L)) && /millstock/.test(a.tr) && /王领导/.test(a.who), '★ 50b-p2 页面列两件：动作中文名、摘要打码、痕迹带集合、提交人（' + JSON.stringify(a).slice(0, 120) + '）');
  ok(a.canVoid === false && b.canVoid === true, '★ 50b-p3 有痕迹没完成的不出「没办」、没查到的出（审核 ⑦）');
  const WX = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/reqverify/index.wxml'), 'utf8');
  ok(/wx:if="\{\{item\.canVoid\}\}"[^>]*data-v="void"/.test(WX) && /wx:elif="\{\{item\.recheck\}\}"[^>]*>重查</.test(WX) && /没有等核实的/.test(WX), '50b-p4 按钮按服务端给的 canVoid / recheck 出；空态「没有等核实的」');
  pg.decide({ currentTarget: { dataset: { id: b.id, v: 'void' } } });
  const w = modals.shift() || {};
  ok(/原编号作废/.test(w.content || ''), '50b-p5 判「没办」先弹后果警示（' + w.content + '）');
  w.success({ confirm: true });
  const e = modals.shift() || {};
  ok(e.editable === true && e.placeholderText === '依据', '50b-p6 再填「依据」（占位只写字段名）');
  e.success({ confirm: true, content: '预付台账和回单都没有' }); for (let i = 0; i < 4; i++) await flush();
  ok((S.reqResults.find(x => x._id === K2) || {}).code === 'void' && (pg.data.list || []).length === 1, '★ 50b-p7 页面判「没办」：原编号作废、这件从页上消失');

  global.wx.setStorageSync('user_role', 'boss');
  let routed = 0; const RL = global.wx.reLaunch; global.wx.reLaunch = () => { routed++; };
  const calls = [];
  const pg2 = mkPage('pages/reqverify/index.js', { call: async (a) => { calls.push(a); return { list: [] }; }, alert() {}, modal() {} });
  pg2.onLoad({}); await new Promise(r => setTimeout(r, 700));
  global.wx.reLaunch = RL;
  ok(!calls.length && routed === 1, '50b-p8 非运维打开这一页：不取清单、送回自己的首页');

  // 链的根也要是本人（50c 那种：自己的编号在读库出错时挂成了别人编号的别名）——转核实拒同一句，不开件
  seed(); S.users.push(U('boss2', 'boss', { orgUnit: '公司领导' }));
  const V = RID('pg-victim'), A = RID('pg-alias');
  S.reqResults.push({ _id: V, openid: 'o-boss', action: 'addFundBatch', obj: '', digest: 'x', seenRev: null, code: 'error', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000, dv: 2 });
  S.reqResults.push({ _id: A, openid: 'o-boss2', action: 'addFundBatch', obj: '', digest: 'y', seenRev: null, code: 'alias', aliasOf: V, at: new Date(), atMs: Date.now(), dv: 2 });
  as('o-boss2'); const ra = await api.main({ action: 'reqVerifyOpen', id: A });
  ok(!ra.ok && ra.msg === '无权限或不存在' && !(S.reqVerify || []).length && (S.reqResults.find(x => x._id === V) || {}).code === 'error', '★ 50b-p9 自己的编号挂在别人编号下（别名）：转核实拒「无权限或不存在」，不开件、不动对方那条');

  // 2026-09-25 审核 5bh / 5bi 50e
  console.log('\n50e · 本人件、摘要白名单、对象单号、打码闸、E4、前端还在处理');
  const K3 = RID('pg-self');
  const selfCase = async (twoAdmins) => {
    seed(); if (twoAdmins) S.users.push(U('admin2', 'admin', { name: '赵运维' }));
    S.users.push(U('bossB', 'boss', { name: '分公司领导', orgUnit: '电商分公司' }));
    S.reqResults.push({ _id: K3, openid: 'o-admin', action: 'addFundBatch', obj: '', digest: 'x', seenRev: null, code: 'error', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000, dv: 2 });
    as('o-admin'); await api.main({ action: 'reqVerifyOpen', id: K3 });
  };
  await selfCase(true);
  as('o-admin'); let d1 = await api.main({ action: 'reqVerifyDecide', caseId: 'rv_' + K3, verdict: 'void', why: '确无' });
  ok(!d1.ok && /另一位运维/.test(d1.msg), '★ 50e-1 两位运维时：本人的件本人判拒（' + d1.msg + '）');
  await selfCase(false); S.__sent = [];
  as('o-admin'); d1 = await api.main({ action: 'reqVerifyDecide', caseId: 'rv_' + K3, verdict: 'void', why: '确无这一笔' });
  const tos = (S.__sent || []).map(x => (x.arg || {}).touser);
  ok(d1.ok && tos.indexOf('o-boss') >= 0 && tos.indexOf('o-bossB') < 0 && (S.oplogs || []).some(l => /本人件/.test(l.act || '')), '★ 50e-2 只一位运维判本人件：照判，公司领导收到知会（分公司领导不收），审计标本人件（' + tos.join(',') + '）');
  await selfCase(false); S.__throwNth = { col: 'users', when: w => w.role === 'admin' };   // 只坏「查其他在职运维」那一下
  as('o-admin'); d1 = await api.main({ action: 'reqVerifyDecide', caseId: 'rv_' + K3, verdict: 'void', why: '确无' });
  S.__throwNth = null;
  ok(!d1.ok && d1.msg === '没取到，请稍后再试' && (S.reqResults.find(x => x._id === K3) || {}).code === 'verify', '★ 50e-3 查其他运维出错：拒判，不当「只有一位」（' + d1.msg + '）');

  seed();
  S.orders = [{ _id: 'O77', code: 'SJTH-OBJ-77', mode: 'out', voided: false, date: '2026-09-20', items: [], logs: [] }];
  const K4 = RID('pg-obj');
  const BODY = { id: 'O77', truck: '晋B12345', driverPhone: '139****0000', reason: '司机换人', secret: 'x', driverIdNo: '140101199001011234' };
  S.reqResults.push({ _id: K4, openid: 'o-boss', action: 'applyRequest', obj: 'O77', digest: require('crypto').createHash('sha256').update('x').digest('hex'), seenRev: null, code: 'error', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000, dv: 2 });
  as('o-boss'); const o4 = await api.main({ action: 'reqVerifyOpen', id: K4, body: BODY });
  ok(o4.ok, '★ 50e-4 原请求里带打码电话：照样能转核实（打码闸跳过 body）（' + (o4.msg || 'ok') + '）');
  as('o-admin'); const l4 = ((await api.main({ action: 'qReqVerify' })).data || {}).list || [];
  const it4 = l4[0] || {};
  ok(it4.objNo === 'SJTH-OBJ-77' && !/O77/.test(JSON.stringify(it4)), '★ 50e-5 「对象」栏是单号 SJTH-OBJ-77，不带内部 _id（' + it4.objNo + '）');
  // 摘要要摘要核得上才收——这里造一个核得上的：先真交一次拿摘要
  seed();
  const K5 = RID('pg-sum'), FB = { date: '2026-09-24', amount: 500000, note: '司机电话 13812345678', channel: 'xq-inner' };   // channel 不在白名单：摘要里不该出现
  S.__crashAfterWrite = { action: 'addFundBatch' }; as('o-boss'); await api.main(Object.assign({ action: 'addFundBatch', reqId: K5 }, FB)); S.__crashAfterWrite = null;
  as('o-boss'); await api.main({ action: 'reqVerifyOpen', id: K5, body: FB });   // 原样的请求体（摘要核得上才收）
  as('o-admin'); const it5 = (((await api.main({ action: 'qReqVerify' })).data || {}).list || [])[0] || {};
  ok(/金额 500000/.test(it5.summary || '') && /备注 司机电话 138\*\*\*\*5678/.test(it5.summary || '') && !/amount|note|date|channel|xq-inner/.test(it5.summary || ''), '50e-6 摘要走白名单、字段中文名（' + it5.summary + '）');
  seed();
  const KA = RID('pg-dangle');
  S.reqResults.push({ _id: KA, openid: 'o-boss', action: 'addFundBatch', obj: '', digest: 'y', seenRev: null, code: 'alias', aliasOf: RID('gone'), at: new Date(), atMs: Date.now(), dv: 2 });
  as('o-boss'); const o6 = await api.main({ action: 'reqVerifyOpen', id: KA });
  ok(!o6.ok && o6.msg === '无权限或不存在', '★ 50e-7 别名指向不存在的根：「无权限或不存在」（E4）（' + o6.msg + '）');

  // 前端：服务端回「还在处理」时弹「正在处理，请稍候」，不说「没转上」
  const MP = path.join(__dirname, '..', 'miniprogram'), sent2 = [], md = [];
  let sheet2 = null;
  global.wx = Object.assign(global.wx || {}, { cloud: { init() {}, callFunction: async (o) => { const d = o.data || {}; sent2.push(d);
      if (d.action === 'reqVerifyOpen') return { result: { ok: false, pending: true, msg: '正在处理，请稍候' } };
      throw Object.assign(new Error('cloud.callFunction:fail network'), { errCode: -1 }); } },
    getRandomValues: o => o.success({ randomValues: require('crypto').randomBytes(o.length) }), showActionSheet: o => { sheet2 = o; }, showModal: o => { md.push(o); },
    requestSubscribeMessage: o => o.success && o.success({}), getAccountInfoSync: () => ({ miniProgram: { appId: 'x' } }) });
  Object.keys(require.cache).forEach(k => { if (k.indexOf(path.join(MP, 'utils')) === 0) delete require.cache[k]; });
  const FA = require(path.join(MP, 'utils', 'api.js'));
  const e8 = await FA.call('addFundBatch', FB).catch(e => e);
  FA.alert('提交失败', e8); sheet2.success({ tapIndex: 2 }); for (let i = 0; i < 4; i++) await flush();
  ok(md.some(m => /正在处理，请稍候/.test(m.title || '')) && !md.some(m => /没转上/.test(m.title || '')), '★ 50e-8 转核实时服务端还在处理：弹「正在处理，请稍候」，不说「没转上」');

  console.log(bad ? '\n❌ d306 有 ' + bad + ' 处不对' : '\n✅ d306 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
