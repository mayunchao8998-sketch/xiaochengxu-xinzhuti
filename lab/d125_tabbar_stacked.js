// d125 · 钻进来的页面不渲页签条（2026-09-20）。**这条是数据丢失，不是难看。**
// 客户从「我的计划」navigateTo 进 plan 页补司机时：
//   顶部返回箭头 → navigateBack → 他填的车牌司机还在（页面栈留着）；
//   底部页签条高亮「提计划」→ plan 是假页签页、切走要 reLaunch 清栈 → **刚填的全丢**。
// 两个出口后果相反、长得一样近、相距不到两厘米。**迷路他会停下来找；这个他不会停，因为两个出口看着都对。**
// 判据不看页面身份，看它**是怎么被打开的**——有返回箭头就不该有页签条。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const R = p => { try { return fs.readFileSync(path.join(MP, p), 'utf8'); } catch (e) { return ''; } };

console.log('【d125】钻进来的页面不渲页签条 + 页签条玻璃');

const js = R('custom-tab-bar/index.js'), w = R('custom-tab-bar/index.wxml'), ws = R('custom-tab-bar/index.wxss');

console.log('\n① 判据在组件自己身上，不在八个页各写一遍');
ok(/stacked/.test(js) && /stacked/.test(w), '组件自己算 stacked');
ok(/pages\.length > 1/.test(js) && /\(pages \|\| \[\]\)\.length > 1/.test(js),
   'created 和 refresh 两处都算（切页、重建、角色变更都会走到其中一条）');
const hosts = ['customer', 'inventory', 'myplan', 'plan', 'planapprove', 'settle', 'salesplan', 'wxtask'];
hosts.forEach(p => {
  const pj = R('pages/' + p + '/index.js');
  ok(!/stacked/.test(pj), 'pages/' + p + ' 自己不判 stacked（同一件事写八遍必然漏）');
});

console.log('\n② 栈底下还有页 → 页签条和「问AI」圆都不渲（它俩是同一层浮层）');
ok(/wx:if="\{\{list\.length > 1 && !stacked\}\}"/.test(w), '页签条 wx:if 带 !stacked');
ok(/wx:if="\{\{aiShow && !stacked\}\}"/.test(w), '「问AI」圆同样不渲——不然返回箭头旁边还浮着一个入口');

console.log('\n③ 真跑一遍：栈深 1 渲、栈深 2 不渲');
const Module = require('module'), vm = require('vm');
function mkBar(stackDepth) {
  let captured = null;
  const oldC = global.Component, oldP = global.Page, oldGcp = global.getCurrentPages, oldWx = global.wx;
  global.Component = cfg => { captured = cfg; };
  global.Page = () => {};
  global.getCurrentPages = () => Array.from({ length: stackDepth }, () => ({ route: 'pages/plan/index' }));
  global.wx = { getStorageSync: () => 'guest', setStorageSync: () => {}, onKeyboardHeightChange: () => {}, cloud: { callFunction: async () => ({}) } };
  const file = path.join(MP, 'custom-tab-bar', 'index.js');
  const src = fs.readFileSync(file, 'utf8');
  const req = id => {
    if (/role/.test(id)) return { getRole: () => 'guest',
      tabsOf: () => [{ path: '/pages/customer/index' }, { path: '/pages/plan/index' }, { path: '/pages/myplan/index' }],
      isTabBarPage: () => false, todoArg: () => ({}) };
    if (/api/.test(id)) return { call: async () => ({}) };
    if (/ai/.test(id)) return { onCached: () => true, on: async () => true };
    return {};
  };
  const m = { exports: {} };
  const fn = vm.runInThisContext(Module.wrap(src), { filename: file });
  try { fn.call(m.exports, m.exports, req, m, file, path.dirname(file)); captured.created.call({ data: captured.data }); }
  finally { global.Component = oldC; global.Page = oldP; global.getCurrentPages = oldGcp; global.wx = oldWx; }
  return captured;
}
const inst1 = mkBar(1), inst2 = mkBar(2);
// created 直接写 this.data，上面把 data 传进去了；这里读改完的那份
ok(inst1.data.stacked === false, '栈深 1（顶层页）→ stacked=false，页签条照常渲');
ok(inst2.data.stacked === true, '栈深 2（navigateTo 钻进来）→ stacked=true，页签条不渲');

console.log('\n④ 页签条玻璃：补一条早就定过的走查（X5 厚玻璃，正文从下面滚过不压字）');
ok(!/blur\(2px\)/.test(ws), '四处 blur(2px) 都没了');
ok((ws.match(/blur\(16px\)/g) || []).length === 4, '四处都是 16px（含 -webkit- 前缀）　得 ' + (ws.match(/blur\(16px\)/g) || []).length);
// 问1044 主包压缩把 .bottom-entry 基础规则(16px)与被它完全覆盖的 .v2 版(26px)合并成一条，现行唯一生效值＝26px（改前 .v2 生效值同为 26px）
const be = (R('pages/salesplan/index.wxss').match(/\.bottom-entry\{[^}]*\}/g) || []).join('');
const beBlur = (be.match(/(?:^|[^-])backdrop-filter:blur\((\d+)px\)/) || [])[1];
ok(Number(beBlur) >= 16 && /-webkit-backdrop-filter:blur\(\d+px\)/.test(be), '和 .bottom-entry 对齐（同属 L1 浮层液态玻璃）：入口圆玻璃 ≥ 页签条 16px，现行 ' + beBlur + 'px 且带 -webkit- 前缀');
ok(/rgba\(255,255,255,\.62\)/.test(ws) || /rgba\(255,255,255,\.62\),/.test(ws),
   '**背景不透明度这一轮没动** —— 一次只改一个变量，不然分不清是哪个起的作用');

console.log(bad ? `\n❌ d125 有 ${bad} 处不对` : '\n✅ d125 全部通过（★ 玻璃厚度要设计重渲滚动帧才算验完）');
process.exit(bad ? 1 : 0);
