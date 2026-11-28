// -*- coding: utf-8 -*-
// d6106 · 问766 汇总：吉祥物旁的气泡整体删除（用户原话「把气泡删了吧，不留了」），「试着问问」及其下面的芯片留着（用户原话「试着问问下面的，留着」）。
//   一、没有气泡：页面 js／wxml／wxss 无气泡节点、数据、轮播定时器、接线；x735_bub.js、云函数 bubbles.js 文件不存在；云函数 index.js 无 bubbles 动作、放行、免额度；
//       任何岗位调 action:'bubbles' 都被拒（运行时实跑）
//   二、「试着问问」标题和芯片仍在：业务经理、公司领导、客户 × 375／320 真 wxml／wxss 展开后量尺——标题文字＝「试着问问」、星标在、芯片数和文字＝问766 开工版实测值
//       （开工版 9f8dcbe34 同一量尺实测：公司领导 4 条、业务经理 4 条、客户 1 条）
//   每条都带撤修反证：塞回气泡接线、删掉芯片、删掉标题，本演练必须变红（文末实跑，反证没红本演练就失败）
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d6106_q766_no_bubble.js
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const G = require('./q745_geom.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const AI = 'miniprogram/pages/aiask/';
// 现行口径基线（问942 改版后「试着问问」只放让 AI 直答的待问问题、循环滚动）：芯片原文按现行口径写死在此，不再由 STY.suggestFor 现算（现算＝题库怎么改基线跟着变，自证无效）。
// 数量与文字逐字等值：题库（cloudfunctions/ai/style.js SUGGEST）改一个字、增删一条，本演练都要红，由改的人当面改这里。
// 组成：题库条目原序；多于 3 条时前端把前 3 条接在尾部循环（pages/aiask/index.js 的 tkList），故公司领导 8＋3＝11 条、业务经理 7＋3＝10 条、客户 3 条不接。
// 公司领导第 8 条是知识类胶囊「《价差口径》怎么算」（SUGGEST_KB 带文档名）；业务经理与客户现行没有知识胶囊（SUGGEST_KB 无其岗位）。
const BASE = {
  boss: ['本月毛利多少', '看看待批', '库存压了多少', '额度用了多少', '本月出了多少货', '今天的挂牌价', '各规格还能撑几天', '《价差口径》怎么算', '本月毛利多少', '看看待批', '库存压了多少'],
  sales: ['Φ25×12000还剩多少', '我现在能提哪些货', '待开票有几单', '今天的挂牌价', '我的额度还剩多少', '我本月出了多少货', '我名下待办有哪些', 'Φ25×12000还剩多少', '我现在能提哪些货', '待开票有几单'],
  guest: ['现在有哪些现货', 'Φ12×12000还剩多少', 'Φ25×12000还剩多少']
};
// 数量下限（原有保留）：防基线被改空
if (BASE.boss.length < 8 || BASE.sales.length < 8 || BASE.guest.length < 1) { console.log('✗ 题库基线异常：' + JSON.stringify(BASE)); process.exit(1); }
const NAME = { boss: '公司领导', sales: '业务经理', guest: '客户' };
// 一、静态：没有气泡。返回问题清单
function bubbleLeft(j, x, s) {
  const bad = [];
  if (/bubFocus|bubBlur|bubLoad|bubSync|bubStop|bubTap/.test(j)) bad.push('index.js 还有气泡方法');
  if (/bubText|bubQ\b|bubIn\b|_bubT|_bub\b/.test(j)) bad.push('index.js 还有气泡数据／定时器');
  if (/x735_bub/.test(j)) bad.push('index.js 还在引气泡模块');
  if (/askFull\('bubbles'\)/.test(j)) bad.push('前端还在调 bubbles');
  if (/bubTap|bubFocus|bubBlur|bubText|bubOk/.test(x)) bad.push('wxml 还有气泡节点／事件');
  if (/\.welcome \.bub\b|\.bub \.(bua|bud|but)/.test(s)) bad.push('wxss 还有吉祥物气泡样式');
  return bad;
}
function cloudLeft(idx) { return /bubbles/.test(idx) ? ['云函数 index.js 还有 bubbles'] : []; }
// 二、量尺判据：返回问题清单
function keepLeft(m, role) {
  const bad = [], want = BASE[role];
  if (!m.chtTxt || m.chtTxt !== '试着问问') bad.push(role + ' 标题文字不是「试着问问」：' + m.chtTxt);
  if (!m.starVis || !m.star || !(m.star.w > 0)) bad.push(role + ' 标题星标不在');
  if (!m.chh || !(m.chh.w > 0)) bad.push(role + ' 标题行没有占位');
  if (m.chipN !== want.length) bad.push(role + ' 芯片数 ' + m.chipN + ' ≠ 开工版 ' + want.length);
  if (JSON.stringify(m.chipLbl) !== JSON.stringify(want)) bad.push(role + ' 芯片文字与开工版不一致：' + JSON.stringify(m.chipLbl));
  if (m.chips.some(c => !(c.w > 0 && c.h > 0))) bad.push(role + ' 有芯片没有占位（被隐藏）');
  if (m.bub !== null || m.bubTxt !== null) bad.push(role + ' 量到了气泡节点');
  return bad;
}
(async () => {
  // —— 一、静态 ——
  const js = rd(AI + 'index.js'), wxml = rd(AI + 'index.wxml'), wxss = rd(AI + 'index.wxss'), idx = rd('cloudfunctions/ai/index.js');
  { const b = bubbleLeft(js, wxml, wxss); ok(b.length === 0, '页面没有吉祥物气泡：' + (b.join('；') || '干净')); }
  ok(!fs.existsSync(path.join(ROOT, AI + 'x735_bub.js')), 'x735_bub.js 已删除');
  ok(!fs.existsSync(path.join(ROOT, 'cloudfunctions/ai/bubbles.js')), '云函数 bubbles.js 已删除');
  ok(cloudLeft(idx).length === 0, '云函数 index.js 没有 bubbles 动作／放行／免额度');
  ok(/class="cht">试着问问</.test(wxml) && /class="chip/.test(wxml), '页面 wxml 仍有「试着问问」标题和芯片节点');
  ok(/FIT\.fitWelcome\(this\)/.test(js), '标题缩放 fitWelcome 仍接线');
  // 静态反证
  ok(bubbleLeft(js + '\nbubTap(){}', wxml, wxss).length > 0, '反证：index.js 塞回气泡方法，静态判据变红');
  ok(bubbleLeft(js, wxml + '<view bindtap="bubTap"></view>', wxss).length > 0, '反证：wxml 塞回气泡节点，静态判据变红');
  ok(bubbleLeft(js, wxml, wxss + '.page.v8 .welcome .bub{display:flex}').length > 0, '反证：wxss 塞回气泡样式，静态判据变红');
  ok(cloudLeft(idx + "\nif (action === 'bubbles') {}").length > 0, '反证：云函数塞回 bubbles 动作，判据变红');
  ok(!(/class="cht">试着问问</.test(wxml.replace('试着问问', ''))), '反证：wxml 删掉标题文字，标题断言变红');
  // —— 二、量尺（不走“按空间减芯片”流程，量原样渲染） ——
  const cases = [];
  for (const r of ['boss', 'sales', 'guest']) for (const v of [{ w: 375, h: 812 }, { w: 320, h: 568 }]) cases.push({ role: r, w: v.w, h: v.h, long: false, fit: false, key: r + '|' + v.w });
  const R = await G.measure(cases);
  for (const c of cases) { const b = keepLeft(R[c.key], c.role); ok(b.length === 0, '「试着问问」及芯片仍在，没有气泡：' + NAME[c.role] + ' ' + c.w + '（' + (b.join('；') || '标题＋' + BASE[c.role].length + ' 条芯片') + '）'); }
  // 量尺反证：删芯片、删标题、塞气泡节点——判据必须变红
  const one = async (role, mutate) => { const c = { role, w: 375, h: 812, long: false, fit: false, key: 'm' }; return (await G.measure([c], mutate)).m; };
  for (const role of ['boss', 'sales', 'guest']) {
    const mChip = await one(role, h => h + '<style>.welcome .chip{display:none !important}</style>');
    ok(keepLeft(mChip, role).length > 0, '反证：' + NAME[role] + ' 删掉全部芯片（隐藏），判据变红');
  }
  const mTit = await one('sales', h => h + '<style>.welcome .chh{display:none !important}</style>');
  ok(keepLeft(mTit, 'sales').length > 0, '反证：业务经理删掉「试着问问」标题，判据变红');
  const mCnt = await one('boss', h => { const k = h.lastIndexOf('class="chip'); if (k < 0) throw new Error('锚点没找到'); const t = h.lastIndexOf('<', k); return h.slice(0, t) + '<div class="chip"><span class="cl">多一条</span></div>' + h.slice(t); });
  ok(keepLeft(mCnt, 'boss').length > 0, '反证：公司领导多出一条芯片（数量与开工版不等），判据变红');
  const mBub = await one('guest', h => { const k = h.indexOf('class="hero'); if (k < 0) throw new Error('锚点没找到'); const t = h.lastIndexOf('<', k); return h.slice(0, t) + '<div class="bub"><span class="but">气泡</span></div>' + h.slice(t); });
  ok(keepLeft(mBub, 'guest').length > 0, '反证：客户首屏塞回气泡节点，判据变红');
  console.log(fail ? '❌ d6106 失败 ' + fail + ' 项（通过 ' + pass + '）' : '✅ d6106 全部通过（共 ' + pass + ' 条）');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
