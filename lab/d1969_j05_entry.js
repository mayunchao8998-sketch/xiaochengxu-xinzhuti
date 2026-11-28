// d1969 · 2026-10-16 J05 入口（审核裁定）：「我的」里现有「建议设置」格放宽到 boss、keeper、purchase、admin
//   1 格子可见＝canAiSet || isAdmin：四个岗位看得到；sales、guest、wenxi、客户岗看不到
//   2 只放宽可见岗位：格子文字、位置、图标类不变；ROLE_TABS（utils/role.js）零改动
//   3 设置页「技术配置」组（isAdmin）仍只给运维
//   4 与服务端放行岗位一致：aitrade ALLOW 的 tradeWatchList 恰是这四个岗位
// 撤修反证：放到所有人、去掉库管、技术配置组放开、服务端岗位表不一致，套件必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const K = require('./d1900_common');
const { ok } = K;
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
function suite(tag, mj, mw, sw, aj, rj0, rj1, mt, tw) {
  const line = (mj.match(/canAiSet: ([^\n]*?),\s*\/\//) || [])[1] || 'false';
  const vis = (role, admin) => { const canAiSet = new Function('role', 'return ' + line)(role); return !!(canAiSet || admin); };
  const yes = ['boss', 'keeper', 'purchase', 'admin'].map(r => vis(r, r === 'admin')), no = ['sales', 'guest', 'wenxi', 'customer', 'dept'].map(r => vis(r, false));
  // 问117：建议设置格收进「设置」面板的「AI 与提醒设置」二级页；可见仍是 canAiSet || isAdmin
  ok('1', /wx:if="\{\{canAiSet \|\| isAdmin[^"]*\}\}" bindtap="goToolSet"/.test(mw) && /set: !!\(f\.canAiSet \|\| f\.isAdmin\)/.test(mt) && /wx:if="\{\{r\.set\}\}" bindtap="goAiSet"/.test(tw) && yes.every(x => x) && no.every(x => !x), tag + '1 可见：boss/keeper/purchase/admin ' + yes.join() + '；sales/guest/wenxi/客户/科室 ' + no.join());
  ok('2', /bindtap="goAiSet"><view class="mic gaiset"><\/view><view class="gt">建议设置<\/view>/.test(tw) && require('./_role1184b.js').sameAsDropped(rj1, rj0), tag + '2 格子文字、图标类不变；role.js 与基线零差异');
  ok('3', /<block wx:if="\{\{isAdmin\}\}">\s*<view class="sec">技术配置<\/view>/.test(sw), tag + '3 设置页技术配置组仍只给运维');
  const al = (aj.match(/tradeWatchList: \[([^\]]*)\]/) || [])[1] || '';
  ok('4', ['boss', 'keeper', 'purchase', 'admin'].every(r => al.indexOf("'" + r + "'") >= 0) && (al.match(/'/g) || []).length === 8, tag + '4 服务端 tradeWatchList 岗位＝' + al.replace(/\s/g, ''));
}
(() => {
  console.log('\n【d1969】J05 入口放宽');
  const base = cp.execFileSync('git', ['show', 'ee0fbc3d:miniprogram/utils/role.js'], { encoding: 'utf8', cwd: path.join(__dirname, '..') });
  const a = [R('miniprogram/pages/mine/index.js'), R('miniprogram/pages/mine/index.wxml'), R('miniprogram/pages/aitrade/settings.wxml'), R('cloudfunctions/aitrade/index.js'), R('miniprogram/utils/role.js'), base, R('miniprogram/utils/mineTools.js'), R('miniprogram/pages/aimem/toolset.wxml')];
  suite('', ...a);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, i, f, t) => {
    const b0 = K.badN(), log = console.log, lines = [], b = a.slice();
    if (a[i].indexOf(f) < 0) { log('  ❌ 反证目标找不到：' + name); K.resetBad(b0); ok('r', false, name); return; }
    b[i] = a[i].split(f).join(t);
    console.log = x => lines.push(x);
    try { suite('', ...b); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('格子放给所有人', 0, "canAiSet: role === 'boss' || role === 'keeper' || role === 'purchase',", 'canAiSet: true,');
  rev('去掉库管', 0, "canAiSet: role === 'boss' || role === 'keeper' || role === 'purchase',", "canAiSet: role === 'boss' || role === 'purchase',");
  rev('业务经理也放开', 0, "canAiSet: role === 'boss' || role === 'keeper' || role === 'purchase',", "canAiSet: role === 'boss' || role === 'keeper' || role === 'purchase' || role === 'sales',");
  rev('技术配置组放开', 2, '<block wx:if="{{isAdmin}}">\n      <view class="sec">技术配置', '<block wx:if="{{true}}">\n      <view class="sec">技术配置');
  rev('服务端岗位表多放一个', 3, "tradeWatchList: ['boss', 'keeper', 'purchase', 'admin']", "tradeWatchList: ['boss', 'keeper', 'purchase', 'admin', 'sales']");
  rev('二级页建议设置放给所有人', 6, '!!(f.canAiSet || f.isAdmin)', 'true');
  rev('role.js 被改', 4, 'ROLE_TABS', 'ROLE_TABSX');
  K.done('d1969');
})();
