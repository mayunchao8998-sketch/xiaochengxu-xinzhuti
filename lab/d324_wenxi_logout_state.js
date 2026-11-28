// d324 · 返修 54（P0）闻喜库退出状态 —— 审核 09-26 定：方案 B（闻喜库在任何闸态都不认「退出」）
// 为什么：Codex《全量复核与上线闸门》第 2 条——publicUser 无条件报 loggedOut=false，而 newGate 关着时调用闸仍按旧规则拒 loggedOut=true 的闻喜库；
//   「me 看起来已登录，qWenxiTasks 却回『已退出登录，请重新登录』」。启动页据 me 进提货任务，任务页据调用闸被踢回落地页，落地页又没有「登录」——闻喜库进不去。
// 审核结论 5y · 54：「publicUser 的 loggedOut 和调用闸在开闸、关闸、旧三种状态下同一结论。补『me → 欢迎页 → 任务列表』整条链的演练（关闸）」
// 审核 09-26 定夺：① 旧 = gateMode 'old'（开闸 + 旧前端）；② 选 B——依据用户 09-23 原话「闻喜库要彻底解决登录不上去的问题」（改动文件清单-20260918 §74），
//   闻喜库手机从不退出；③ ai、settle 的 findActive 并进同一判据；④ 跨请求读开关抖动不另处理；⑤ 桩必须显式给开关
// 闸态 = api gateMode()：off（开关关 / 没记录 / 读不到）、new（开 + 带 _fv 2）、old（开 + 不带 _fv）
// 结论表（规格 §二）：三闸态 × 库里 loggedOut 任意值 → 闻喜库 me 一律「没退出」、调用一律放行；点「退出」库里不记
// 护栏：非闻喜库岗位（库管）任何闸态都认退出，行为不变
// 只看行为：me 返回、调用返回、页面落点、库里改没改；不看代码写法（wxtask 冻结那条除外，是静态断言）
const path = require('path'), fs = require('fs'), crypto = require('crypto'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
let ai = null, aiErr = '', st = null, stErr = '';
try { ai = load('cloudfunctions/ai/index.js'); } catch (e) { aiErr = String(e && e.message || e); }
try { st = load('cloudfunctions/settle/index.js'); } catch (e) { stErr = String(e && e.message || e); }
const MP = path.join(__dirname, '..', 'miniprogram');

let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 40));
const LO = '已退出登录，请重新登录';
const AI_OFF = '账号未启用', ST_OFF = '账号未启用，无权操作';
const rid = () => 'r' + crypto.randomBytes(16).toString('hex');

// 闸态：sw = switches 里 newGate 那条；nw = 桩的 __newGate（'off' 没记录按关、'error' 读超时）；fv = 前端带不带 _fv 2
// ⑤ 一律显式给开关（桩旧版没记录时默认按开，不写就测不到关闸）
const MODES = [
  { k: 'off',      name: '关闸（开关 false）· 新前端', sw: [{ _id: 'newGate', open: false }], fv: 2 },
  { k: 'off',      name: '关闸（开关 false）· 旧前端', sw: [{ _id: 'newGate', open: false }], fv: undefined },
  { k: 'off',      name: '关闸（没记录）· 新前端',     sw: [], nw: 'off', fv: 2 },
  { k: 'off',      name: '关闸（读不到）· 新前端',     sw: [], nw: 'error', fv: 2 },
  { k: 'new',      name: '开闸 · 新前端',             sw: [{ _id: 'newGate', open: true }], fv: 2 },
  { k: 'old',      name: '旧（开闸 · 旧前端）',        sw: [{ _id: 'newGate', open: true }], fv: undefined }
];
const WX = 'o-wx', KP = 'o-k', TRUCK = '晋M12345';
const FILES = { bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'] };
const W = () => S.users.find(u => u._openid === WX), K = () => S.users.find(u => u._openid === KP);

function seed(m, wxOut, kpOut) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = m.nw; S.__throwOn = null;
  S.switches = JSON.parse(JSON.stringify(m.sw));
  S.users = [
    { _id: 'uw', _openid: WX, name: '郭演练', role: 'wenxi', status: 'active', phoneVerified: true, phone: '13900000007' },
    { _id: 'uk', _openid: KP, name: '库管演练', role: 'keeper', status: 'active', phoneVerified: true, phone: '13900000002', company: '山西建投物资贸易有限公司', orgUnit: '物资贸易总部' }
  ];
  if (wxOut) { W().loggedOut = true; W().logoutAt = new Date('2026-09-20'); }   // 线上郭凯利那一笔
  if (kpOut) { K().loggedOut = true; K().logoutAt = new Date('2026-09-20'); }
  S.orders = [{ _id: 'O1', mode: 'out', voided: false, exported: true, exportTime: new Date(), wxStatus: 'pending',
    date: '2026-09-25', code: 'SJTH-202609-054', party: '演练客户', truck: TRUCK, totalWeight: 20, totalPieces: 10,
    items: [{ spec: 'Φ12×9000', weight: 20, pieces: 10, truck: TRUCK }], wenxiBills: [], logs: [] }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
const ev = (m, a, d) => { const e = Object.assign({ action: a }, d || {}); e._fv = m.fv; return e; };   // 显式写 _fv（哪怕 undefined），load.js 才不替旧前端补 _fv
const callApi = async (m, a, d, who) => { as(who || WX); return api.main(ev(m, a, d)); };
const callAi = async (a, d, who) => { as(who || WX); return ai.main(Object.assign({ action: a }, d || {})); };
const callSt = async (who) => { as(who || WX); return st.main({ action: '__d324_probe' }); };   // 不存在的动作：只看统一门禁那一句
const dataSnap = () => JSON.stringify(Object.keys(S).filter(k => !/^__/.test(k) && k !== 'users').sort().map(k => [k, S[k]]));

// ---------- 前端桩：真 welcome / register / wxtask 页 + 真 utils/user.js，云调用按闸态带不带 _fv ----------
let CUR = MODES[0], WHO = WX;
const nav = [], shown = [];
global.wx.cloud.callFunction = async o => { as(WHO); const d = Object.assign({}, o.data); d._fv = CUR.fv; return { result: await api.main(d) }; };
global.wx.reLaunch = o => nav.push('reLaunch ' + o.url);
global.wx.switchTab = o => nav.push('switchTab ' + o.url);
global.wx.navigateTo = o => nav.push('navigateTo ' + o.url);
global.wx.redirectTo = o => nav.push('redirectTo ' + o.url);
const H = { call: async (a, d) => { const r = await callApi(CUR, a, d, WHO); if (!r.ok) throw new Error(r.msg); return r.data; },
  modal: o => { shown.push(o); if (o.success) o.success({ confirm: true }); }, alert: (t, e) => shown.push({ title: t, content: String(e && e.message || e) }) };
const last = () => nav[nav.length - 1] || '（没跳）';
async function welcome() { nav.length = 0; const w = mkPage('pages/welcome/index.js', H); w.onLoad({}); await flush(); await new Promise(r => setTimeout(r, 1300)); return w; }
async function wxtask() { const p = mkPage('pages/wxtask/index.js', H); p.onLoad({}); await flush(); await flush(); return p; }

(async () => {
  console.log('\n【d324】返修 54 · 闻喜库退出状态（审核 09-26 定 B）：三闸态 × 库里退出标记任意值，闻喜库 me 与调用闸一律「没退出 · 放行」');
  if (!ai) console.log('  （ai 云函数加载失败：' + aiErr + '）');
  if (!st) console.log('  （settle 云函数加载失败：' + stErr + '）');
  ok(!!ai && !!st, '　ai、settle 云函数都加载成功（③ 并进同一判据要验它们）');

  // ① 结论表：六种闸态 × 已退出 / 未退出 → me 没退出、api / ai / settle 全放行
  console.log('\n① 结论表：闸态 × 库里退出标记 → 闻喜库 me 显示 与 调用闸（api / ai / settle）同一结论：没退出 · 放行');
  for (const m of MODES) {
    for (const storedOut of [true, false]) {
      seed(m, storedOut, false);
      const me = await callApi(m, 'me');
      const u = me.ok && me.data && me.data.user;
      const t = await callApi(m, 'qWenxiTasks');
      const blocked = !t.ok && t.msg === LO;
      const tag = m.name + ' × 库里' + (storedOut ? '已退出' : '未退出');
      ok(!!u && u.role === 'wenxi', '　' + tag + '：me 认得出这个闻喜库');   // 防空过：me 真返回了人
      ok(!!u && (u.loggedOut === true) === blocked,
        '　' + tag + '：me 显示' + (u && u.loggedOut === true ? '退出' : '没退出') + '，qWenxiTasks ' + (t.ok ? '放行' : '拒「' + t.msg + '」') + ' —— 两边同一结论');
      ok(!!u && u.loggedOut !== true && !blocked, '★ ' + tag + '：结论等于规格表（没退出 · 放行）');
      ok(t.ok && Array.isArray(t.data) && t.data.length >= 1, '　' + tag + '：真拿到任务（' + ((t.data || []).length) + ' 条，防空过）');
      if (ai) {
        const a = await callAi('plateCheck', { orderId: 'O1', truck: TRUCK });
        ok(!(!a.ok && a.msg === AI_OFF), '　' + tag + '：ai（上传后车牌核对）同判放行（ai ' + (a.ok ? '放行' : '「' + a.msg + '」') + '）');
      }
      if (st) {
        const s = await callSt();
        ok(!(!s.ok && s.msg === ST_OFF), '　' + tag + '：settle 统一门禁同判放行（' + (s.ok ? 'ok' : '「' + s.msg + '」') + '，只要不是「' + ST_OFF + '」）');
      }
    }
  }

  // ② 各闸态点「退出」：库里一笔不记（loggedOut、logoutAt 都不写），之后 me 与调用闸仍「没退出 · 放行」
  console.log('\n② 各闸态点「退出」：不记退出标记，之后 me 与调用闸一致放行');
  for (const m of MODES) {
    seed(m, false, false);
    const lo = await callApi(m, 'logout');
    ok(lo.ok, '　' + m.name + '：退出动作本身成功（前端照常清本机、回落地页）（' + (lo.msg || 'ok') + '）');
    ok(W().loggedOut !== true && !('logoutAt' in W()), '★ ' + m.name + '：库里不记——loggedOut、logoutAt 都没写（数据最干净）');
    const me = await callApi(m, 'me'), u = me.data && me.data.user;
    const t = await callApi(m, 'qWenxiTasks'), blocked = !t.ok && t.msg === LO;
    ok(!!u && u.loggedOut !== true && !blocked && t.ok, '　' + m.name + '：退出后 me 显示' + (u && u.loggedOut ? '退出' : '没退出') + '、任务' + (blocked ? '拦' : '放行') + ' —— 同一结论、放行');
  }

  // ③ 整条链：me → 欢迎页 → 任务列表；六种闸态都走，关闸是 Codex 复现的那条
  console.log('\n③ 整条链（真 welcome / wxtask 页 + 真 utils/user.js）：残留标记 → 直接进任务页；真点退出再打开 → 还是直接进；没有死循环');
  const U = require(path.join(MP, 'utils/user.js'));
  WHO = WX;
  for (const m of MODES) {
    CUR = m; seed(m, true, false);
    let w = await welcome();
    ok(last() === 'reLaunch /pages/wxtask/index' && !/已退出/.test(w.data.msg || ''), '★ ' + m.name + ' × 残留退出标记：欢迎页直接进提货任务（' + last() + '）');
    ok(nav.indexOf('reLaunch /pages/browse/index') < 0, '　' + m.name + '：没有落地页那一跳（不经登录页）');
    let p = await wxtask();
    ok(!p.data.error && (p.data.pending || []).length >= 1, '　' + m.name + '：任务页取数正常 ' + (p.data.pending || []).length + ' 条，不被调用闸踢出（' + (p.data.error || '无报错') + '）');
    U.clearCache && U.clearCache();
    const g = await U.fetchMe(true);
    ok(U.signedIn(g), '　' + m.name + '：全局闸（app.js onShow 复检 signedIn）放行，不会 60 秒后再踢');
    await U.logout();
    ok(W().loggedOut === true && String(W().logoutAt) === String(new Date('2026-09-20')), '　' + m.name + '：真点「退出」：服务端不另记（残留那笔原样，不新写 logoutAt）');
    w = await welcome();
    ok(last() === 'reLaunch /pages/wxtask/index', '★ ' + m.name + '：退出后再打开：直接进提货任务（' + last() + '）');
    p = await wxtask();
    ok(!p.data.error && (p.data.pending || []).length >= 1, '　' + m.name + '：再进任务页取数正常（' + (p.data.error || '无报错') + '）');
  }
  // 老版本页面 / 手动进登录页点「登录」：照旧能登，清掉残留标记、记 loginAt、进任务页（d193 ①b，关闸再验一遍）
  CUR = MODES[0]; seed(CUR, true, false);
  const reg = mkPage('pages/register/index.js', H); reg.okSign = () => {};
  reg.onLoad({}); reg.onShow(); await flush(); await flush();
  nav.length = 0; shown.length = 0;
  reg.doLogin(); await flush(); await flush();
  ok(W().loggedOut === false && !!W().loginAt && shown.length === 0 && last() === 'reLaunch /pages/wxtask/index', '　关闸手动进登录页点「登录」：清残留标记、记 loginAt、进提货任务、不弹失败（' + last() + '）');

  // ④ 护栏：非闻喜库（库管）任何闸态都认退出——me 报退出、api / ai / settle 全拒、点退出记上、欢迎页落地页
  console.log('\n④ 护栏：库管的退出行为不变（六种闸态）');
  for (const m of MODES) {
    seed(m, false, true);
    const me = await callApi(m, 'me', null, KP), u = me.data && me.data.user;
    ok(!!u && u.role === 'keeper' && u.loggedOut === true, '　' + m.name + '：库管已退出，me 报退出');
    const t = await callApi(m, 'qTodo', null, KP);
    ok(!t.ok && t.msg === LO, '★ ' + m.name + '：库管已退出，api 拒「' + (t.msg || 'ok') + '」');
    if (ai) { const a = await callAi('plateCheck', { orderId: 'O1', truck: TRUCK }, KP); ok(!a.ok && a.msg === AI_OFF, '　' + m.name + '：ai 拒「' + (a.msg || 'ok') + '」'); }
    if (st) { const s = await callSt(KP); ok(!s.ok && s.msg === ST_OFF, '　' + m.name + '：settle 拒「' + (s.msg || 'ok') + '」'); }
    K().loggedOut = false; delete K().logoutAt;
    const lo = await callApi(m, 'logout', null, KP);
    ok(lo.ok && K().loggedOut === true && !!K().logoutAt, '　' + m.name + '：库管点「退出」服务端记上');
  }
  CUR = MODES[0]; WHO = KP; seed(CUR, false, true);
  const wk = await welcome();
  ok(last() === 'reLaunch /pages/browse/index' && /已退出/.test(wk.data.msg || ''), '★ 关闸 · 库管已退出：欢迎页判「已退出」→ 落地页（' + last() + '）');
  WHO = WX;

  // ⑤ 关闸 × 库里残留标记：写动作不因「退出」被拒；上传真写进去
  console.log('\n⑤ 关闸 × 残留退出标记：写动作不回「' + LO + '」，上传真写进去');
  const WRITES = [
    ['uploadWenxiBill', Object.assign({ id: 'O1', truck: TRUCK, pieces: [{ spec: 'Φ12×9000', pieces: 10 }] }, FILES)],
    ['applyRetake', { id: 'O1', truck: TRUCK, reason: '拍错车了' }],
    ['cancelRetake', { id: 'O1', truck: TRUCK }],
    ['reqVerifyOpen', { id: rid() }],
    ['addOrder', { mode: 'out', date: '2026-09-26', items: [] }],
    ['submitPlan', { rows: [] }],
    ['confirmCustStock', { id: 'cs_x' }]
  ];
  for (const m of [MODES[0], MODES[1]]) {
    for (const [a, d] of WRITES) {
      seed(m, true, false);
      const r = await callApi(m, a, Object.assign({ reqId: rid() }, d));
      ok(!(!r.ok && r.msg === LO), '　' + m.name + ' · ' + a + '：不回「已退出」（' + (r.ok ? 'ok' : r.msg) + '）');
    }
    seed(m, true, false);
    const up = await callApi(m, 'uploadWenxiBill', Object.assign({ reqId: rid(), id: 'O1', truck: TRUCK, pieces: [{ spec: 'Φ12×9000', pieces: 10 }] }, FILES));
    ok(up.ok && (S.orders[0].wenxiBills || []).length === 1, '★ ' + m.name + '：残留标记下上传一车真写进去（' + (up.msg || 'ok') + '）');
  }

  // ⑥ 闻喜库提货任务页冻结：四个文件一字不改
  console.log('\n⑥ wxtask 冻结');
  const PIN = {   // 09-26 仓库 HEAD（7b7b6bd 以来）的 sha256；审核批准的例外（如 60）改了它，由审核改这里
    'index.js':   '3298e539914228623ed09231a06e5cd63c78420e3712d1969fc43830eabb70e3',
    'index.json': '85d719623c599fe1d4e38cbee9ac7e745fbaa0e85304d936bf003dbc7cc3b48f',
    'index.wxml': '5795d56e87f4dd3f78bbb89a46eb4f65b7ae574c350c08da3bb721c285c280bb',
    'index.wxss': 'd6e9519bd9dd9d11598291dc7e81aec84295959fb9b0a9a8894aea81ebb24ae0'
  };
  const realMp = fs.realpathSync(MP), repo = path.dirname(realMp);
  // 2026-09-27 代码：干净快照（git archive）不是 git 工作区，比不了 HEAD——只在「根本不是工作区」时退回按基线 sha256 核；是工作区而 HEAD 里没有 / 不同照红
  let isRepo = true;
  try { cp.execFileSync('git', ['-C', repo, 'rev-parse', '--is-inside-work-tree'], { stdio: 'ignore' }); } catch (e) { isRepo = false; }
  for (const f of Object.keys(PIN)) {
    const buf = fs.readFileSync(path.join(realMp, 'pages/wxtask', f));
    // 2026-11-15 问1081-45-08（一类重钉，照 lab/_wx1017.js 先例）：问1017 两笔（b1a54d8ea、9361c6ecf）只在闻喜库任务列表和上传半屏各加「出货单位」几行；
    //   PIN 仍是 09-26 基线。精确白名单：①PIN 确实就是 b1a54d8ea^ 那一版的该文件；②整个 pages/wxtask 对 b1a54d8ea^ 的逐行差异恰好等于那两笔（_wx1017.only1017，多一行少一行、文件名集合不同都红）；
    //   ③当前文件与 9361c6ecf 那版逐字相同。三条都满足才算「基线逐字相同」，否则照旧按 PIN 判。
    const sha = x => crypto.createHash('sha256').update(x).digest('hex');
    const gshow = ref => { try { return cp.execFileSync('git', ['-C', repo, 'show', ref + ':miniprogram/pages/wxtask/' + f], { maxBuffer: 1 << 24 }); } catch (e) { return null; } };
    const pre = gshow('b1a54d8ea^'), post = gshow('9361c6ecf');
    const w1017 = !!pre && !!post && sha(pre) === PIN[f] && Buffer.compare(post, buf) === 0 && require('./_wx1017.js').only1017('b1a54d8ea^');
    ok(sha(buf) === PIN[f] || w1017, '　wxtask/' + f + '：与冻结基线逐字相同（或仅多问1017 两笔「出货单位」几行）');
    let head = null;
    try { head = cp.execFileSync('git', ['-C', repo, 'show', 'HEAD:miniprogram/pages/wxtask/' + f], { maxBuffer: 1 << 24 }); } catch (e) {}
    if (isRepo) ok(!!head && Buffer.compare(head, buf) === 0, '　wxtask/' + f + '：工作区与 git HEAD 无差异');
    else ok(crypto.createHash('sha256').update(buf).digest('hex') === PIN[f], '　wxtask/' + f + '：不是 git 工作区（干净快照），按冻结基线 sha256 核');
  }

  console.log('\n断言 ' + n + ' 条');
  console.log(bad ? ('❌ d324 有 ' + bad + ' 处不对') : '✅ d324 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
