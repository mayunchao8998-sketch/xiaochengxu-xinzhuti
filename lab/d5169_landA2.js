// -*- coding: utf-8 -*-
// d5169 · 落地A二：A1 回答路径三格一行、A2 提醒页合并＋管理半屏按岗位开关、A4 AI 产出标签、A5 用户气泡中性玻璃、
//   A6 较上周常显＋起止格不裁、N1 晨会不重复、N2／N3 数格整数与千分位、N4 保留期分段条到数格 32rpx。每条带撤修必红。
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'miniprogram/pages/');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const SRC = {
  askJs: rd('aiask/index.js'), askX: rd('aiask/index.wxml'), askC: rd('aiask/index.wxss'),
  memX: rd('aimem/index.wxml'), memJ: rd('aimem/index.js'), remX: rd('aimem/remind.wxml'), remJ: rd('aimem/remind.js'),
  tsX: rd('aimem/toolset.wxml'), repJ: rd('report/index.js'), repX: rd('report/index.wxml'), repC: rd('report/index.wxss')
};
const cut = (js, from) => { const i = js.indexOf(from); return js.slice(i, js.indexOf('\n}\n', i) + 3); };
function check(S) {
  const o = [], ok = (n, c) => o.push([n, !!c]);
  // A1
  ok('1 回答路径数格四处都带 g3（4 格以上三格一行）', (S.askX.match(/'g3'/g) || []).length >= 4 && /\.grid\.g3\{ flex-wrap:wrap/.test(S.askC));
  // A2
  ok('2 工具集只剩一个「提醒」入口，提醒门槛和 AI 记忆开关两行已去', !/提醒门槛|AI 记忆开关/.test(S.tsX) && /<view class="gt">提醒<\/view>/.test(S.tsX));
  ok('3 提醒页合并规则门槛（两个页签）并带微信通知行', /wx:if="\{\{canMine && canCfg\}\}"/.test(S.remX) && /wxToggle/.test(S.remX) && /微信通知/.test(S.remX));
  ok('4 管理半屏仅运维见「按岗位开关」', /wx:if="\{\{isAdmin && gateItems\.length\}\}"/.test(S.memX) && /按岗位开关/.test(S.memX) && /toggleGate/.test(S.memJ));
  // A4
  ok('5 主题页有「AI 产出」标签、无说明句', /class="aitag"[^>]*>AI 产出</.test(S.memX));
  // A5
  ok('6 用户气泡中性玻璃（白渐变＋模糊），不用灰实心', /\.page\.v8:not\(\.incog\):not\(\.lite\) \.bub\{[^}]*backdrop-filter:blur\(16px\)/.test(S.askC) && !/\.bub\{ background:rgba\(60,60,67,\.12\)/.test(S.askC));
  // A6
  ok('7 页顶不再有「较上周／较上月」胶囊（问976）', !/cmpStd/.test(S.repJ) && !/cmpStd/.test(S.repX));
  ok('8 起止格 picker 盒与日期不裁（dcell overflow:visible、dv 不折行）', /\.dcell\{[^}]*overflow:visible/.test(S.repC) && /\.dv\{[^}]*white-space:nowrap;\s*overflow:visible/.test(S.repC));
  // N1
  ok('9 晨会有数格时文字块只取数格以外的项', /blocks: mo\.mn\.length \? aiText\.parse\(mo\.text/.test(S.askJs));
  // N2 N3
  let f = null; try { f = new Function(cut(S.askJs, 'function fmtCell') + 'return fmtCell;')(); } catch (e) { f = null; }
  ok('10 价差调整取整：3.00 → 3；标签带「张」同', f && f('价差调整', '3.00') === '3' && f('价差调整（张）', '3.000') === '3');
  ok('11 吨 3 位千分位、万元 3 位、元 2 位千分位', f && f('在库（吨）', '1234.5') === '1,234.500' && f('货值（万元）', '34.5') === '34.500' && f('金额（元）', '1234567.8') === '1,234,567.80');
  ok('12 带字的值原样（缺报价）', f && f('现在卖（元）', '缺报价') === '缺报价');
  const F = require('../cloudfunctions/ai/fmt239.js'), O = require('../cloudfunctions/ai/outfmt1031.js');
  ok('13 服务端：价差调整不按钱字判', F.kindOf('价差调整') === '' && F.kindOf('价差') === 'yuan');
  ok('14 服务端：吨、万元 3 位也加千分位，正文数格同写法', F.fix3('1234.5') === '1,234.500' && O.moneyText('在库 1234.5 吨') === '在库 1,234.500 吨');
  // N4
  ok('15 保留期分段条到数格 32rpx', /class="cells" style="margin-top:32rpx"/.test(S.memX));
  return o;
}
const M = {
  '反1 g3 去掉': ['askX', /'g3'/g, "'gx'", [1]],
  '反2 工具集加回提醒门槛': ['tsX', '<view class="gt">提醒</view>', '<view class="gt">提醒门槛</view>', [2]],
  '反3 管理半屏开关放开给所有人': ['memX', 'wx:if="{{isAdmin && gateItems.length}}"', 'wx:if="{{gateItems.length}}"', [4]],
  '反4 去掉 AI 产出': ['memX', 'class="aitag"', 'class="aixx"', [5]],
  '反5 气泡退回灰实心': ['askC', 'text-shadow:none; -webkit-backdrop-filter:blur(16px); backdrop-filter:blur(16px);', 'text-shadow:none;', [6]],
  '反6 较上周胶囊字段加回': ['repJ', '      cmpOdd: !!(period', "      cmpStd: '较上周', cmpOdd: !!(period", [7]],
  '反7 起止格可裁': ['repC', '.dcell{flex:1 1 0;min-width:0;display:block;overflow:visible;', '.dcell{flex:1 1 0;min-width:0;display:block;overflow:hidden;', [8]],
  '反8 晨会文字块回到整段': ['askJs', 'blocks: mo.mn.length ? aiText.parse(mo.text, { links: lks }).blocks : (', 'blocks: false ? 0 : (', [9]],
  '反9 数格不整形': ['askJs', "else if (/^(车|天|单|张|件|次|条|行|批|笔|个|套|趟|人)$/.test(u) || /调整$/.test(lb)) d = 0;", "else if (false) d = 0;", [10]],
  '反10 吨不加千分位': ['askJs', "a[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',')", 'a[0]', [11]],
  '反11 间距退回 24': ['memX', 'class="cells" style="margin-top:32rpx"', 'class="cells" style="margin-top:24rpx"', [15]]
};
let p = 0, fl = 0;
check(SRC).forEach(x => { console.log((x[1] ? '  ✅ ' : '  ❌ ') + x[0]); x[1] ? p++ : fl++; });
for (const k of Object.keys(M)) {
  const [key, a, b, want] = M[k], t = SRC[key];
  const has = typeof a === 'string' ? t.indexOf(a) >= 0 : a.test(t);
  if (!has) { console.log('  ❌ ' + k + '：锚点不在'); fl++; continue; }
  const red = check(Object.assign({}, SRC, { [key]: t.replace(a, b) })).map((x, i) => (x[1] ? 0 : i + 1)).filter(Boolean);
  const hit = want.every(w => red.indexOf(w) >= 0);
  console.log((hit ? '  ✅ ' : '  ❌ ') + k + '：变红 ' + JSON.stringify(red)); hit ? p++ : fl++;
}
console.log(fl ? '\n❌ d5169 ' + fl + ' 项不对' : '\n✅ d5169 全部通过（' + (p) + ' 项）');
process.exit(fl ? 1 : 0);
