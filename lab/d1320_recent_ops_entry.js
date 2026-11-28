// d1320 · Codex 0003 第二节第 10 项（P118）：「我的最近操作」入口按「有本人记录和能力的非闻喜岗位」开放。
// 查：①前端能力表与服务端 RECENT_KIND 各动作、各撤销路径的岗位闸逐条对得上（解析 api/index.js 函数开头那一行，不另抄一份口径）；
//     ②我的页入口不再只 isAdmin：库管／物采／业务经理／领导／运维出，客户、闻喜库不出（能力为空不出）；goOps 只对 recent 放宽，修数据四页仍只运维；
//     ③最近操作页守门跟入口同一份岗位；按钮只在本岗位能走服务端给的原撤销路径时给（业务经理的销售结算要领导撤、领导批准的作废要业务岗申请恢复——不给按钮），不新增直接撤销；
//     ④服务端 actQMyRecentOps 仍只认本人＋在职，没有被放宽或收紧；闻喜库页零改动由 d869 另验。
// 跑法：node lab/d1320_recent_ops_entry.js
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const API = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
const ROLES = ['keeper', 'purchase', 'sales', 'boss', 'admin', 'guest', 'wenxi'];
// 服务端：取某个 act 函数开头 12 行，按岗位闸判出哪些岗能过
function gateOf(fn) {
  const i = API.indexOf('async function ' + fn + '(');
  if (i < 0) return null;
  const head = API.slice(i, i + 1600).split('\n').slice(0, 12).join('\n');
  const pass = {};
  ROLES.forEach(r => {
    let p = true;
    if (/if \(!isBoss\(me\)/.test(head)) p = p && (r === 'boss' || r === 'admin');
    if (/if \(!isSales\(me\)\)/.test(head)) p = p && (r === 'sales' || r === 'admin');
    if (/if \(!isPurchase\(me\)\)/.test(head)) p = p && (r === 'purchase' || r === 'admin');
    if (/if \(!\(me\.role === 'keeper' \|\| me\.role === 'admin'\)\)/.test(head)) p = p && (r === 'keeper' || r === 'admin');
    const m = head.match(/if \(\[([^\]]+)\]\.indexOf\(me\.role\) < 0\)/);
    if (m) p = p && m[1].indexOf("'" + r + "'") >= 0;
    pass[r] = p;
  });
  return pass;
}
const ACT = { keeperConfirmBill: 'actKeeperConfirmBill', settleSale: 'actSettleSale', settleSaleBatch: 'actSettleSaleBatch', settleItem: 'actSettleItem', reviewRequest: 'actReviewRequest', applyRequest: 'actApplyRequest' };
const UNDO = { reviewRetake: 'actReviewRetake', unsettleSale: 'actUnsettleSale', 'applyRequest:unsettle': 'actApplyRequest', 'applyRequest:unvoid': 'actApplyRequest', cancelRequest: 'actApplyRequest' };   // 撤回申请：申请只能本人撤回，发起申请的岗就是能撤回的岗

console.log('【d1320】我的最近操作：有本人记录和能力的非闻喜岗位开放（Codex 0003 第 10 项）');
let R = null;
try { R = require(path.join(MP, 'utils/recentOps.js')); } catch (e) { R = null; }
ok(!!R && typeof R.entryOk === 'function' && typeof R.undoOk === 'function', 'utils/recentOps.js 有 entryOk／undoOk');
R = R || { entryOk: () => false, undoOk: () => false, ROLES: [] };

console.log('\n① 能力表对服务端岗位闸');
const kinds = (API.match(/const RECENT_KIND = \{([\s\S]*?)\n\};/) || [])[1] || '';
const kindKeys = (kinds.match(/^\s+(\w+):/mg) || []).map(s => s.trim().slice(0, -1));
ok(kindKeys.join(',') === Object.keys(ACT).join(','), '服务端 RECENT_KIND 仍是这六类：' + kindKeys.join(','));
const can = {};
ROLES.forEach(r => { can[r] = Object.keys(ACT).some(a => (gateOf(ACT[a]) || {})[r]); });
ROLES.forEach(r => ok(R.entryOk(r) === (can[r] && r !== 'wenxi'), r + '：服务端' + (can[r] ? '能' : '不能') + '做出记录 → 入口' + (R.entryOk(r) ? '出' : '不出')));
const undoKeys = (kinds.match(/undo: '([^']+)'/g) || []).map(s => s.slice(7, -1)).concat(['cancelRequest', 'applyRequest:unvoid']);
ROLES.forEach(r => {
  const want = {}, got = {};
  Object.keys(UNDO).forEach(u => { want[u] = !!(gateOf(UNDO[u]) || {})[r] && r !== 'wenxi'; got[u] = !!R.undoOk(r, u); });
  ok(JSON.stringify(want) === JSON.stringify(got), r + '：各撤销路径能不能走与服务端一致 ' + Object.keys(got).filter(k => got[k]).join('/'));
});
ok(undoKeys.every(u => UNDO[u]), '服务端给的撤销路径都在表里：' + Array.from(new Set(undoKeys)).join(','));
ok(!R.undoOk('sales', 'unknownPath') && !R.undoOk('admin', '') && !R.undoOk('admin', undefined), '不认识的路径一律不给按钮');

console.log('\n② 我的页入口');
const W = rd('pages/mine/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
// 问596：旧判据“底部设置面板 .mrow 行 wx:if canRecent”→ 新判据“设置半屏里 .srow 行 wx:if canRecent，且整页不再有 .mrow 版”。
// 不算放宽：显隐条件 canRecent（不再只 isAdmin）一字没变，只换承载节点；新增“不得有两处入口”（防面板回流）。
{ const sh = W.slice(W.indexOf('title="设置"'));
  ok(/<view class="srow" wx:if="\{\{canRecent\}\}" bindtap="goOps" data-p="recent">/.test(sh) && !/<view class="mrow"[^>]*data-p="recent"/.test(W) && (W.match(/data-p="recent"/g) || []).length === 1, '「我的最近操作」那一行在设置半屏里，wx:if canRecent（不再只 isAdmin），整页只此一处'); }
const J = rd('pages/mine/index.js');
const flagsSrc = (J.match(/function roleFlags\(role, me\) \{[\s\S]*?\n\}/) || [''])[0];
let roleFlags = null;
try { roleFlags = new Function('isPurchase', 'isSales', 'EXT_CONSIGN_OPEN', 'require', 'return ' + flagsSrc)(r => r === 'purchase' || r === 'admin', r => r === 'sales' || r === 'admin', false, m => /permtable/.test(m) ? { fundSeeOk: () => false, fundViewOk: () => false, entryOk: () => false } : /recentOps/.test(m) ? R : /mineTools/.test(m) ? require(path.join(MP, 'utils/mineTools.js')) : /orgunits/.test(m) ? require(path.join(MP, 'utils/orgunits.js')) : {}); } /* 问597 入口：roleFlags 新增 canCustBook 读 orgunits.unitPayTerm，桩补真模块（只更准） */ catch (e) { roleFlags = null; }
ok(!!roleFlags, 'roleFlags 能单独跑');
ROLES.forEach(r => { const f = roleFlags ? roleFlags(r, {}) : {}; ok(!!f.canRecent === R.entryOk(r) && (r === 'wenxi' || r === 'guest' ? !f.canRecent : !!f.canRecent), r + '：canRecent=' + !!f.canRecent); });
const goOps = (J.match(/goOps\(e\) \{[\s\S]*?\n  \},/) || [''])[0];
const jumps = [];
let fn = null;
try { fn = new Function('go', 'return {' + goOps.replace(/,$/, '') + '}')((h, u) => jumps.push(u)).goOps; } catch (e) { fn = null; }
const pg = (d) => ({ data: d, closeSettings() { this.data.setOpen = false; } });
if (fn) {
  const k = pg({ isAdmin: false, canRecent: true, setOpen: true }); k.goOps = fn;
  k.goOps({ currentTarget: { dataset: { p: 'recent' } } });
  ok(jumps[0] === '/pages/opsfix/recent' && k.data.setOpen === false, '库管（canRecent）：进我的最近操作');
  k.goOps({ currentTarget: { dataset: { p: 'plan' } } });
  ok(jumps.length === 1, '库管：修计划状态仍不能进（修数据四页只运维）');
  const g = pg({ isAdmin: false, canRecent: false }); g.goOps = fn; g.goOps({ currentTarget: { dataset: { p: 'recent' } } });
  ok(jumps.length === 1, '客户（canRecent 假）：不跳');
  const a = pg({ isAdmin: true, canRecent: true }); a.goOps = fn; a.goOps({ currentTarget: { dataset: { p: 'merge' } } });
  ok(jumps[1] === '/pages/opsfix/merge', '运维：修数据照旧');
} else ok(false, 'goOps 能单独跑');

console.log('\n③ 最近操作页：守门同一份岗位、按钮只给能走原路径的');
const RJ = rd('pages/opsfix/recent.js');
ok(/guardPage\(R\.ROLES\)/.test(RJ) && !/guardPage\(\['admin'\]\)/.test(RJ), '页里 guardPage 用 recentOps.ROLES，不再只 admin');
ok(R.ROLES.slice().sort().join() === ROLES.filter(r => R.entryOk(r)).sort().join(), 'ROLES 与 entryOk 一致：' + R.ROLES.join(','));
function runPage(role, list) {
  let cfg = null; const nav = [];
  global.Page = c => { cfg = c; };
  global.wx = { showToast() {}, getDeviceInfo() { return {}; } };
  const orig = Module._load;
  const stubs = { 'utils/api.js': { call: () => Promise.resolve(list) }, 'utils/go.js': { go: (h, u) => nav.push(u) }, 'utils/role.js': { guardPage: () => true, getRole: () => role }, 'unitStock.js': { lite: () => false } };
  Module._load = function (req) { const k = Object.keys(stubs).find(s => req.endsWith(s)); return k ? stubs[k] : orig.apply(this, arguments); };
  const f = path.join(MP, 'pages/opsfix/recent.js'); delete require.cache[f]; delete require.cache[path.join(MP, 'utils/recentOps.js')];
  try { require(f); } finally { Module._load = orig; }
  const p = Object.assign({}, cfg, { data: JSON.parse(JSON.stringify(cfg.data)), setData(o) { Object.assign(this.data, o); } });
  return { p, nav };
}
const now = Date.now();
const L = [
  { action: 'keeperConfirmBill', label: '确认实发', code: 'CK-FAKE-1', id: 'O1', at: now, open: true, undo: 'reviewRetake' },
  { action: 'settleSale', label: '销售结算', code: 'CK-FAKE-2', id: 'O2', at: now, open: true, undo: 'unsettleSale' },
  { action: 'settleItem', label: '采购结算', code: 'CG-FAKE-3', id: 'O3', at: now, open: true, undo: 'applyRequest:unsettle' },
  { action: 'reviewRequest', label: '批准作废', code: 'CK-FAKE-4', id: 'O4', at: now, open: true, undo: 'applyRequest:unvoid' },
  { action: 'applyRequest', label: '申请作废', code: 'CK-FAKE-5', id: 'O5', at: now, open: true, state: 'pending', undo: 'cancelRequest' }
];
const tick = () => new Promise(r => setTimeout(r, 0));
(async () => {
  const btnsOf = async role => { const { p } = runPage(role, L); p.onLoad(); p.onShow(); await tick(); await tick(); return p.data.list.map(x => x.btn || '-').join('/'); };
  ok(await btnsOf('admin') === '撤销确认/撤销销售结算/申请撤销结算/申请恢复作废/撤回申请', '运维：五条都给（原来就这样）');
  ok(await btnsOf('sales') === '-/-/申请撤销结算/申请恢复作废/撤回申请', '业务经理：销售结算要领导撤，不给「撤销销售结算」；申请类照旧');
  ok(await btnsOf('boss') === '-/撤销销售结算/-/-/-', '领导：只给领导能走的撤销销售结算；申请恢复作废、撤回申请领导走不了，不给');
  ok(await btnsOf('keeper') === '撤销确认/-/申请撤销结算/申请恢复作废/撤回申请', '库管：撤销确认＋申请类');
  { const { p } = runPage('sales', L); p.onLoad(); p.onShow(); await tick(); await tick(); ok(p.data.list[1].tag === '可撤销', '没按钮的那条状态小标照服务端 open 显示，不改口径'); }

  console.log('\n④ 服务端 actQMyRecentOps 没动口径');
  const fnSrc = (API.match(/async function actQMyRecentOps\(me\) \{[\s\S]*?\n\}/) || [''])[0];
  ok(/if \(!isActive\(me\)\) return fail\(NOPE_MSG\);/.test(fnSrc) && /const ids = idsOf\(me\);/.test(fnSrc) && /openid: _\.in\(ids\)/.test(fnSrc) && /_openid: _\.in\(ids\)/.test(fnSrc), '仍只认在职＋本人账号（openid 在本人 ids 里）');
  ok(!/me\.role/.test(fnSrc), '没有按岗位放宽或收紧');
  console.log(bad ? '\n❌ d1320 有 ' + bad + ' 项不过' : '\n✅ d1320 全部通过');
  process.exit(bad ? 1 : 0);
})();
