// d528 · 山晋智能体建议·六岗入口（22 §4／§7.5，预览 22-AI贸易六岗入口）：计数口径、入口行组件、五个宿主页接线、我的页宫格与红点。10-04 待办 T07
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
console.log('【d528】六岗入口');
const reg = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
const tick = () => new Promise(r => setImmediate(r));
let storedRole = '';
global.wx = { getDeviceInfo: () => ({ benchmarkLevel: 50 }), getStorageSync: k => (k === 'user_role' ? storedRole : '') };   // 10-04：入口行读存储原值

(async () => {
  console.log('\n① 计数：只读 tradeConfig＋tradeList.counts.mine，读不到不回 0');
  let cfg = null, lst = null, asks = [], slow = 0;
  reg('utils/aiTrade.js', { read: (a, d) => { if (a === 'tradeConfig') return Promise.resolve(cfg); asks.push(d); const v = lst, w = slow; slow = 0; return w ? new Promise(res => setTimeout(() => res(v), w)) : Promise.resolve(v); } });
  const C = require(path.join(MP, 'utils/aiTradeCount.js'));
  const good = (role, n) => { cfg = { ok: true, data: { role, scopeLabel: '本公司' } }; lst = { ok: true, data: { counts: { mine: n } } }; };
  good('boss', 3); let r = await C.mineCount(false);
  ok(r.state === 'ok' && r.n === 3 && r.label === '待我决定', '领导：3 待我决定');
  good('keeper', 2); asks = []; r = await C.mineCount(false);
  ok(r.label === '核对数量' && !/待核/.test(r.label), '库管首签叫「核对数量」（问1166 不出「待核」、问1305-21 改名；入口胶囊不分类型，见 d1420）（问1305-147）');
  asks = []; r = await C.mineCount(true);
  ok(!('type' in asks[0]), '我的页红点不分类型（任何待办都点）');
  good('guest', 0); r = await C.mineCount(false);
  ok(r.state === 'ok' && r.n === 0, '没有待办＝0 是真的 0');
  lst = { ok: false, code: 'LIST_READ_FAILED' }; r = await C.mineCount(false);
  ok(r.state === 'fail' && !('n' in r), '读失败：fail，不带数字');
  lst = { ok: true, data: { counts: {} } }; r = await C.mineCount(false);
  ok(r.state === 'fail', '后端没给 counts.mine：fail，不当 0');
  cfg = { ok: false, code: 'AI_TRADE_OFF' }; r = await C.mineCount(false);
  ok(r.state === 'off', '开关关着：off');
  cfg = { ok: false, code: 'NET' }; r = await C.mineCount(false);
  ok(r.state === 'fail', '网络不通：fail 不是 off');

  console.log('\n② 入口行组件');
  let def = null; global.Component = d => { def = d; };
  let localRole = ''; reg('utils/role.js', { getRole: () => localRole });   // 10-04 审核返修：宿主岗位取本地岗位
  delete require.cache[require.resolve(path.join(MP, 'components/ai-entry/index.js'))];
  require(path.join(MP, 'components/ai-entry/index.js'));
  const mk = forRole => { const o = Object.assign({}, def.methods, { data: JSON.parse(JSON.stringify(def.data)), properties: { for: forRole }, setData(x) { Object.assign(this.data, x); } }); return o; };
  const run = async (forRole, c, l, local) => { cfg = c; lst = l; localRole = local === undefined ? forRole : local; storedRole = localRole; const o = mk(forRole); await o.refresh(); return o.data; };
  let d = await run('boss', { ok: true, data: { role: 'boss', scopeLabel: '公司范围' } }, { ok: true, data: { counts: { mine: 5 } } });
  ok(d.show && d.cap === '5 条建议' && d.scope === '公司范围', '领导：公司范围＋「5 条建议」');
  d = await run('sales', { ok: true, data: { role: 'sales', scopeLabel: '我的客户' } }, { ok: true, data: { counts: { mine: 2 } } });
  ok(d.cap === '2 条建议' && d.scope === '我的客户', '业务经理：我的客户＋「2 条建议」');
  d = await run('purchase', { ok: true, data: { role: 'purchase', scopeLabel: '采购' } }, { ok: true, data: { counts: { mine: 1 } } });
  ok(d.cap === '1 条建议' && d.scope === '采购', '物采：采购＋「1 条建议」');
  d = await run('keeper', { ok: true, data: { role: 'keeper', scopeLabel: '库房' } }, { ok: true, data: { counts: { mine: 4 } } });
  ok(d.cap === '4 条建议' && d.scope === '库房', '库管：库房＋「4 条建议」');
  d = await run('guest', { ok: true, data: { role: 'guest', scopeLabel: '本公司' } }, { ok: true, data: { counts: { mine: 1 } } });
  ok(d.cap === '1 条建议' && d.scope === '本公司', '客户：本公司＋「1 条建议」');
  d = await run('boss', { ok: true, data: { role: 'boss', scopeLabel: '公司范围' } }, { ok: true, data: { counts: { mine: 0 } } });
  ok(d.show && d.cap === '', '0 个待办：入口在、胶囊不出');
  d = await run('boss', { ok: true, data: { role: 'boss', scopeLabel: '公司范围' } }, { ok: false, code: 'LIST_READ_FAILED' });
  ok(d.show && d.cap === '', '读失败：入口在、胶囊不出（不是 0 也不是暂无）');
  d = await run('keeper', { ok: false, code: 'NETWORK_FAIL' }, null, 'boss');
  ok(!d.show, '反证：读不到且宿主岗位（领导）不是库管槽：不出「库房」入口');
  d = await run('keeper', { ok: false, code: 'NETWORK_FAIL' }, null);
  ok(d.show && d.cap === '' && d.scope === '', '读不到但本地岗位＝库管：入口留着、不出数字、范围不写死（10-10 P044①）');
  d = await run('keeper', { ok: false, code: 'NETWORK_FAIL' }, null, '');
  ok(!d.show, '反证：读不到且本地没存岗位（getRole 会默认回库管）：按关着，整行不出');
  for (const code of ['WENXI_DENIED', 'PROFILE_INCOMPLETE', 'PHONE_UNVERIFIED', 'LOGGED_OUT', 'GUEST_COMPANY_INVALID', 'ROLE_INVALID']) {
    d = await run('keeper', { ok: false, code }, null);
    ok(!d.show, '反证：' + code + ' 按关着处理，整行不出（哪怕本地岗位对得上）');
  }
  d = await run('boss', { ok: true, data: { role: 'boss', scopeLabel: '公司范围' } }, { ok: false, code: 'WENXI_DENIED' });
  ok(!d.show, '反证：列表接口回 WENXI_DENIED 也不出');
  { const o3 = mk('boss'); localRole = storedRole = 'boss'; cfg = { ok: true, data: { role: 'boss' } }; lst = { ok: true, data: { counts: { mine: 3 } } }; await o3.refresh();
    localRole = storedRole = 'sales'; slow = 30; const pp = o3.refresh(); ok(o3.data.cap === '' && o3.data.show === false, '换身份：旧数字和入口在新请求回来前就清掉'); await pp; }
  d = await run('boss', { ok: false, code: 'AI_TRADE_OFF' }, null);
  ok(!d.show, '关着：整行不出');
  d = await run('sales', { ok: true, data: { role: 'admin' } }, { ok: true, data: { counts: { mine: 9 } } });
  ok(!d.show, '运维预览业务经理页：不出别人的入口');
  d = await run('boss', { ok: true, data: { role: 'boss', scopeLabel: '公司范围' } }, { ok: true, data: { counts: { mine: 3 } } });
  const o2 = mk('boss'); cfg = { ok: true, data: { role: 'boss' } }; lst = { ok: true, data: { counts: { mine: 3 } } };
  slow = 30; const p1 = o2.refresh(); await tick(); await tick(); lst = { ok: true, data: { counts: { mine: 7 } } }; const p2 = o2.refresh(); await p1; await p2;
  ok(o2.data.cap === '7 条建议', '连刷两次、前一次回得慢：以后一次为准');

  console.log('\n③ 接线（静态）');
  const hosts = { 'pages/report/index': 'boss,admin', 'pages/salesplan/index': 'sales,admin', 'pages/settle/index': 'purchase,admin', 'pages/planexport/index': 'keeper,admin', 'pages/myplan/index': 'guest,admin' };
  Object.keys(hosts).forEach(h => {
    const w = rd(h + '.wxml'), j = rd(h + '.json');
    ok(w.indexOf('<ai-entry for="' + hosts[h] + '" />') > 0 && /"ai-entry": "\/components\/ai-entry\/index"/.test(j), h + '：顶部入口 for=' + hosts[h]);
    ok(w.indexOf('<ai-entry') < w.indexOf('class="seg"') || h !== 'pages/report/index', h + '：在页签之前');
  });
  const mw = rd('pages/mine/index.wxml'), mj = rd('pages/mine/index.js');
  ok(!/经营建议/.test(mw), '我的页：旧「经营建议」行已换名');
  ok(/wx:if="\{\{canAiTrade \|\| isAdmin\}\}" bindtap="goAiTrade"[^>]*>.*\{\{aiHead\}\}<\/text>\{\{aiTail\}\}/.test(mw), "我的页：工具格（名称绑 aiHead＋aiTail，问1093-14「山晋」彩色字）");
  // 问117：建议设置收进「AI 与提醒设置」二级页，可见仍是 canAiSet || isAdmin
  ok(/wx:if="\{\{r\.set\}\}" bindtap="goAiSet"[^>]*>.*建议设置/.test(rd('pages/aimem/toolset.wxml')) && /set: !!\(f\.canAiSet \|\| f\.isAdmin\)/.test(rd('utils/mineTools.js')) && /wx:if="\{\{canAiSet \|\| isAdmin[^"]*\}\}" bindtap="goToolSet"/.test(mw), '我的页：「建议设置」给库存提醒放行岗位＋运维（10-16 审核裁定；问117 在二级页）');
  ok(/wx:if="\{\{aiDot\}\}"/.test(mw), '我的页：红点绑 aiDot');
  ok(/canAiTrade: role === 'boss' \|\| role === 'keeper' \|\| role === 'purchase' \|\| role === 'sales'/.test(mj) && !/canAiTrade: role !== 'wenxi'/.test(mj), '宫格只给 领导／库管／物采／业务经理（客户在我的计划，闻喜库没有）');
  ok(/r\.state === 'ok' && r\.n > 0/.test(mj), '红点只在读到且大于 0 时亮');
  ok(/aiName: '山晋智能体建议', aiHead: '山晋', aiTail: '智能体建议'/.test(mj) && /\{\{aiHead\}\}<\/text>\{\{aiTail\}\}/.test(mw), '宫格名：各岗「山晋智能体建议」（10-10 P044④）');
  ok(/images\/ai-rig\/ai-head-ico\.png/.test(mw) &&   /* 2026-10-11 真机反馈：宫格用裁掉透明留白的同一枚头像，入口行仍用原图 */
     /images\/ai-rig\/ai-head\.png/.test(rd('components/ai-entry/index.wxml')) && !/✦/.test(rd('components/ai-entry/index.wxml')), '图标：蓝帽小人头像（ai-rig），入口行不再用 ✦');
  ok(/_aiRole !== me\) this\.setData\(\{ aiDot: false \}\)/.test(mj) && /r\.role === getRole\(\)/.test(mj), '红点：换身份立刻清；预览别的岗位时按预览岗位核对');
  const wxs = rd('components/ai-entry/index.wxml');
  ok(!/暂无|读取失败/.test(wxs), '入口行没有说明性文字');
  ok(!/wenxi/.test(fs.readFileSync(path.join(MP, 'components/ai-entry/index.js'), 'utf8')) && !/aiTradeNav|ai-entry/.test(rd('pages/wxtask/index.wxml') + rd('pages/wxtask/index.js')), '闻喜库页面零接入');
  console.log(bad ? '\n❌ ' + bad + ' 项不过' : '\n全部通过');
  process.exit(bad ? 1 : 0);
})();
