// d960 · 运维乙档四项前端（分包 pages/opsfix 五页 + 我的页入口）＋两处只读补充（qGoneSales、qMyRecentOps 回单据 id）
// 查：入口只给运维；五页都 guardPage(['admin'])；分包不进主包；调的动作名与服务端分发一致；前端不出现 openid；
//     最近操作的按钮只指向现有撤销入口（详情页 / 提货页），批量结算没单号不给按钮；修计划状态带 seenRev、没原因不提交；
//     qGoneSales 只运维、只回不在职业务经理、不带 openid；ROLE_TABS / utils/role.js / 闻喜库两页对 117d150 零差异
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const Module = require('module');
const { execSync } = require('child_process');
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// 把小程序页面 js 当普通模块跑：Page(cfg) 收下 cfg；utils 换成假桩
function loadPage(rel, stubs) {
  let cfg = null;
  global.Page = function (c) { cfg = c; };
  global.wx = { showToast() {}, getDeviceInfo() { return { benchmarkLevel: 30 }; } };
  const orig = Module._load;
  Module._load = function (req, parent, isMain) {
    const k = Object.keys(stubs).find(s => req.endsWith(s));
    if (k) return stubs[k];
    return orig.apply(this, arguments);
  };
  const f = path.join(MP, rel);
  delete require.cache[f];
  try { require(f); } finally { Module._load = orig; }
  return cfg;
}
function inst(cfg) {
  const p = Object.assign({}, cfg);
  p.data = JSON.parse(JSON.stringify(cfg.data || {}));
  p.setData = function (o) { Object.keys(o).forEach(k => {
    const m = k.match(/^(\w+)\[(\d+)\]\.(\w+)$/);
    if (m) this.data[m[1]][Number(m[2])][m[3]] = o[k]; else this.data[k] = o[k];
  }); };
  return p;
}
const tick = () => new Promise(r => setTimeout(r, 0));

(async function () {
  console.log('\n【d960】运维乙档四项前端');

  console.log('\n① 入口：只运维，设置半屏「修数据」四行 + 设置卡下「我的最近操作」');
  const mw = rd('pages/mine/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  const blk = (mw.match(/<block wx:if="\{\{isAdmin\}\}">\s*<view class="ssec">修数据<\/view>([\s\S]*?)<\/block>/) || [])[1] || '';
  ['plan:修计划状态', 'merge:客户名合并', 'transfer:转交归属', 'phone:手机号重新验证'].forEach(x => {
    const [p, t] = x.split(':');
    ok(new RegExp('data-p="' + p + '"><text>' + t + '</text><text class="sarr"><text class="zf"></text></text>').test(blk), '修数据「' + t + '」在运维块里、带 ›');
  });
  // 2026-10-10 Codex 0003 第 10 项（P118）：我的最近操作改给有能力的非闻喜岗位（canRecent），细节在 d1320
  ok(/<view class="srow" wx:if="\{\{canRecent\}\}" bindtap="goOps" data-p="recent">/.test(mw), '「我的最近操作」那一格 wx:if canRecent（10-06 方向三：与设置同一张面板的右格；10-10 不再只运维）');
  ok((mw.match(/bindtap="goOps"/g) || []).length === 5, 'goOps 入口一共 5 处，没有散在别处');
  const mj = rd('pages/mine/index.js');
  const goOps = (mj.match(/goOps\(e\) \{[\s\S]*?\n  \},/) || [''])[0];
  ok(/!this\.data\.isAdmin \|\| \['plan', 'merge', 'transfer', 'phone'\]/.test(goOps), 'goOps：修数据四页先判运维（recent 另按 canRecent，见 d1320）');
  // 跑 goOps：非运维不跳、运维跳分包页、设置开着先关
  const jumps = [];
  const mcfg = { data: { isAdmin: false, setOpen: true }, closeSettings() { this.data.setOpen = false; } };
  const goStub = { go: (how, url) => jumps.push(how + ' ' + url) };
  const fn = new Function('go', 'return {' + goOps.replace(/,$/, '') + '}')(goStub.go).goOps;
  const mi = inst(mcfg); mi.goOps = fn;
  mi.goOps({ currentTarget: { dataset: { p: 'plan' } } });
  ok(jumps.length === 0, '非运维点了不跳');
  mi.data.isAdmin = true;
  mi.goOps({ currentTarget: { dataset: { p: 'plan' } } });
  ok(jumps[0] === 'navigateTo /pages/opsfix/plan' && mi.data.setOpen === false, '运维：先关设置弹层再进 /pages/opsfix/plan');
  mi.goOps({ currentTarget: { dataset: { p: '../wxtask/index' } } });
  ok(jumps.length === 1, '页名不在五个里不跳');

  console.log('\n② 分包、守门、动作名、openid');
  const app = JSON.parse(rd('app.json'));
  const sub = (app.subpackages || []).find(s => s.root === 'pages/opsfix');
  ok(sub && ['plan', 'merge', 'transfer', 'recent', 'phone'].every(p => sub.pages.indexOf(p) >= 0), '分包 pages/opsfix 五页');
  ok(!(app.pages || []).some(p => /opsfix/.test(p)), '主包 pages 里没有 opsfix');
  const api = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  const used = {};
  ['plan', 'merge', 'transfer', 'recent', 'phone'].forEach(p => {
    const js = rd('pages/opsfix/' + p + '.js'), all = js + rd('pages/opsfix/' + p + '.wxml');
    ok(p === 'recent' ? /if \(!guardPage\(R\.ROLES\)\) return;/.test(js) : /if \(!guardPage\(\['admin'\]\)\) return;/.test(js), p + (p === 'recent' ? '：onLoad 先 guardPage(R.ROLES)（10-10 有能力的非闻喜岗位，d1320）' : '：onLoad 先 guardPage([\'admin\'])'));
    ok(!/openid/i.test(all), p + '：前端不出现 openid');
    (js.match(/(?:api\.call|submitFlow)\('(\w+)'/g) || []).forEach(m => { used[m.match(/'(\w+)'/)[1]] = 1; });
  });
  const need = ['qPlans', 'qPlanRepair', 'repairPlanState', 'qMergeCustName', 'mergeCustName', 'qGoneSales', 'qSalesNames', 'qTransferOwner', 'transferSalesOwner', 'qMyRecentOps', 'qPhoneManual', 'requirePhoneReverify'];
  ok(need.every(a => used[a]) && Object.keys(used).length === need.length, '调的动作正好这 ' + need.length + ' 个：' + Object.keys(used).join(','));
  ok(need.every(a => new RegExp("case '" + a + "':").test(api)), '每个动作服务端都有分发');

  console.log('\n③ 我的最近操作：按钮只指向现有撤销入口');
  const nav = [];
  const fakeApi = { call: () => Promise.resolve([   // 10-10：补上服务端每条都回的 undo 撤销路径（RECENT_KIND）
    { action: 'keeperConfirmBill', label: '确认实发', code: 'CK-FAKE-1', id: 'O1', at: Date.now(), open: true, undo: 'reviewRetake' },
    { action: 'applyRequest', label: '申请作废', code: 'CK-FAKE-2', id: 'O2', at: Date.now(), open: true, state: 'pending', undo: 'cancelRequest' },
    { action: 'applyRequest', label: '申请作废', code: 'CK-FAKE-3', id: 'O3', at: Date.now(), open: true, state: 'approved', undo: 'applyRequest:unvoid' },
    { action: 'settleSale', label: '销售结算', code: 'CK-FAKE-4', id: 'O4', at: Date.now() - 86400000 * 2, open: true, undo: 'unsettleSale' },
    { action: 'settleItem', label: '采购结算', code: 'CG-FAKE-5', id: 'O5', at: Date.now(), open: true, undo: 'applyRequest:unsettle' },
    { action: 'reviewRequest', label: '批准作废', code: 'CK-FAKE-6', id: 'O6', at: Date.now(), open: false, undo: 'applyRequest:unvoid' },
    { action: 'settleSaleBatch', label: '批量销售结算', code: '', id: '', at: Date.now(), open: true, undo: 'unsettleSale' },
    { action: 'settleSale', label: '销售结算', code: 'CK-FAKE-8', id: '', at: Date.now(), open: true, undo: 'unsettleSale' }
  ]), alert() {} };
  const rc = loadPage('pages/opsfix/recent.js', { 'utils/api.js': fakeApi, 'utils/go.js': { go: (how, url) => nav.push(how + ' ' + url) }, 'utils/role.js': { guardPage: () => true, getRole: () => 'admin' } });   // 10-10：按钮按本岗能不能走服务端给的撤销路径（d1320），这里是运维
  const r = inst(rc); r.onLoad(); r.onShow(); await tick(); await tick();
  const L = r.data.list;
  const want = [['可撤销', '撤销确认'], ['等领导批', '撤回申请'], ['已批准', '申请恢复作废'], ['可撤销', '撤销销售结算'], ['可撤销', '申请撤销结算'], ['已不能撤', ''], ['可撤销', ''], ['可撤销', '']];
  ok(L.length === 8 && want.every((w, i) => L[i].tag === w[0] && L[i].btn === w[1]), '小标 / 按钮逐条对：' + L.map(x => x.tag + '/' + (x.btn || '-')).join('，'));
  ok(/^今天 \d\d:\d\d$/.test(L[0].when) && /^\d\d-\d\d \d\d:\d\d$/.test(L[3].when), '时间：今天 HH:mm / MM-DD HH:mm');
  r.undo({ currentTarget: { dataset: { i: 0 } } });
  r.undo({ currentTarget: { dataset: { i: 3 } } });
  r.undo({ currentTarget: { dataset: { i: 6 } } });
  r.undo({ currentTarget: { dataset: { i: 7 } } });
  ok(nav[0] === 'navigateTo /pages/pickup-tool/index?oid=O1&from=opsfix', '确认实发 → 提货页那张卡的「撤销确认」');
  // 2026-10-05 wint 终版合并 第一类（期望值过时）：C13-2 进详情带 from（d259，同上一行提货页带 from=opsfix），opsfix/recent.js 已补 &from=opsfix（4e4794cb）
  ok(nav[1] === 'navigateTo /pages/detail/index?id=O4&from=opsfix', '其余 → 详情页现有撤销按钮');
  ok(nav.length === 2, '批量结算、旧记录缺单据 id：不给按钮，点不出去');

  console.log('\n④ 修计划状态：去向不许前端选、原因必填、带 seenRev');
  const sent = [];
  const pl = loadPage('pages/opsfix/plan.js', {
    'utils/api.js': { call: (a, d) => a === 'qPlans' ? Promise.resolve(d.status === 'approved'
      ? [{ _id: 'P1', schemeCode: 'P-FAKE-1', status: 'approved', issuing: true, rows: [], totalWeight: 3 }, { _id: 'P2', schemeCode: 'P-FAKE-2', status: 'approved', orderId: 'O9', rows: [] }, { _id: 'P3', schemeCode: 'P-FAKE-3', status: 'approved', rows: [] }]
      : []) : Promise.resolve({ planId: 'P1', code: 'P-FAKE-1', how: 'clearIssuing', to: 'approved', why: '', rev: 7 }), alert() {} },
    'utils/submitFlow.js': { submitFlow: (a, d) => { sent.push([a, d]); return Promise.resolve({}); } },
    'utils/role.js': { guardPage: () => true }, 'utils/specs.js': { specShort: s => s }, 'utils/stview.js': { short: () => '已批准' } });
  const p = inst(pl); p.onLoad(); await tick(); await tick();
  ok(p.data.list.map(x => x.code).join(',') === 'P-FAKE-1,P-FAKE-3' && p.data.list[0].tag === '已锁', '列表只列卡住的（出单中没单 / 已批准没单）；10-10 F1 照定稿：出单中没单号标「已锁」（d1642）');
  p.pick({ currentTarget: { dataset: { i: 0 } } }); await tick();
  ok(p.data.open && p.data.go && p.data.go.t === '清掉出单中标记' && p.data.go.tag === '状态不变', '半屏只显示服务端算的唯一去向');
  p.confirm();
  ok(sent.length === 0 && p.data.rerr === '写一句原因', '没写原因不提交：写一句原因');
  p.onReason({ detail: { value: 'FAKE_原因' } }); p.confirm(); await tick();
  ok(sent.length === 1 && sent[0][0] === 'repairPlanState' && sent[0][1].seenRev === 7 && sent[0][1].planId === 'P1', '提交带 planId、原因、seenRev');
  ok(p.data.list[0].done === true && p.data.open === false, '修好：卡下出「已修复，留痕已记」');

  console.log('\n⑤ 服务端 qGoneSales：只运维、只回不在职业务经理、不带 openid；qMyRecentOps 回单据 id');
  const sv = load('cloudfunctions/api/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'a', _openid: 'o-FAKEadmin', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
    { _id: 'b', _openid: 'o-FAKEboss', name: 'FAKE_领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's1', _openid: 'o-FAKEs1', name: 'FAKE_甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: 'FAKE_一分' },
    { _id: 's2', _openid: 'o-FAKEs2', name: 'FAKE_乙', role: 'sales', status: 'retired', orgUnit: 'FAKE_一分' },
    { _id: 's3', _openid: 'o-FAKEs3', name: 'FAKE_丙', role: 'sales', status: 'removed', orgUnit: '' },
    { _id: 's4', _openid: 'o-FAKEs4', name: 'FAKE_丁', role: 'sales', status: 'pending' },
    { _id: 'k2', _openid: 'o-FAKEk2', name: 'FAKE_戊', role: 'keeper', status: 'retired' }
  ];
  S.orders = [{ _id: 'O1', code: 'CK-FAKE-1', mode: 'out', wbConfirmed: true }];
  S.requests = []; S.plans = []; S.counters = []; S.oplogs = []; S.prices = [];
  S.reqResults = [{ _id: 'R1', openid: 'o-FAKEadmin', action: 'keeperConfirmBill', obj: 'O1', code: 'ok', at: new Date(), atMs: Date.now(), dv: 2 }];
  as('o-FAKEboss'); let g = await sv.main({ action: 'qGoneSales' });
  ok(!g.ok, '领导调不到：' + g.msg);
  as('o-FAKEs1'); g = await sv.main({ action: 'qGoneSales' });
  ok(!g.ok, '业务经理调不到');
  as('o-FAKEadmin'); g = await sv.main({ action: 'qGoneSales' });
  ok(g.ok && g.data.map(x => x.uid).sort().join(',') === 's2,s3', '运维：只回离职 / 移除的业务经理：' + JSON.stringify(g.data));
  ok(g.ok && g.data.find(x => x.uid === 's2').who === 'FAKE_一分 · FAKE_乙', '称呼走 whoLabel「单位 · 姓名」');
  ok(g.ok && !JSON.stringify(g.data).includes('o-FAKE'), '回包没有 openid');
  g = await sv.main({ action: 'qMyRecentOps' });
  ok(g.ok && g.data[0] && g.data[0].id === 'O1' && !JSON.stringify(g.data).includes('o-FAKE'), 'qMyRecentOps 回单据 id、仍不带 openid');

  console.log('\n⑥ 冻结：闻喜库两页对 117d150 零差异；ROLE_TABS / utils/role.js 本批零改动');
  // 问1081-14（审核退回改）：问1017「出货单位」一行用户本人准了（台账 11-14「通过」），wxtask 基线可挪，但不放宽：
  //   117d150..HEAD 之间动过 wxtask 的提交只许 b1a54d8ea、9361c6ecf 两个；与 117d150 比，差异文件只许 index.js／index.wxml／index.wxss，共 10 行（4＋2＋4），全是新增；millstock 仍对 117d150 零差异
  const wl = execSync('git log --format=%h 117d150..HEAD -- miniprogram/pages/wxtask', { cwd: ROOT }).toString().trim().split('\n').filter(Boolean).sort();
  ok(wl.length === 2 && wl.every(h => ['b1a54d8ea', '9361c6ecf'].some(f => f.indexOf(h) === 0)) && wl[0] !== wl[1], 'wxtask 在 117d150 之后只有 b1a54d8ea、9361c6ecf 两个提交（实得：' + wl.join('、') + '）');
  const ns = execSync('git diff 117d150 --numstat -- miniprogram/pages/wxtask', { cwd: ROOT }).toString().trim().split('\n').filter(Boolean).map(l => l.split('\t'));
  ok(ns.map(r => r[2].replace('miniprogram/pages/wxtask/', '')).sort().join() === 'index.js,index.wxml,index.wxss', 'wxtask 差异文件只有 index.js、index.wxml、index.wxss（实得 ' + ns.length + ' 个）');
  ok(ns.reduce((a, r) => a + Number(r[0]) + Number(r[1]), 0) === 10 && ns.every(r => r[1] === '0'), 'wxtask 差异共 10 行且全是新增');
  const df = execSync('git diff 117d150 --stat -- miniprogram/pages/millstock', { cwd: ROOT }).toString().trim();
  ok(df === '', '闻喜库 millstock 对 117d150 零差异');
  // role.js 在 117d150 之后已有 1a06e94（custstock→unitstock）改过，本批对接手基点（乙档服务端提交的上一个）比
  const base = execSync('git log --format=%H --grep=乙档四项服务端 -1', { cwd: ROOT }).toString().trim();
  // 2026-10-05 wint 终版合并（用户放行）：只判本批交付区间 base^..TIP（wyf 交付止于 c919ab85）；之后已放行的库管 5 收 4 不算本批，当前文件冻结由 d869 判。D960_TIP 可换（反证用）
  const TIP = process.env.D960_TIP || 'c919ab85';
  const dr = execSync('git diff ' + base + '^ ' + TIP + ' -- miniprogram/utils/role.js', { cwd: ROOT }).toString().trim();
  ok(base && dr === '', 'utils/role.js（含 ROLE_TABS）本批（' + TIP + ' 止）零改动');

  console.log(bad ? '\n【d960】❌ ' + bad + ' 处不对' : '\n【d960】✅ 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
