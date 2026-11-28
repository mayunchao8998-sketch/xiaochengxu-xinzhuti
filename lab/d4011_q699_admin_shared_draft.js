// -*- coding: utf-8 -*-
// d4011 · 问699（问696 裁定）：运维（账号真实岗位 admin）草稿所有视角共用一格；其他岗位照旧按视角分格
//   ①admin 视角存→切 sales／boss／客户视角都读得到、只有一格  ②sales 视角存→切回 admin 读得到
//   ③代办中不读写运维本人那格（读空、存不进、不覆盖）  ④旧格兼容：只有分视角旧格时，admin→sales→其他视角 顺序找一份迁进合并格
//   ⑤非运维岗位（boss）仍按视角分格  ⑥24 小时清理／换账号清／退出清不变  ⑦反证：把 slotView 还原成 viewOf，①②④ 必须变红
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./mpload');
const SRC = path.join(__dirname, '..', 'miniprogram/utils/draft.js');
const U = require('../miniprogram/utils/user.js');
const R = require('../miniprogram/utils/role.js');
const P = require('../miniprogram/utils/proxy.js');
let D = require('../miniprogram/utils/draft.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ADMIN = { _openid: 'o-admin', companyKey: '山晋国贸', status: 'active', role: 'admin' };
const BOSS = { _openid: 'o-boss', companyKey: '山晋国贸', status: 'active', role: 'boss' };
const LI = { _openid: 'o-li', companyKey: '山晋国贸', status: 'active', role: 'sales', name: '李京' };
let WHO = ADMIN;
wx.cloud.callFunction = async o => ({ result: o.data.action === 'me' ? { ok: true, data: { user: WHO } } : { ok: true, data: {} } });
const slots = () => Object.keys(wx._store).filter(k => /^draft_plan_/.test(k)).sort();
const view = v => { R.setRole(v); R.setPreview(v !== 'admin' && v !== 'boss'); };
const hash = s => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0; return x.toString(36); };
const old = (v, who) => 'draft_plan_' + v + '_' + hash(D.ownerOf(who || ADMIN));
async function suite(label) {
  const r0 = bad;
  console.log('\n【' + label + '】');
  wx._store = {}; WHO = ADMIN; await U.fetchMe(true); view('admin');
  D.save('plan', { customerName: '运维填了一半' });
  view('sales');
  ok(D.load('plan') && D.load('plan').customerName === '运维填了一半', '① admin 存→切到业务经理视角：读得到');
  view('boss'); ok(D.load('plan') && D.load('plan').customerName === '运维填了一半', '① 切到领导视角：读得到');
  view('customer'); ok(D.load('plan') && D.load('plan').customerName === '运维填了一半', '① 切到客户视角：读得到');
  ok(slots().length === 1, '① 全程只有一格（' + slots().length + '）');
  wx._store = {}; view('sales');
  D.save('plan', { customerName: '业务经理视角填的' });
  view('admin');
  ok(D.load('plan') && D.load('plan').customerName === '业务经理视角填的', '② sales 视角存→切回 admin：读得到（原来「不见了」）');
  ok(slots().length === 1, '② 仍只一格');
  // ③ 代办
  wx._store = {}; view('admin'); D.save('plan', { customerName: '运维自己的' });
  P.enter({ uid: 'u-li', name: '李京', role: 'sales' });
  ok(D.load('plan') === null, '③ 代办中：读空（不把运维自己的草稿读出来）');
  D.save('plan', { customerName: '代办中乱写' });
  P.leave();
  ok(D.load('plan') && D.load('plan').customerName === '运维自己的', '③ 代办中存不进去、退出后运维那格没被覆盖');
  // ④ 旧格兼容
  wx._store = {}; view('admin');
  const put = (k, name) => { wx._store[k] = { t: Date.now(), d: { customerName: name } }; };
  put(old('sales'), '旧 sales 格'); put(old('boss'), '旧 boss 格');
  ok(D.load('plan') && D.load('plan').customerName === '旧 sales 格', '④ 无合并格：sales 旧格优先，迁进来');
  ok(!wx._store[old('sales')] && wx._store[old('admin')], '④ 迁移后旧 sales 格删、合并格（admin 格）在');
  wx._store = {}; view('admin'); put(old('boss'), '旧 boss 格'); put(old('customer'), '旧客户格');
  ok(D.load('plan') && D.load('plan').customerName === '旧 boss 格', '④ 无 sales 旧格：按其他视角（字母序）取一份');
  wx._store = {}; view('admin'); put(old('admin'), '旧 admin 格'); put(old('sales'), '旧 sales 格');
  ok(D.load('plan').customerName === '旧 admin 格' && wx._store[old('sales')], '④ 已有 admin 格：直接用，不动 sales 旧格');
  // ⑤ 非运维照旧分格
  wx._store = {}; WHO = BOSS; await U.fetchMe(true); view('boss'); D.save('plan', { customerName: 'boss 的' });
  view('sales'); ok(D.load('plan') === null, '⑤ 非运维（boss）切视角读不到，照旧按视角分格');
  view('boss'); ok(D.load('plan') && D.load('plan').customerName === 'boss 的', '⑤ 切回来读得到');
  // ⑥ 清理不变
  wx._store = {}; WHO = ADMIN; await U.fetchMe(true); view('admin'); D.save('plan', { customerName: 'x' });
  WHO = LI; await U.fetchMe(true); ok(slots().length === 0, '⑥ 换账号：运维草稿全删');
  WHO = ADMIN; await U.fetchMe(true); view('admin'); D.save('plan', { customerName: 'y' });
  D.purgeOthers(null); ok(slots().length === 0, '⑥ 退出登录：全删');
  view('admin'); D.purgeOthers(ADMIN); D.save('plan', { customerName: 'z' });
  const k = slots()[0], rec = wx._store[k]; rec.t = Date.now() - 25 * 3600 * 1000; wx._store[k] = rec;
  ok(D.load('plan') === null && !slots().length, '⑥ 超 24 小时：读时顺手删');
  return bad - r0;
}
(async () => {
  await suite('d4011 · 问699 运维草稿共用一格');
  // ⑦ 反证：①还原成按视角分格（并关掉旧格迁移，免得迁移把它遮住）→ 应有 ≥3 处变红；②只关掉旧格迁移 → ④ 应变红
  const src = fs.readFileSync(SRC, 'utf8');
  const A = "function slotView(me) { return isRealAdmin(me) ? 'admin' : viewOf(me); }", B = 'function migrateAdminSlot(key) {\n  try {';
  ok(src.indexOf(A) >= 0 && src.indexOf(B) >= 0, '⑦ 反证：源码里找得到 slotView 和 migrateAdminSlot');
  const off = t => t.replace(B, 'function migrateAdminSlot(key) {\n  if (true) return;\n  try {');
  const muts = [['还原成按视角分格', off(src.replace(A, 'function slotView(me) { return viewOf(me); }')), 3], ['关掉旧格迁移', off(src), 1]];
  for (const [name, text, need] of muts) {
    const tmp = path.join(__dirname, '..', 'miniprogram/utils/__draft_q699_mut.js');
    fs.writeFileSync(tmp, text);
    delete require.cache[require.resolve('../miniprogram/utils/draft.js')];
    delete require.cache[tmp];
    D = require(tmp);
    const before = bad; const realLog = console.log; console.log = () => {};
    let n; try { n = await suite('反证'); } finally { console.log = realLog; }
    bad = before;
    try { fs.unlinkSync(tmp); } catch (e) {}
    ok(n >= need, '⑦ 反证「' + name + '」：' + n + ' 处变红（≥' + need + ' 才算守得住）');
  }
  console.log(bad ? '\n❌ d4011 有 ' + bad + ' 处不对' : '\n✅ d4011 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack); process.exit(1); });
