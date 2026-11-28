// d461 · 2026-09-28 代码：C3 服务通知直达那一笔的详情（路由表-C2-v2-代码补充 §6.4 两步式，十三.2）
// 六个父列表（plan / planapprove / planexport / approve / salesplan / myplan；custstock 页 1a06e94 已撤）：
//   通知 ?locate=单号 → onShow 接住 → 高亮那一张 → navigateTo 详情（带 from=父列表），最终栈 [父列表, 详情]；
//   进详情前给本页再落一把不带 open 的钥匙，返回时 onShow 接住、那一单还高亮，不再进详情。
// 反证：待办卡落的钥匙（没有 open）只高亮不进详情；通知单号不在列表里不跳；服务端 myplan 通知带 ?locate=。
const path = require('path'), fs = require('fs');
const { mkPage, ROOT } = require('./mpload');
const sim = require('./navsim').install(globalThis.wx);
globalThis.wx.pageScrollTo = function () {};
const TL = require(path.join(ROOT, 'utils', 'todolocate.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const show = () => '[' + sim.routes().join(', ') + '] ← ' + sim.fns().join(' → ');
const CODE = 'JH-20260928-001';
const noop = async () => [];
// 页 → 造数据、触发定位、期望的详情参数
const CASES = [
  { pg: 'plan', q: 'plan=p1', run: async p => { p.setData({ plans: [{ _id: 'p0', schemeCode: 'JH-X' }, { _id: 'p1', schemeCode: CODE }] }); p.applyTodoLocate(); } },
  { pg: 'planapprove', q: 'plan=p1', run: async p => { p.setData({ list: [{ _id: 'p1', schemeCode: CODE }] }); p.applyTodoLocate(); } },
  { pg: 'planexport', q: 'plan=p1', run: async p => { p.setData({ list: [], lockedList: [{ _id: 'p1', schemeCode: 'JH-Y', code: CODE }] }); p.applyTodoLocate(); } },
  { pg: 'approve', q: 'plan=p1', run: async p => { p.setData({ reqs: [], plans: [{ _id: 'p1', schemeCode: CODE }] }); p.applyTodoLocate(); } },
  { pg: 'approve', tag: '（申请卡 → 挂的出库单）', q: 'id=o1', run: async p => { p.setData({ reqs: [{ _id: 'q1', code: CODE, orderId: 'o1' }], plans: [] }); p.applyTodoLocate(); } },
  { pg: 'salesplan', q: 'plan=p1', call: async (a, d) => (d && d.status === 'pending') ? [{ _id: 'p1', schemeCode: CODE, status: 'pending', trucks: [], createTime: '2026-09-28 10:00' }] : [],
    run: async p => { p.load(); await wait(30); } },
  { pg: 'myplan', q: 'plan=p1', run: async p => { p.setData({ seg: 'live', plans: [{ _id: 'p0', code: 'JH-X', live: true }, { _id: 'p1', code: CODE, schemeCode: CODE, live: false }] }); p.applyTodoLocate(); } }
];
function page(c) { return mkPage('pages/' + c.pg + (c.pg === 'planapprove' ? '/logic.js' : '/index.js'),   // 问1009／1010：待批页壳化，方法在 logic.js
     { call: c.call || noop, alert() {}, me: { role: 'admin' } }); }
(async function () {
  console.log('\n【d461】C3 服务通知直达详情（两步式）');
  for (const c of CASES) {
    const parent = '/pages/' + c.pg + '/index';
    console.log('\n· ' + c.pg + (c.tag || ''));
    // ① 通知来的：locateFromQuery（onLoad 那一句）→ onShow 取钥匙 → 定位
    globalThis.wx._store = {}; sim.heal(); sim.set([parent]);
    const p = page(c);
    TL.locateFromQuery(c.pg, { locate: encodeURIComponent(CODE) });
    p._loc = TL.takeLocate(c.pg);
    ok(p._loc && p._loc.open === true, '通知钥匙带 open');
    await c.run(p); await wait(420); await sim.settle();
    const fc = p.data.focusCode;
    const want = '/pages/detail/index?' + c.q + '&from=' + c.pg;
    const nav = sim.log.filter(r => r.fn === 'navigateTo');
    ok(fc === CODE, '先高亮那一张（focusCode=' + fc + '）');
    ok(nav.length === 1 && sim.stack.length === 2 && sim.stack[1].url === want && sim.routes()[0] === parent, '接着进详情，栈 [父列表, 详情] ' + show() + ' · ' + (sim.stack[1] && sim.stack[1].url));
    // ② 返回：onShow 接住回程钥匙，只高亮不再进详情
    const back = TL.takeLocate(c.pg);
    ok(back && back.open === false && back.codes[0] === CODE, '进详情前落了回程钥匙（不带 open）');
    sim.set([parent]); p.setData({ focusCode: '' }); p._loc = back;
    await c.run(p); await wait(420); await sim.settle();
    ok(p.data.focusCode === CODE && !sim.log.some(r => r.fn === 'navigateTo'), '返回父列表：那一单还高亮，不再进详情 ' + show());
    // ③ 反证：待办卡钥匙（没有 open）只高亮
    globalThis.wx._store = {}; sim.set([parent]); p.setData({ focusCode: '' });
    TL.dropLocate(c.pg, [{ code: CODE }], 1); p._loc = TL.takeLocate(c.pg);
    await c.run(p); await wait(420); await sim.settle();
    ok(p.data.focusCode === CODE && !sim.log.some(r => r.fn === 'navigateTo'), '反证：待办卡钥匙只高亮、不进详情');
  }
  console.log('\n· 通知单号不在列表里');
  globalThis.wx._store = {}; sim.set(['/pages/planapprove/index']);
  const pa = page(CASES[1]); TL.locateFromQuery('planapprove', { locate: 'JH-NONE' }); pa._loc = TL.takeLocate('planapprove');
  pa.setData({ list: [{ _id: 'p1', schemeCode: CODE }] }); pa.applyTodoLocate(); await wait(420); await sim.settle();
  ok(!sim.log.length && TL.takeLocate('planapprove') === null, '不跳、不落回程钥匙');
  console.log('\n· myplan 接定位');
  const mpSrc = fs.readFileSync(path.join(ROOT, 'pages/myplan/index.js'), 'utf8'), mpW = fs.readFileSync(path.join(ROOT, 'pages/myplan/index.wxml'), 'utf8');
  ok(/locateFromQuery\('myplan', q\)/.test(mpSrc) && /takeLocate\('myplan'\)/.test(mpSrc), 'onLoad 接 ?locate=、onShow 取钥匙');
  ok(/focusCode === item\.code \? 'todofocus-wrap'/.test(mpW), '卡外包柔光（同其他列表页）');
  const mp = page(CASES[6]); globalThis.wx._store = {}; sim.set(['/pages/myplan/index']);
  TL.locateFromQuery('myplan', { locate: CODE }); mp._loc = TL.takeLocate('myplan');
  await CASES[6].run(mp); await wait(420);
  ok(mp.data.seg === 'done' && mp.data.shown.length === 1 && mp.data.shown[0]._id === 'p1', '那一张在「已完成」段：切过去再高亮');
  console.log('\n· 服务端：计划退回通知 page=myplan 带 ?locate=');
  const apiSrc = fs.readFileSync(path.join(ROOT, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const m = apiSrc.match(/const LOCATABLE = (\{[^}]*\});/); const LOC = m && eval('(' + m[1] + ')');
  ok(LOC && LOC['pages/myplan/index'] === 1 && ['plan', 'planapprove', 'planexport', 'approve', 'salesplan'].every(k => LOC['pages/' + k + '/index'] === 1), 'LOCATABLE 六页都在');
  const np = new Function('LOCATABLE', 'NOTICE_BIZ', 'return ' + apiSrc.match(/function noticePage\(page, orderCode, biz\) \{[\s\S]*?\n\}/)[0])(LOC, {plan: 1, order: 1, cs: 1});
  ok(np('pages/myplan/index', CODE) === 'pages/myplan/index?locate=' + encodeURIComponent(CODE) && np('pages/myplan/index?staff=1', CODE) === 'pages/myplan/index?staff=1', 'noticePage：myplan 带 ?locate=，已带参数的（?staff=1）不动');
  ok(np('pages/myplan/index', CODE, { t: 'plan', id: 'p1' }) === 'pages/myplan/index?locate=' + encodeURIComponent(CODE) + '&bizType=plan&bizId=p1', '新通知同时带对象定位，不破坏旧 locate');
  console.log('\n' + (bad ? '❌ d461 失败 ' + bad + ' 项' : '✅ d461 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
