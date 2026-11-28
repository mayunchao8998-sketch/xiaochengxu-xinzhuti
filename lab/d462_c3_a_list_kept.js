// d462 · 2026-09-28 代码：C3 补演练 a（审核 09-28 派，接 d461）——六类列表按真生命周期走
//   onLoad(?locate=单号) → onShow → load（云调用桩）→ 高亮 → 进详情 → 返回（出栈 + onShow 重新 load）：
//   通知落到对的详情；返回后原列表还在（重新 load 后单号集合不变）、定位还在（focusCode 是那一单，且返回时滚过去了）。
// 反证（每页三条，判据同一套函数，喂坏的场景必须判红）：
//   ① 回程钥匙丢了 → 「定位还在」判红；② 回程钥匙误带 open → 「返回不再跳」判红；③ 通知单号换成别的那张 → 「落到对的详情」判红。
const L = require('./c3life');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const parent = pg => '/pages/' + pg + '/index';
const show = () => '[' + L.sim.stack.map(s => s.url).join(', ') + ']';
// 判据
const wentRight = pg => L.navs().length === 1 && L.sim.stack.length === 2 && L.sim.routes()[0] === parent(pg) && L.sim.stack[1].url === L.want(pg);
const stayed = (pg, b) => !b.some(r => r.fn === 'navigateTo') && L.sim.routes().join() === parent(pg);
const listKept = (pg, p, before) => JSON.stringify(L.PAGES[pg].list(p)) === JSON.stringify(before) && before.indexOf(L.CODE) >= 0;
const locKept = p => p.data.focusCode === L.CODE && L.scrolls.indexOf('.todofocus-wrap') >= 0;
(async function () {
  console.log('\n【d462】C3 a：六类列表 通知→对的详情；返回后列表还在、定位还在');
  for (const pg of Object.keys(L.PAGES)) {
    console.log('\n· ' + pg);
    L.reset();
    const p = await L.launch(pg);
    ok(wentRight(pg), '通知进对的详情 ' + show());
    const before = L.PAGES[pg].list(p), nLoad = p.__calls.length;
    L.scrolls.length = 0;
    const b = await L.back(p);
    ok(stayed(pg, b), '返回停在父列表，不再跳 ' + show());
    ok(p.__calls.length > nLoad && listKept(pg, p, before), '返回后重新 load，原列表还在（' + L.PAGES[pg].list(p).join('、') + '）');
    ok(locKept(p), '定位还在：那一单高亮、滚过去（focusCode=' + p.data.focusCode + '，滚动 ' + L.scrolls.length + ' 次）');
    L.stop(p);
    // 反证 ①：回程钥匙丢了
    L.reset(); const p1 = await L.launch(pg); globalThis.wx._store = { user_role: L.PAGES[pg].role }; L.scrolls.length = 0;
    await L.back(p1);
    ok(!locKept(p1), '反证①：回程钥匙丢了 → 「定位还在」判红（滚动 ' + L.scrolls.length + ' 次）'); L.stop(p1);
    // 反证 ②：回程钥匙误带 open
    L.reset(); const p2 = await L.launch(pg); L.TL.takeLocate(pg); L.TL.dropLocate(pg, [{ code: L.CODE }], 1, true);
    const b2 = await L.back(p2);
    ok(!stayed(pg, b2), '反证②：回程钥匙带 open → 「返回不再跳」判红 ' + show()); L.stop(p2);
    // 反证 ③：通知单号是另一张（JH-X / CS-X）
    L.reset(); const p3 = await L.launch(pg, {}, { locate: pg === 'custstock' ? 'CS-X' : 'JH-X' });
    ok(!wentRight(pg) && L.navs().length === 1, '反证③：通知是另一张 → 进了那一张的详情、「落到对的详情」判红 ' + show()); L.stop(p3);
  }
  console.log('\n' + (bad ? '❌ d462 失败 ' + bad + ' 项' : '✅ d462 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
