// d326 · 2026-09-26 设计草稿：审核 5y 第 60 条「D16 扫码链接通」+ 5ax（1.11/1.14/1.17 页顶一条、1.22 分公司领导）
// 规格：docs/规格-60-扫码链-补充-20260926.md
// 段落：① 码的格式（护栏）② 通知单印码 ③ resolveBiz 解扫码码（非闻喜库）④ qWenxiLocate 四种回话
//       ⑤ welcome 保留意图 ⑥ 退出登录扫码（1.23）⑦ 详情认扫码意图 ⑧ wxtask 页顶一条（冻结页只读加载，待审核）⑨ 参数名
// 故障桩都在本文件里，不改 lab/stubs；故障段先有「前提」断言。未实现的先红，照实报。只用假数据。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const { mkPage } = require('./mpload');
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const len = s => Array.from(String(s || '')).length;
const say = r => r && r.ok ? 'ok' : ('拒：' + (r && r.msg));
const NOPE = '无权限或不存在';
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const AC = 'KH-CK-20260926-001', SPEC = 'Φ14×9000', PT = 2.603;
const HEX = s => /^[a-f0-9]{24}$/.test(String(s || ''));
const sc = i => ('d326' + String(i).padStart(4, '0')).padEnd(24, 'a');   // 假扫码码：24 位十六进制
const car = (id, seq, x) => Object.assign({ _id: id, code: AC + '-' + seq, applyCode: AC, carSeq: seq, carTotal: 2, applyId: 'csa_d326',
  direction: 'in', status: 'keeper_export', companyKey: A, company: A, customerOpenid: 'o-gA', customerName: '人gA', date: '2026-09-26',
  truck: '晋测B000' + seq, driver: '司机' + seq, driverPhone: '1390000000' + seq,
  rows: [{ spec: SPEC, pieces: 10, weight: Number((10 * PT).toFixed(3)), lineId: 'L' + seq }], rev: 3, logs: [], createTime: new Date('2026-09-26T08:00:00Z') }, x || {});
// 已转闻喜库的车：当前码 qrScene、版本表一条
const atWx = (id, seq, s, x) => car(id, seq, Object.assign({ applyCode: '', carTotal: 1, status: 'wenxi_pending', exported: true, exportTime: new Date('2026-09-26T09:00:00Z'),
  noticeGenerated: true, noticeFileID: 'cloud://lab/f-' + id, noticeVer: 1, noticeCode: 'C' + seq, qrScene: s,
  notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/f-' + id, scene: s, code: 'C' + seq }] }, x || {}));

// ── 故障桩 / 记录：小程序码接口 ──
const F = { qrFail: false, qrFired: 0 };
const qrCalls = [];
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da6360000002000154a24f5d0000000049454e44ae426082', 'hex');
stub.openapi = new Proxy({}, { get(_t, ns) { return new Proxy({}, { get(_t2, fn) {
  return async (arg) => {
    if (String(ns) === 'wxacode' && String(fn) === 'getUnlimited') {
      qrCalls.push(arg || {});
      if (F.qrFail) { F.qrFired++; const e = new Error('openapi.wxacode.getUnlimited:fail timeout (d326)'); e.errCode = -1; throw e; }
      return { contentType: 'image/png', buffer: PNG, errCode: 0 };
    }
    return { errCode: 0 };
  };
} }); } });
// xlsx 是 zip：从中央目录读文件名，数 xl/media/ 下几张图（不依赖 jszip）
function zipNames(buf) {
  const out = []; if (!Buffer.isBuffer(buf)) { try { buf = Buffer.from(buf); } catch (e) { return out; } }
  for (let i = 0; i + 46 < buf.length; i++) {
    if (buf.readUInt32LE(i) !== 0x02014b50) continue;
    const nl = buf.readUInt16LE(i + 28), el = buf.readUInt16LE(i + 30), cl = buf.readUInt16LE(i + 32);
    out.push(buf.slice(i + 46, i + 46 + nl).toString('utf8')); i += 45 + nl + el + cl;
  }
  return out;
}
const lastNotice = () => (S.__uploads || []).filter(u => /通知单/.test(u.path)).slice(-1)[0];
const uploads = () => (S.__uploads || []).filter(u => /通知单/.test(u.path)).length;

function seed(jobs, extraUsers) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('w', 'wenxi'), U('top', 'boss', { orgUnit: '公司领导' }), U('br', 'boss', { orgUnit: '电商分公司' }),
    U('s', 'sales', { orgUnit: '本部' }), U('p', 'purchase'),
    U('gA', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('gB', 'guest', { company: B, companyKey: B, companyRole: 'owner' })].concat(extraUsers || []);
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-gA', direction: 'in', spec: SPEC, pieces: 40, weight: 104.12 }];
  S.customer_stock_jobs = jobs || [];
  S.cust_stock_applies = [{ _id: 'csa_d326', state: 'accepted', applyCode: AC, carTotal: 2, companyKey: A, noticeDone: true }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = []; S.reqVerify = [];
  S.__uploads = []; S.__crashAfterWrite = null; S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  qrCalls.length = 0; F.qrFail = false; F.qrFired = 0;
}
const J = id => S.customer_stock_jobs.find(j => j._id === id) || {};
const call = async (who, ev) => { as(who); return api.main(ev); };
const gen = async (id, x) => { as('o-k'); return ex.main(Object.assign({ type: 'custstocknotice', jobId: id, seenRev: 3 }, x || {})); };
const rb = async (who, s) => { const r = await call(who, { action: 'resolveBiz', bizType: 'scene', bizId: s }); return r && r.ok ? (r.data || {}) : { ok: false, gate: r && r.msg }; };   // 岗位闸挡在外面的也算「不行」
const loc = async (who, s) => call(who || 'o-w', { action: 'qWenxiLocate', scene: s });

(async () => {
  console.log('\n【d326】60 扫码链接通');

  console.log('\n① 码的格式（护栏）');
  seed([car('c1', 1), car('c2', 2)]);
  let r = await gen('c1');
  const s1 = J('c1').qrScene, s2 = J('c2').qrScene;
  ok(r.ok && HEX(s1) && HEX(s2) && s1 !== s2, '1-1 每车一个 24 位十六进制扫码码、两车不同（' + say(r) + '；' + s1 + ' / ' + s2 + '）——为什么：护栏，下面各段靠它');
  ok(len(s1) <= 32 && /^[0-9a-f]+$/.test(s1), '1-2 长度 ≤32、只用 0-9a-f——为什么：小程序码 scene 上限 32 个可见字符');
  ok(!/KH-|晋测|山西/.test(String(s1)), '1-3 码里不带单号、车号、公司');

  console.log('\n② 通知单印码（规格 §一）');
  ok(qrCalls.length === 2, '2-1 ★ 两车各调一次小程序码接口（调了 ' + qrCalls.length + ' 次）——为什么：60「通知单生成可扫的二维码」；现状纸上只有字');
  ok(qrCalls.length === 2 && qrCalls.map(a => a.scene).sort().join() === [s1, s2].sort().join(), '2-2 ★ 各车的码里装的就是库里记的 qrScene');
  ok(qrCalls.length > 0 && qrCalls.every(a => a.page === 'pages/welcome/index'), '2-3 ★ 码落 welcome，不直接指 wxtask（' + (qrCalls.map(a => a.page).join('、') || '没调') + '）——为什么：路由表 §六-3 身份闸在 welcome');
  const media = zipNames((lastNotice() || {}).content).filter(nm => /^xl\/media\//.test(nm));
  ok(media.length === 2, '2-4 ★ 生成的 xlsx 里嵌了两张码（xl/media 下 ' + media.length + ' 张）');
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloudfunctions/export/config.json'), 'utf8'));
  ok(JSON.stringify(cfg).indexOf('wxacode.getUnlimited') >= 0, '2-5 ★ export/config.json 开了 wxacode.getUnlimited（现在 openapi：' + JSON.stringify((cfg.permissions || {}).openapi) + '）');
  seed([car('c1', 1), car('c2', 2)]);
  F.qrFail = true;
  let r2; try { r2 = await gen('c1'); } catch (e) { r2 = { ok: false, msg: '（抛错）' + e.message }; }
  ok(F.qrFired >= 1, '2-6（前提）小程序码接口确实失败了一次（' + F.qrFired + ' 次）——现状根本不调，这一条先红');
  ok(!r2.ok && !r2.fileID && uploads() === 0, '2-7 ★ 拿不到码：不生成、不上传、不回文件（' + say(r2) + '，上传 ' + uploads() + ' 份）——为什么：纸上没码，闻喜库扫不了');
  ok(['c1', 'c2'].every(id => J(id).noticeGenerated !== true && !J(id).noticeFileID), '2-8 ★ 各车不记文件');
  ok(!r2.ok && r2.msg === '暂时办不了，请稍后再试', '2-9 ★ 回「暂时办不了，请稍后再试」（' + (r2.msg || '') + '）');

  console.log('\n③ resolveBiz 解扫码码：非闻喜库扫（规格 §四）');
  const S_CUR = sc(1), S_OLD = sc(2), S_RAND = sc(99);
  seed([atWx('j1', 1, S_CUR, { notices: [{ ver: 1, status: 'void', fileID: 'f0', scene: S_OLD, code: 'OLD' }, { ver: 2, status: 'active', fileID: 'cloud://lab/f-j1', scene: S_CUR, code: 'C1' }], noticeVer: 2 })]);
  let d = await rb('o-k', S_CUR);
  ok(d.ok === true && d.currentId === 'j1' && d.parent === '/pages/custstock/index', '3-1 ★ 库管扫当前码：能看、解回这张存货单、父列表「客户存货」（' + JSON.stringify(d) + '）——为什么：X11-1.18；现状 resolveBiz 不认 scene');
  ok(!/晋测|KH-|山西|司机|1390/.test(JSON.stringify(d)), '3-2 回话不带单据内容');
  d = await rb('o-a', S_CUR);
  ok(d.ok === true && d.currentId === 'j1', '3-3 ★ 运维扫：能看');
  d = await rb('o-gA', S_CUR);
  ok(d.ok === true && d.currentId === 'j1' && d.parent === '/pages/custstock/index', '3-4 ★ 本公司客户扫：能看、父列表「我的存货」（X11-1.19）');
  d = await rb('o-k', S_OLD);
  ok(d.ok === true && d.currentId === 'j1', '3-5 ★（推论，规格 §八-2）库管扫旧版码：解回这张当前的详情');
  const dB = await rb('o-gB', S_CUR), dR = await rb('o-gB', S_RAND);
  ok(dB.ok === false && dB.reason === NOPE && dB.parent === '/pages/custstock/index', '3-6 ★ 别家客户扫：看不到、父列表「我的存货」（X11-1.20，' + JSON.stringify(dB) + '）');
  ok(JSON.stringify(dB) === JSON.stringify(dR), '3-7 ★ 别家的码和乱编的码：回的逐字一样（' + JSON.stringify(dR) + '）——为什么：不泄露码存不存在');
  for (const [who, lab] of [['o-br', '分公司领导'], ['o-s', '业务经理'], ['o-p', '物采']]) {
    const x1 = await rb(who, S_CUR), x2 = await rb(who, S_RAND);
    ok(x1.ok === false && x1.reason === NOPE && !x1.parent && x1.home === '/pages/stock/index' && JSON.stringify(x1) === JSON.stringify(x2),
      '3-8 ★ ' + lab + '扫：不开详情、落看板（home）、真码乱码同一回（' + JSON.stringify(x1) + '）——为什么：5ax 1.22');
  }
  d = await rb('o-top', S_CUR);
  ok(d.ok === false && d.reason === NOPE && d.parent === '/pages/custstock/index' && !d.home, '3-9 公司领导（本部）扫一张他审不着的：无权块、父列表「客户存货」（61 §1.4）');
  d = await rb('o-w', S_CUR);
  ok(d.ok === false, '3-10 闻喜库调 resolveBiz(scene)：一律不行（它走 wxtask）');
  d = await rb('o-k', 'abc');
  ok(d.ok === false && d.reason === NOPE, '3-11 格式不对的码：按无权回');

  console.log('\n④ qWenxiLocate 四种回话（规格 §5.1）');
  const S_CAN = sc(11), S_STOP = sc(12), S_NEW = sc(13), S_REP = sc(14), S_VOIDB = sc(15), S_FAR = sc(16);
  const far = [];
  for (let i = 0; i < 100; i++) far.push(atWx('n' + i, 1, sc(200 + i), { code: 'KH-CK-N' + i, truck: '晋测N' + i, exportTime: new Date(Date.UTC(2026, 8, 26, 10, i)) }));
  seed([atWx('cur', 1, S_CUR),
    atWx('can', 2, S_CAN, { status: 'canceled' }),
    atWx('stop', 3, S_STOP, { notices: [{ ver: 1, status: 'voiding', fileID: 'f', scene: S_STOP, code: 'C3' }] }),
    atWx('rep', 4, S_NEW, { notices: [{ ver: 1, status: 'void', fileID: 'f1', scene: S_REP, code: 'O4' }, { ver: 2, status: 'active', fileID: 'f2', scene: S_NEW, code: 'C4' }], noticeVer: 2 }),
    atWx('vb', 5, sc(17), { noticeVoid: [{ scene: S_VOIDB, code: 'O5', fileID: 'fv', batch: 'nb_x', at: new Date() }] }),
    atWx('far', 6, S_FAR, { exportTime: new Date('2026-09-20T09:00:00Z') })].concat(far));
  r = await loc('o-w', S_CUR);
  ok(r.ok && r.data && r.data.seg === 'pending' && r.data.taskId === 'cs_cur', '4-1 当前有效、在列表里：落这一车（' + say(r) + '）——护栏');
  const L = { can: await loc('o-w', S_CAN), stop: await loc('o-w', S_STOP), rep: await loc('o-w', S_REP), vb: await loc('o-w', S_VOIDB) };
  ok(!L.can.ok && L.can.msg === '码已失效', '4-2 单已取消：「码已失效」（' + say(L.can) + '）——X11-1.17');
  ok(!L.stop.ok && L.stop.msg === '码已失效', '4-3 作废中、等现场停用：「码已失效」（' + say(L.stop) + '）——X11-1.11');
  ok(!L.rep.ok && L.rep.msg === '码已失效', '4-4 被替代的旧版码：「码已失效」（' + say(L.rep) + '）——X11-1.14');
  ok(!L.vb.ok && L.vb.msg === '码已失效', '4-5 ★ 换版作废那一批的旧码（noticeVoid）：「码已失效」（' + say(L.vb) + '）——等 59 §6');
  const tl = await call('o-w', { action: 'qWenxiTasks' });
  const inList = ((tl && tl.data) || []).some(t => t._id === 'cs_far');
  ok(!inList && ((tl && tl.data) || []).length >= 100, '4-6（前提）第 101 张确实不在闻喜库任务列表里（列表 ' + (((tl && tl.data) || []).length) + ' 条）');
  r = await loc('o-w', S_FAR);
  ok(!r.ok && r.msg === '不在当前列表', '4-7 ★ 有权、有效、但不在列表里：「不在当前列表」（' + say(r) + '）——为什么：路由表 §六-3 三选一；现状回 found，页面拿到列表里没有的 taskId，静默不动');
  const rR = await loc('o-w', S_RAND), rK = await loc('o-k', S_CUR), rG = await loc('o-gA', S_CUR);
  ok(!rR.ok && rR.msg === NOPE && !rK.ok && rK.msg === NOPE && !rG.ok && !/晋测|KH-|seg|taskId/.test(JSON.stringify(rG)), '4-8 乱编的码、库管来调：一律「' + NOPE + '」；客户来调被岗位闸挡（' + say(rG) + '），不带任何任务信息');
  ok([L.can, L.stop, L.rep, rR].every(x => len(x.msg) <= 40), '4-9 回话都 ≤40 字');

  console.log('\n⑤ welcome 保留意图（规格 §三、§4.3）');
  const st0 = global.setTimeout; global.setTimeout = (f, ms) => st0(f, ms > 500 ? 0 : ms);   // 启动页那 1.2 秒不真等
  const drain = async () => { for (let i = 0; i < 8; i++) await new Promise(res => st0(res, 2)); };
  const HX = sc(1);
  const wel = (user, rbReply, q) => {
    const nav = [], asked = [], toasts = [];
    wx.cloud.callFunction = async () => ({ result: { ok: true, data: { user: user } } });
    const pg = mkPage('pages/welcome/index.js', { call: (a, dd) => {
      if (a === 'resolveBiz') { asked.push((dd && dd.bizType) + ':' + (dd && dd.bizId)); return Promise.resolve(typeof rbReply === 'function' ? rbReply(dd) : rbReply); }
      return Promise.resolve({});
    } });
    ['switchTab', 'reLaunch', 'navigateTo', 'redirectTo'].forEach(fn => { wx[fn] = o => { nav.push(fn + ':' + o.url); o.success && o.success(); }; });
    wx.showToast = o => toasts.push(o);
    pg.onLoad(q);
    return { pg, nav, asked, toasts };
  };
  const W = U('w', 'wenxi'), K = U('k', 'keeper'), BR = U('br', 'boss', { orgUnit: '电商分公司' }), GA = U('gA', 'guest', { company: A, companyKey: A });
  wx._store.routeIntent = [];
  let w = wel(W, {}, { scene: encodeURIComponent(HX) }); await drain();
  ok(w.nav.join(' → ') === 'reLaunch:/pages/wxtask/index?scene=' + HX, '5-1 ★ 闻喜库扫码：带码进提货任务（' + (w.nav.join(' → ') || '没跳') + '）——为什么：60「welcome 保留意图 → wxtask 定位」；现状清掉意图、不带码');
  ok(!(wx._store.routeIntent || []).length, '5-2 闻喜库带码进去以后，本机不留意图');
  wx._store.routeIntent = [];
  w = wel(W, {}, {}); await drain();
  ok(w.nav.join(' → ') === 'reLaunch:/pages/wxtask/index', '5-3 闻喜库不扫码：照旧进提货任务、不带任何参数（' + w.nav.join(' → ') + '）——护栏 X11-1.1');
  wx._store.routeIntent = [];
  w = wel(K, { ok: true, reason: '', currentId: 'j1', parent: '/pages/custstock/index' }, { scene: encodeURIComponent(HX) }); await drain();
  ok(w.asked.indexOf('scene:' + HX) >= 0, '5-4 ★ 库管扫码：记下意图、问 resolveBiz(scene)（问了：' + (w.asked.join('、') || '没问') + '）——现状 24 位裸码解析成空，意图不记');
  ok(w.nav.filter(x => !/^call:/.test(x)).join(' → ') === 'switchTab:/pages/mine/index → navigateTo:/pages/custstock/index → navigateTo:/pages/detail/index?from=custstock',
    '5-5 ★ 库管扫码有权：我的 → 客户存货 → 详情（' + (w.nav.join(' → ') || '没跳') + '）——X11-1.18');
  wx._store.routeIntent = [];
  w = wel(BR, { ok: false, reason: NOPE, currentId: '', parent: '', home: '/pages/stock/index' }, { scene: encodeURIComponent(HX) }); await drain();
  const slotStock = require(path.join(ROOT, 'miniprogram/utils/slot.js')).slotOf('/pages/stock/index', 'boss');
  ok(w.nav.length === 1 && w.nav[0] === 'switchTab:' + slotStock, '5-6 ★ 分公司领导扫码：只落看板一步（' + (w.nav.join(' → ') || '没跳') + '）——5ax 1.22');
  ok(!w.nav.some(x => /detail/.test(x)), '5-7 ★ 分公司领导：不开详情（一帧不闪单子内容）');
  ok(w.toasts.length === 1 && w.toasts[0].title === NOPE && len(w.toasts[0].title) <= 7 && w.toasts[0].icon && w.toasts[0].icon !== 'none', '5-8 ★ 只一句「' + NOPE + '」、带图标、≤7 字（' + JSON.stringify(w.toasts) + '）');
  wx._store.routeIntent = [];
  w = wel(K, d0 => ({ ok: true, reason: '', currentId: d0.bizId, parent: '/pages/custstock/index' }), { scene: encodeURIComponent('cs=c1') }); await drain();
  ok(w.asked.indexOf('cs:c1') >= 0, '5-9 k=v 形式的 scene（cs=c1）照旧认——护栏，d230 在测');
  wx._store.routeIntent = [];
  w = wel(K, {}, { scene: encodeURIComponent('zzz') }); await drain();
  ok(!w.asked.length && !(wx._store.routeIntent || []).length && !w.nav.some(x => /detail/.test(x)), '5-10 认不出的码：不记意图、照常进本岗首页签（' + w.nav.join(' → ') + '）');
  wx._store.routeIntent = [];
  w = wel(GA, { ok: true, reason: '', currentId: 'j1', parent: '/pages/custstock/index' }, { scene: encodeURIComponent(HX) }); await drain();
  ok(/detail\/index\?from=custstock/.test(w.nav[w.nav.length - 1] || '') && !w.nav.some(x => /pages\/mine\//.test(x)), '5-11 ★ 客户扫本公司的码：现货 → 我的存货 → 详情，不碰「我的」（' + (w.nav.join(' → ') || '没跳') + '）——X11-1.19');

  console.log('\n⑥ 退出登录时扫码（X11-1.23，规格 §3.3）');
  wx._store.routeIntent = [{ intentId: 'itOld', bizType: 'plan', bizId: 'P-OLD', at: Date.now() }];
  w = wel(Object.assign({}, K, { loggedOut: true }), {}, { scene: encodeURIComponent(HX) }); await drain();
  const kept = wx._store.routeIntent || [];
  ok(w.nav.indexOf('reLaunch:/pages/browse/index') >= 0, '6-0（前提）已退出：落落地页（' + w.nav.join(' → ') + '）');
  ok(!kept.some(x => x.bizId === 'P-OLD'), '6-1 旧身份的意图清掉——护栏');
  ok(kept.length === 1 && kept[0].bizType === 'scene' && kept[0].bizId === HX, '6-2 ★ 这次扫的那一条留着（剩 ' + JSON.stringify(kept.map(x => x.bizType + ':' + x.bizId)) + '）——现状一起清了，登录后悄悄落看板');
  {
    const nav = [];
    const pg = mkPage('pages/register/index.js', { call: () => Promise.resolve({}) });
    ['switchTab', 'reLaunch', 'navigateTo', 'redirectTo'].forEach(fn => { wx[fn] = o => { nav.push(fn + ':' + o.url); o.success && o.success(); }; });
    wx._store.routeIntent = [{ intentId: 'itS', bizType: 'scene', bizId: HX, at: Date.now() }];
    pg.data.me = K; pg.enter();
    ok(nav.join(' → ') === 'reLaunch:/pages/welcome/index', '6-3 ★ 登录完 register.enter：本机有意图 → 回 welcome 分流（' + (nav.join(' → ') || '没跳') + '）——现状直接 switchTab 看板');
    nav.length = 0; wx._store.routeIntent = [];
    pg.enter();
    ok(nav.join(' → ') === 'switchTab:/pages/stock/index', '6-4 没意图：照旧进看板（' + nav.join(' → ') + '）——护栏');
  }
  global.setTimeout = st0; wx._store.routeIntent = [];

  console.log('\n⑦ 详情认扫码意图（规格 §4.2）');
  const det = (reply) => {
    const calls = [], frames = [];
    const pg = mkPage('pages/detail/index.js', { me: K, call: (a, dd) => {
      calls.push(a + ':' + (dd && (dd.bizType ? dd.bizType + '/' + dd.bizId : dd.id || '')));
      if (a === 'resolveBiz') return Promise.resolve(reply);
      if (a === 'qCustStockDoc') return Promise.resolve({ job: { _id: 'j1', code: 'KH-CK-1', truck: '晋测B0001', rows: [], notices: [] } });
      return Promise.resolve({});
    } });
    const sd = pg.setData.bind(pg); pg.setData = (o, cb) => { frames.push(JSON.stringify(o)); return sd(o, cb); };
    return { pg, calls, frames };
  };
  const flush = async () => { for (let i = 0; i < 4; i++) await new Promise(res => setImmediate(res)); };
  wx._store.routeIntent = [{ intentId: 'itS', bizType: 'scene', bizId: HX, at: Date.now() }];
  let t = det({ ok: true, reason: '', currentId: 'j1', parent: '/pages/custstock/index' });
  t.pg.onLoad({ from: 'custstock' }); t.pg.onShow(); await flush();
  ok(t.calls.indexOf('resolveBiz:scene/' + HX) >= 0, '7-1 ★ 详情取走扫码意图、按 scene 问能不能看（' + (t.calls.join('、') || '没调') + '）');
  ok(t.calls.some(c => /^qCustStockDoc:j1$/.test(c)) && t.pg.data.csId === 'j1', '7-2 ★ 能看：按解回的 j1 取存货单');
  wx._store.routeIntent = [{ intentId: 'itS', bizType: 'scene', bizId: HX, at: Date.now() }];
  t = det({ ok: false, reason: NOPE, currentId: '', parent: '/pages/custstock/index' });
  t.pg.onLoad({ from: 'custstock' }); t.pg.onShow(); await flush();
  ok(t.pg.data.denied === true && !t.calls.some(c => /^qCustStockDoc/.test(c)), '7-3 ★ 看不到：无权块、一次都不调存货单接口（' + t.calls.join('、') + '）——X11-1.20');
  ok(!t.frames.some(f => /晋测|KH-CK/.test(f)), '7-4 看不到：没有一帧单据内容');
  wx._store.routeIntent = [];

  console.log('\n⑧ wxtask 页顶一条（冻结页只读加载；改动待审核报用户定，规格 §5.2）');
  const wxt = (withScene, fail) => {
    const toasts = [], calls = [];
    const pg = mkPage('pages/wxtask/index.js', { me: W, call: (a, dd) => {
      calls.push(a);
      if (a === 'qWenxiTasks') return Promise.resolve([]);
      if (a === 'qWenxiLocate') return fail ? Promise.reject(new Error(fail)) : Promise.resolve({ seg: 'pending', taskId: 'cs_x', truck: '晋测B0001' });
      return Promise.resolve({});
    } });
    wx.showToast = o => toasts.push(o); wx.pageScrollTo = () => {};
    pg.onLoad(withScene ? { scene: encodeURIComponent(sc(1)) } : {});
    return { pg, toasts, calls };
  };
  const vals = o => Object.keys(o).map(k => o[k]).filter(v => typeof v === 'string');
  let x = wxt(true, '码已失效'); await flush();
  ok(x.calls.indexOf('qWenxiLocate') >= 0, '8-0（前提）带码进来确实问了 qWenxiLocate、回了「码已失效」');
  ok(!x.toasts.some(o => /码已失效/.test(o.title || '')), '8-1 ★ 不用一闪而过的提示（toast ' + x.toasts.length + ' 次）——5ax');
  ok(vals(x.pg.data).indexOf('码已失效') >= 0, '8-2 ★ 页面数据里挂着这句、给页顶一条用（' + (vals(x.pg.data).filter(v => /码|列表|无权/.test(v)).join('、') || '没有') + '）');
  const WX = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/wxtask/index.wxml'), 'utf8');
  ok(/wx:if="\{\{locNote\}\}"/.test(WX), '8-3 ★ wxml 页顶有这一条（字段名按规格 locNote）');
  x = wxt(true, '不在当前列表'); await flush();
  ok(vals(x.pg.data).indexOf('不在当前列表') >= 0 && !x.toasts.length, '8-4 ★ 「不在当前列表」同样页顶一条');
  x = wxt(false); await flush();
  ok(x.calls.indexOf('qWenxiLocate') < 0 && !x.toasts.length && !x.pg.data.locNote, '8-5 不带码进来：不问定位、不出任何提示——护栏 X11-1.1');
  x = wxt(true); await flush();
  ok(!x.pg.data.locNote && x.pg.data.hl === 'cs_x' && !x.toasts.length, '8-6 定位成功：高亮这一车、不出页顶条——护栏');

  console.log('\n⑨ 参数名（规格 §二）');
  const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const WJ = rd('miniprogram/pages/welcome/index.js'), IJ = rd('miniprogram/utils/intent.js'), TJ = rd('miniprogram/pages/wxtask/index.js');
  ok(/wxtask\/index\?scene=/.test(WJ), '9-1 ★ welcome 进提货任务带的名叫 scene');
  ok(/TYPES\s*=\s*\[[^\]]*'scene'/.test(IJ), '9-2 ★ 本机意图认 scene 一类');
  ok(/q\.scene/.test(TJ) && !/q\.locate|options\.locate/.test(TJ), '9-3 wxtask 只认 scene、不认 locate（冻结页现状）——护栏');
  const walk = (dd, o) => { fs.readdirSync(dd).forEach(nm => { const p = path.join(dd, nm); if (fs.statSync(p).isDirectory()) { if (nm !== 'node_modules') walk(p, o); } else if (/\.js$/.test(nm)) o.push(p); }); return o; };
  const bad9 = walk(path.join(ROOT, 'miniprogram'), []).filter(f => /wxtask\/index\?locate=|locate=['"]?\s*\+\s*[a-zA-Z_.]*scene/.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(ROOT, f));
  ok(!bad9.length, '9-4 没有哪处把扫码码塞进 locate（' + (bad9.join('、') || '无') + '）');

  console.log('\n' + n + ' 条，' + (n - bad) + ' 过，' + bad + ' 红');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
