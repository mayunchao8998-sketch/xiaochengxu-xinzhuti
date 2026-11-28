// -*- coding: utf-8 -*-
// d7010 · 问1001：request 页提交钮不再拼「提交{{typeText}}申请」（typeText 已含「申请」，会叠成「提交申请修改申请」）；
//   void／unsettle／unseal 顶部与 sealedOnly 的说明性小字、lockbar 的教路句去掉，状态句「已结算，货物明细不可修改」留着。
//   全站同类：任何 wxml 里「提交{{…}}申请」「申请{{…}}申请」拼法，且被拼的值含「申请」，都算红。每条带变异反证。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
const mut = (file, fn) => f => { const s = real(f); return f === file ? fn(s) : s; };
function check(R) {
  const bad = [], ok = (c, m) => { if (!c) bad.push(m); };
  const w = R('pages/request/index.wxml'), j = R('pages/request/index.js');
  ok(/<button class="save[^>]*>\s*(<text class="zk gi"><\/text>)?\s*\{\{submitText\}\}\s*<\/button>/.test(w) && !/提交\{\{typeText\}\}申请/.test(w), '提交钮应取 submitText，不得拼「提交{{typeText}}申请」');
  const m = j.match(/const _s = (\{[^}]*\})\[_t\]/);
  let sv = {}; try { sv = m ? eval('(' + m[1] + ')') : {}; } catch (e) {}
  ok(['edit', 'void', 'unsettle', 'unseal'].every(k => /^提交.+申请$/.test(sv[k] || '') && !/申请.*申请/.test(sv[k])), 'submitText 四种都应是「提交X申请」且「申请」只出现一次');
  ok(/submitText: '提交修改申请'/.test(j) && /submitText: _s/.test(j), 'submitText 初值与 onLoad 赋值缺');
  ok(!/class="b2"/.test(w) && !/作废后不计入库存与资金|撤销后结算价、税额|领导批准后才能改吨数|这里只能改司机、车牌、单号/.test(w), 'void／unsettle／unseal／sealedOnly 的说明小字应去掉');
  ok(!/吨数、件数、价格、规格要先申请|数量有误请作废后重新登记/.test(w) && /<view class="lockbar" wx:if="\{\{itemsLocked && !sealedOnly\}\}">\s*已结算，货物明细不可修改\s*<\/view>/.test(w), 'lockbar 只留状态句「已结算，货物明细不可修改」，教路句去掉');
  // sealedOnly 态「本次改动」卡上距 32rpx（块距），仅此态
  const wx = R('pages/request/index.wxss');
  ok(/<view class="card sumcard \{\{sealedOnly \? 'sealed-gap' : ''\}\}"/.test(w), 'sumcard 应在 sealedOnly 态带 sealed-gap 类');
  ok(/\.v27\.v27 \.card\.sumcard\.sealed-gap\s*\{\s*margin-top:\s*32rpx;?\s*\}/.test(wx), 'sealedOnly 态「本次改动」卡上距应为 32rpx');
  ok((wx.match(/sealed-gap/g) || []).length === 1, 'sealed-gap 只许一条规则，不得波及其他态');
  // 全站同类
  let hits = [];
  try { hits = cp.execSync("git grep -nE '提交\\{\\{[^}]*\\}\\}申请|申请\\{\\{[^}]*\\}\\}申请' -- 'miniprogram/*.wxml'", { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean); } catch (e) {}
  ok(hits.length === 0, '全站 wxml 不得再有「提交{{…}}申请」拼法：' + hits.join(' | ').slice(0, 200));
  return bad;
}
let fails = 0;
const base = check(real);
console.log('【d7010】问1001 request 提交钮与说明小字');
base.forEach(b => { console.log('  ❌ ' + b); fails++; });
if (!base.length) console.log('  ✅ 现状全部符合');
const proofs = [
  ['按钮改回拼接', mut('pages/request/index.wxml', s => s.replace('{{submitText}}', '提交{{typeText}}申请'))],
  ['submitText 含两个申请', mut('pages/request/index.js', s => s.replace("edit: '提交修改申请', void", "edit: '提交申请修改申请', void"))],
  ['说明小字回来', mut('pages/request/index.wxml', s => s.replace('<view class="banner {{type}}">', '<view class="b2">作废后不计入库存与资金，记录保留</view><view class="banner {{type}}">'))],
  ['上距改 24rpx', mut('pages/request/index.wxss', s => s.replace('sealed-gap{margin-top:32rpx;', 'sealed-gap{margin-top:24rpx;'))],
  ['上距规则撤掉', mut('pages/request/index.wxss', s => s.replace('.v27.v27 .card.sumcard.sealed-gap{margin-top:32rpx;}', ''))],
  ['教路句回来', mut('pages/request/index.wxml', s => s.replace('已结算，货物明细不可修改', '已结算，货物明细不可修改；数量有误请作废后重新登记'))],
];
proofs.forEach(([n, R]) => { const r = check(R); if (!r.length) { console.log('  ❌ 反证失败（未变红）：' + n); fails++; } else console.log('  ✅ 反证 ' + n + '：变红 ' + r.length + ' 条'); });
console.log(fails ? '\n❌ d7010 有 ' + fails + ' 处不对' : '\n✅ d7010 全部通过');
process.exit(fails ? 1 : 0);
