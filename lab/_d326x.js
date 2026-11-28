// d3260～d3262 共用（问088 L381～L388 历史会话）：假库里的一组账号、假模型、调云函数、历史会话内页沙盒
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const llm = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'llm.js'));
const CO = '山西建投物资贸易有限公司';
let seq = 0;
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  // 问607-硬拦 370f9149d 起：没取成本不许报毛利，模型桩的答话不再带「毛利」这种无出处数，免得被程序固定句顶掉、答话彼此相同
  if (/当前用户岗位/.test(sys)) { seq++; const msg = { role: 'assistant', content: '第' + seq + '答：三级螺纹 25 在库 86.400 吨，单价 3,560.00 元。' }; return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } }; }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});
const U = (id, role, orgUnit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, company: CO, orgUnit }, extra || {});
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', '公司领导'), U('b2', 'boss', '国贸分公司'), U('a', 'admin', '公司领导'), U('s', 'sales', '国贸分公司'), U('s2', 'sales', '国贸分公司'),
    U('s3', 'sales', '华东分公司'), U('k', 'keeper', '国贸分公司'), U('g', 'guest', '', { company: '某客户公司' })];
  S.orders = []; S.plans = []; S.prices = []; S.millstock = []; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ai_sessions = [];
  seq = 0;
}
const caller = ai => (who, action, extra) => { as('o-' + who); return ai.main(Object.assign({ action }, extra || {})); };
// 历史会话内页沙盒：页面 require 的是 ../../../../utils/*，这里按文件名替成桩；aiText 用真的
function loadSess(stubs, srcFix) {
  const fs = require('fs');
  let src = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/hist/sess/index.js'), 'utf8');
  (srcFix || []).forEach(([a, b]) => { src = src.split(a).join(b); });
  let pg = null; const calls = { go: [], toast: [], ask: [] };
  const map = {
    'ai.js': { askFull: (a, d) => { calls.ask.push([a, d]); return Promise.resolve(stubs.ask ? stubs.ask(a, d) : { ok: false }); } },
    'role.js': { getRole: () => stubs.role || 'boss' }, 'go.js': { go: (...a) => calls.go.push(a) }, 'lite.js': { lite: () => !!stubs.lite },
    'aiText.js': require(path.join(__dirname, '..', 'miniprogram/pages/aiask/aiText.js')),
    'x1024_l6.js': require(path.join(__dirname, '..', 'miniprogram/pages/aiask/hist/sess/x1024_l6.js')),
    'x088c_back.js': require(path.join(__dirname, '..', 'miniprogram/pages/aiask/hist/x088c_back.js')),
    'x088c_jump.js': require(path.join(__dirname, '..', 'miniprogram/pages/aiask/hist/x088c_jump.js'))
  };
  const req = p => { const k = path.basename(p); if (map[k]) return map[k]; throw new Error('未备桩：' + p); };
  const wx = { showToast: o => calls.toast.push(o.title), getStorageSync: () => '', setStorageSync() {} };
  new Function('Page', 'wx', 'require', 'getApp', src)(o => { pg = o; }, wx, req, () => ({ globalData: {} }));
  pg.data = JSON.parse(JSON.stringify(pg.data || {}));
  pg.setData = (o, cb) => { Object.keys(o).forEach(k => { pg.data[k] = o[k]; }); if (cb) cb(); };
  return { pg, calls };
}
const tick = (ms) => new Promise(r => setTimeout(r, ms || 40));
// 反证跑法：换掉一处源码重载云函数，再跑同一套，必须变红
async function mutate(st, run, file, list, log) {
  for (const [nm, from, to] of list) {
    const before = st.bad, n0 = st.n; let ai2, thrown = false;
    const fs = require('fs'); const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    if (src.indexOf(from) < 0) { st.n++; st.bad++; log('  ❌ 反证锚点没找到：' + nm); continue; }
    const sub = /histx\.js$|history\.js$/.test(file);   // 云函数里 require 的子模块：换掉缓存里的那份再重载入口
    const abs = path.join(__dirname, '..', file), Module = require('module'), keep = require.cache[abs];
    try {
      if (sub) { const m = new Module(abs, null); m.filename = abs; m.paths = Module._nodeModulePaths(path.dirname(abs)); m._compile(src.split(from).join(to), abs); m.loaded = true; require.cache[abs] = m; ai2 = load('cloudfunctions/ai/index.js'); }
      else ai2 = load(file, { replace: [{ from, to }] });
    } catch (e) { thrown = true; }
    console.log = () => {};
    try { if (!thrown) await run(ai2, 'M:'); } catch (e) { st.bad++; }
    console.log = log;
    if (sub) { if (keep) require.cache[abs] = keep; else delete require.cache[abs]; }
    const red = st.bad > before; st.bad = before; st.n = n0 + 1;
    log((red || thrown ? '  ✅ ' : '  ❌ ') + '反证：' + nm + ' → 变红'); if (!(red || thrown)) st.bad++;
  }
}
module.exports = { load, S, as, reset, caller, loadSess, tick, mutate, CO };
