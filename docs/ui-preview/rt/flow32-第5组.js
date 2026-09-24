// 第 5 组 · 到货通知单弹层（components/arrival-sheet）
//   cd docs/ui-preview/rt && node render2.js ../20260920-第5组-到货通知单弹层.html ./flow32-第5组.js
// 两条进来的路，图上要分得出来：
//   ① 库管在「出入库」页手点入口（add/index.wxml，goArrival）→ from/to 为空 → 开始=结束=今天；
//   ② 库管从「我的」页待办卡点进来（mine/index.js:166）→ 宿主把 ds.from/ds.to 喂进来 → 对准这一批单的日期跨度。
// 两条都是页签页、栈深 1、无返回箭头、页签条退场（_tabHide(true)）。
const D1 = require('./data.js');
const mineKeeper = D1.keeper.mine.data;   // 到货通知单是库管的活，背景页就得是库管的「我的」——不借别人的角色

// 库管的「出入库」页：直接用 data.js 里那份真实配置，只把弹层打开
const addBase = Object.assign({}, D1.keeper.add.data, { arrOpen: true, arrFrom: '', arrTo: '' });

const AR = o => ({ 'arrival-sheet': Object.assign({ show: true }, o) });
const host = (nav, data, comp) => ({ nav: nav, tabHide: true, scroll: 0, data: data, comp: comp });

module.exports = {
  title: '第 5 组 · 到货通知单弹层',
  intro: '<div class="x-intro"><h1>第 5 组：导出到货通知单 —— <b>就地弹层，不跳流水页</b></h1>'
    + '<p><b>怎么打开的</b>：两条路。① 库管在「出入库」页点「导出到货通知单」；'
    + '② 从「我的」页的待办卡点进来（宿主把这批单的日期跨度喂进来）。'
    + '<b>两条都不跳页</b>，入口那一行<b>不该再有 <code>›</code></b>（用户亲口撞到的就是这一处）。</p>'
    + '<p>验四件：① <b>手点进来＝今天到今天</b>，不是空白也不是上次的残留；'
    + '② <b>从待办进来＝对准这批单的跨度</b>；③ 日期填反了要<b>说清楚哪儿反了</b>，不是只变灰；'
    + '④ <b>生成中按钮不亮、且点遮罩关不掉</b>（<code>mask-close="{{!busy}}"</code>，图只能验前半条）。</p></div>',
  rows: [
    ['库管 · 出入库页手点', '无日期跨度（from/to 为空）', 'keeper',
      [['add', '① 手点：开始＝结束＝今天'], ['add#err', '③ 日期填反了'], ['add#busy', '④ 生成中：按钮不亮']]],
    ['库管 · 我的页待办卡点进来', '有日期跨度（宿主喂 from/to）', 'keeper',
      [['mine', '② 对准这批单：09-18 → 09-20']]],
  ],
  keeper: {
    todo: 4,
    add:       host('出入库', addBase, AR({ start: '2026-09-20', end: '2026-09-20' })),
    'add#err': host('出入库', addBase, AR({ start: '2026-09-22', end: '2026-09-20',
                                            err: '开始日期不能晚于结束日期' })),
    'add#busy':host('出入库', addBase, AR({ start: '2026-09-18', end: '2026-09-20', busy: true })),
    mine:      host('我的', Object.assign({}, mineKeeper, { arrOpen: true, arrFrom: '2026-09-18', arrTo: '2026-09-20' }),
                    AR({ start: '2026-09-18', end: '2026-09-20' })),
  },
};
