// d1300 · 2026-10-10 Pa 路（Codex 0003 第二节第 1 项，P004）：流水行取 10-05 已通过图「流水-录入时间与最近录入.png」
// （统一检查清单-20261004.md:82 用户 10-05 原话「其他的预览图通过」）——行内无入/出/直方章、无已结算/已开票标签，留「已作废」；
// 死样式（.bl-ic / .bl-tag / .bl-tags）清掉；未结算、未开票筛选不删；「差异待处置」在行详情半屏仍能看到并能进详情（不删业务异常出口）。
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const W = rd('pages/list/index.wxml'), WN = W.replace(/<!--[\s\S]*?-->/g, ''), C = rd('pages/list/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '');
console.log('\n【d1300】流水行按 10-05 已通过图');
// 问106-7：行内 bl-ng 带 wx:if/wx:else，原收尾锚点 `<view class="bl-ng">` 不再存在；改取到 bl-beads 为止（范围更大，断言更严）。半屏收尾锚点随「查看完整单据详情」改成实心行「单据详情」。
const row = (WN.match(/<view class="bl-row[\s\S]*?<view class="bl-ng"/) || [''])[0];
ok(row && !/bl-ic/.test(row), '行内没有入/出/直方章节点');
ok(row && !/bl-tag/.test(row) && !/已结算|已开票|未结算|未开票/.test(row), '行内没有结算/开票标签');
ok(/<text class="flag void" wx:if="\{\{item\.voided\}\}">已作废<\/text>/.test(row), '作废单仍标「已作废」');
ok(/data-f="settle" bindtap="pickFlt">未结算</.test(WN) && /data-f="invoice" bindtap="pickFlt">未开票</.test(WN), '未结算、未开票筛选保留');
ok(!/\.bl-ic\b/.test(C) && !/\.bl-tags?\b/.test(C), 'wxss 不再有 .bl-ic / .bl-tag / .bl-tags 死样式');
ok(/流水-录入时间与最近录入\.png/.test(W) && /其他的预览图通过/.test(W), 'wxml 留批准出处（10-05 图＋用户原话）');
// 旧锚点原文（问806 返工 052658620 起半屏类名改为 "sxh dsheet"，旧锚点落空）：
// const sh = (WN.match(/<view class="dsheet" catchtap="noop">[\s\S]*?<text>单据详情<\/text>/) || [''])[0];
// 现行（问1000 尾）：从 sheetOpen 的遮罩起到「单据详情」止，且中间不许再出现另一个 dmask（不比旧锚点宽）
const sh = (WN.match(/<view class="dmask" wx:if="\{\{sheetOpen\}\}"(?:(?!<view class="dmask")[\s\S])*?<text>单据详情<\/text>/) || [''])[0];
ok(/wx:if="\{\{sheet\.diff\}\}"[^>]*bindtap="goDetail"/.test(sh) && /差异待处置/.test(sh), '行详情半屏：有差异待处置时出一行，点了进详情');
const pg = mkPage('pages/list/index.js', { call: async () => [] });
pg._tabHide = () => {};
const raw = { _id: 'O1', mode: 'out', truck: '晋A·FAKE', items: [], totalWeight: 1 };
pg.setData({ list: [{ _id: 'O1', dDiff: true, _raw: raw }, { _id: 'O2', dDiff: false, _raw: Object.assign({}, raw, { _id: 'O2' }) }] });
pg.tapItem({ currentTarget: { dataset: { id: 'O1' } } });
const d1 = pg.data.sheet && pg.data.sheet.diff;
pg.tapItem({ currentTarget: { dataset: { id: 'O2' } } });
const d2 = pg.data.sheet && pg.data.sheet.diff;
ok(d1 === true && d2 === false, '点行：差异待处置的单 sheet.diff=true，别的 false（' + d1 + '/' + d2 + '）');
console.log(bad === 0 ? '\n✅ d1300 全过' : '\n❌ d1300 有 ' + bad + ' 处不对');
process.exit(bad ? 1 : 0);
