// d456 · 2026-09-28 V6 七类岗位路径表（第十二轮；Codex 上线前未闭环清单第 29 行）：
// 各岗「主页签 → 详情 → 返回」按最终页面栈断言（lab/navsim.js 真规则）。
// 一、主页签在栈里：返回 = navigateBack 一步，页签页不重建（uid 不变）
// 二、分享 / 待办直达（主页签不在栈里、栈深 1）：返回落本岗那个页签槽，不留详情
// 三、反证：父页写成别岗的页签，不许 switchTab 过去
require('./mpload');   // 挂 wx 桩和真实 storage
const sim = require('./navsim').install(globalThis.wx);
const G = require('../miniprogram/utils/go.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const setRole = r => globalThis.wx.setStorageSync('user_role', r);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const show = () => '[' + sim.routes().join(', ') + '] ← ' + sim.fns().join(' → ');
const DT = '/pages/detail/index?id=x';
// 岗位 × 主页签（逻辑页）× 物理槽
const MAIN = [
  ['boss', '审批', '/pages/planapprove/index', '/pages/planexport/index'],
  ['sales', '计划', '/pages/salesplan/index', '/pages/planexport/index'],
  ['purchase', '结算', '/pages/settle/index', '/pages/add/index'],
  ['keeper', '提货', '/pages/planexport/index', '/pages/planexport/index'],
  ['admin', '流水', '/pages/list/index', '/pages/list/index'],
  ['guest', '我的计划', '/pages/myplan/index', '/pages/list/index']
];
(async () => {
  console.log('\n【d456】V6 主页签 → 详情 → 返回');
  console.log('\n一、主页签在栈里');
  for (const [r, name, parent, slot] of MAIN) {
    setRole(r); sim.heal(); sim.set([slot, DT]); const u0 = sim.stack[0].uid;
    G.backToParent('plan', { parent: parent }); await sim.settle();
    ok(same(sim.routes(), [slot]) && same(sim.fns(), ['navigateBack']) && sim.stack[0].uid === u0, r + '「' + name + '」→ 详情 → 返回：navigateBack 一步、页签页不重建 ' + show());
  }
  console.log('\n二、直达（栈深 1）');
  for (const [r, name, parent, slot] of MAIN) {
    setRole(r); sim.heal(); sim.set([DT]);
    G.backToParent('plan', { parent: parent }); await sim.settle();
    ok(same(sim.routes(), [slot]), r + ' 直达详情 → 返回落「' + name + '」槽，详情不留 ' + show());
  }
  setRole('wenxi'); sim.heal(); sim.set([DT]); G.backToParent('order', { parent: '/pages/planapprove/index' }); await sim.settle();
  ok(same(sim.routes(), ['/pages/wxtask/index']), 'wenxi 直达详情 → 返回只落提货任务 ' + show());
  console.log('\n三、反证');
  setRole('guest'); sim.heal(); sim.set([DT]); G.backToParent('plan', { parent: '/pages/planapprove/index' }); await sim.settle();
  ok(sim.routes().indexOf('/pages/planexport/index') < 0 && sim.routes().indexOf('/pages/planapprove/index') < 0 && sim.fns().every(f => !/^switchTab \/pages\/planexport/.test(f)), '客户父页写成领导「审批」：不 switchTab 到审批槽 ' + show());
  setRole('keeper'); sim.heal(); sim.set(['/pages/list/index', DT]); G.backToParent('plan', { parent: '/pages/salesplan/index' }); await sim.settle();
  ok(sim.fns()[0] !== 'navigateBack' && sim.fns()[0] !== 'switchTab /pages/planexport/index' && sim.routes().indexOf('/pages/salesplan/index') < 0, '库管父页写成业务经理「计划」：不认成自己的「提货」槽 ' + show());
  console.log(bad ? ('\n❌ d456 失败 ' + bad + ' 项') : '\n✅ d456 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
