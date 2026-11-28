// d463 · 2026-09-28 代码：C3 补演练 b（审核 09-28 派）——单据已处理或不在列表里时不误跳（六页，真生命周期）
//   ① 不在列表：库里没有这一单 → 不跳、栈只剩父列表、不留回程钥匙；
//   ② 已处理（单独造）：单还在库里，但已不在当前列表 / 当前分段，各页形态见 c3life DONE：
//      待办型列表（planapprove / planexport / approve）→ 不跳；
//      全量列表里换了分段或状态的（plan / salesplan / myplan）→ 只准进这一单自己的详情，绝不进别的单；
//   ③ 相近号：通知单号是列表里某单的前缀（JH-20260928-00）→ 不跳（按整号比对，不按前缀）。
// 反证：① 同一场景把单放回列表 → 「不跳」判红；② 待办型三页把单改回未处理 → 「不跳」判红，其余四页通知号换成另一张 → 「只进自己的详情」判红；③ 通知号改成整号 → 「不跳」判红。
const L = require('./c3life');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const parent = pg => '/pages/' + pg + '/index';
const show = () => '[' + L.sim.stack.map(s => s.url).join(', ') + ']';
const noJump = pg => !L.navs().length && L.sim.routes().join() === parent(pg);
const noKey = pg => L.TL.takeLocate(pg) === null;
const TODO_ONLY = { planapprove: 1, planexport: 1, approve: 1 };
const said = () => L.toasts.length ? '提示「' + L.toasts.join('|') + '」' : '不提示';
(async function () {
  console.log('\n【d463】C3 b：已处理 / 不在列表 不误跳');
  for (const pg of Object.keys(L.PAGES)) {
    console.log('\n· ' + pg);
    L.reset(); let p = await L.launch(pg, { has: false });
    ok(noJump(pg) && noKey(pg), '不在列表：不跳、不留钥匙 ' + show() + '，' + said()); L.stop(p);
    L.reset(); p = await L.launch(pg, { has: true });
    ok(!noJump(pg), '反证①：单放回列表 → 「不跳」判红 ' + show()); L.stop(p);

    L.reset(); p = await L.launch(pg, { done: true });
    if (TODO_ONLY[pg]) {
      ok(noJump(pg) && noKey(pg), '已处理（' + L.DONE[pg] + '）：不跳、不留钥匙 ' + show() + '，' + said());
      L.stop(p);
      L.reset(); p = await L.launch(pg, { done: false });
      ok(!noJump(pg), '反证②：改回未处理 → 「不跳」判红 ' + show());
    } else {
      const own = () => { const n = L.navs(); return n.length <= 1 && L.sim.stack.length <= 2 && (!n.length || L.sim.stack[1].url === L.want(pg)); };
      ok(own(), '已处理（' + L.DONE[pg] + '）：' + (L.navs().length ? '进的是这一单自己的详情 ' : '不跳 ') + show() + (pg === 'myplan' ? '，分段=' + p.data.seg : ''));
      L.stop(p);
      L.reset(); p = await L.launch(pg, { done: true }, { locate: pg === 'custstock' ? 'CS-X' : 'JH-X' });
      ok(!own(), '反证②：同一场景通知号换成另一张 → 「只进这一单自己的详情」判红 ' + show());
    }
    L.stop(p);

    L.reset(); p = await L.launch(pg, {}, { locate: 'JH-20260928-00' });
    ok(noJump(pg) && noKey(pg), '相近号 JH-20260928-00（列表里有 ' + L.CODE + '）：不跳 ' + show()); L.stop(p);
    L.reset(); p = await L.launch(pg, {}, { locate: L.CODE });
    ok(!noJump(pg), '反证③：通知号改成整号 → 「不跳」判红 ' + show()); L.stop(p);
  }
  console.log('\n' + (bad ? '❌ d463 失败 ' + bad + ' 项' : '✅ d463 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
