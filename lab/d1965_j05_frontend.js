// d1965 · 2026-10-16 J05 有变化才提醒·页面（静态核对页面源码）
//   1 提醒页（J05 定稿预览「提醒」页，自设置页迁出，逻辑在共用的 watch.js）：库存提醒组只在服务端放行时显示（wOn）；每条「这个规格低于 N 吨告诉我」＋规格名＋开关，关掉＝删这条；有「新增规格提醒」行
//   2（2026-10-29 问160-续「单位写进标签」：步进标签「低于」→「低于（吨）」、数值只留 {{ton}}，数值后不许再拖「 吨」，一字不放宽）抽屉：规格胶囊＋「低于 N 吨」步进＋保存；保存走 tradeWatchSave 带令牌、版本号
//   3 提醒卡（aiask）：只取未读第一条、数格（在库／你设的，标签上数字下）、「知道了」「查看库存」；无痕态不显示；去库存走 go switchTab
//   4 没有回款／欠款类文案；没有说明性灰字
//   5 样式：.sheet、.chip.on、.wnote 及 .lite 降级帧
// 撤修反证：开关不删、保存不带令牌、卡片不分已读、去掉 .lite，套件必须变红
const fs = require('fs'), path = require('path');
const K = require('./d1900_common');
const { ok } = K;
const ENT = { sj: R2('aitrade/settings.js'), sx: R2('aitrade/settings.wxml'), rj: R2('aitrade/remind.js'), rjson: R2('aitrade/remind.json'), app: R2('../app.json') };
function R2(f) { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages', f), 'utf8'); }
const R = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages', f), 'utf8');
function suite(tag, sj, sx, ss, aj, ax, as, ent) {
  ent = ent || ENT;
  ok('1', /wx:if="\{\{wOn\}\}"/.test(sx) && /<view class="wic"><text>✦<\/text><\/view>\s*<view class="wk">/.test(sx) && /\.wic\{/.test(ss) && /这个规格低于 \{\{item\.belowTon\}\} 吨告诉我/.test(sx) && /\{\{item\.name\}\}/.test(sx) && /onWatchOff/.test(sx) && (sx.match(/<view class="wic"><text>✦<\/text><\/view>/g) || []).length >= 2 && !/新增规格提醒/.test(sx) && /待批提醒[\s\S]*压库超过天数[\s\S]*这个规格低于/.test(sx) && /onPendingTap/.test(sx) && /onAgedTap/.test(sx) && /bindtap="openSheet"/.test(sx) && (sx.match(/<switch /g) || []).length >= 4
    && /onWatchOff: function \(e\) \{[^\n]*filter\(function \(x\) \{ return x\.specKey !== k; \}\)/.test(sj) && /if \(!r \|\| !r\.ok \|\| !r\.data\) \{ self\._wt = null; self\.setData\(\{ wOn: false/.test(sj), tag + '1 设置页：库存提醒组按服务端放行显示，关掉删这条，待批、压库、规格三行各带开关，无「新增规格提醒」行（J05 定稿 ①，10-24 第四轮改）');
  ok('2', /规格低于多少吨告诉我/.test(sx) && /class="chip \{\{item\.specKey === pick/.test(sx) && /<text class="k">低于（吨）<\/text>\s*<view class="stg">[\s\S]*<text class="tv">\{\{ton\}\}<\/text>/.test(sx) && !/\{\{ton\}\} 吨/.test(sx) && /tradeWatchSave', Object\.assign\(\{ rules: rules, expectedRev: this\._wrev, actionToken: tk\.actionToken, bizKey: tk\.bizKey \}, flags \|\| \{\}\)/.test(sj), tag + '2 抽屉：胶囊＋步进＋保存带令牌和版本号');
  ok('3', /filter\(x => !x\.read\)\[0\]/.test(aj) && /wnote && !incog/.test(ax) && /在库（吨）[\s\S]*你设的（吨）/.test(ax) && /catchtap="wnoteKnow">知道了/.test(ax) && /catchtap="wnoteGo">查看库存/.test(ax) && /go\('switchTab', '\/pages\/stock\/index'/.test(aj), tag + '3 提醒卡：未读第一条、数格、两个按钮、无痕不显示');
  ok('4', !/回款|欠款|未付/.test(sx + ax.match(/<view class="wnote"[\s\S]*?<\/view>\s*<view class="welcome"|<view class="wnote"[\s\S]{0,900}/)[0]) && !/class="(hint|tip2)"/.test(sx), tag + '4 没有回款／欠款文案、没有说明性灰字');
  ok('6', /<view class="row" bindtap="goRemind">[\s\S]*?提醒<\/text><text class="ar"><text class="zf"><\/text><\/text><\/view>/.test(ent.sx) && /goRemind: function \(\) \{ require\('\.\.\/\.\.\/utils\/go\.js'\)\.go\('navigateTo', '\/pages\/aitrade\/remind', \{ what: '提醒' \}\); \}/.test(ent.sj) && !/onWatchOff|saveWatch|openSheet|class="sheet"/.test(ent.sx + ent.sj) && /require\('\.\/watch\.js'\)/.test(ent.sj) && /require\('\.\/watch\.js'\)/.test(ent.rj) && /Object\.assign\(\{[\s\S]*\}, WATCH\.methods\)/.test(ent.rj) && /"navigationBarTitleText": "提醒"/.test(ent.rjson) && /"settings",\s*"remind"/.test(ent.app), tag + '6 设置页只留跳转行，提醒页注册在 aitrade 分包并共用 watch.js（不复制）');
  ok('5', /\.sheet\{/.test(ss) && /\.chip\.on\{/.test(ss) && /\.lite \.sheet\{/.test(ss) && /\.wnote\{/.test(as) && /\.lite \.wnote\{/.test(as), tag + '5 样式＋ .lite 降级帧');
}
(() => {
  console.log('\n【d1965】J05 提醒页面');
  const a = [R('aitrade/watch.js'), R('aitrade/remind.wxml'), R('aitrade/remind.wxss'), R('aiask/index.js'), R('aiask/index.wxml'), R('aiask/index.wxss')];
  suite('', ...a);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, i, f, t) => {
    const b0 = K.badN(), log = console.log, lines = [], b = a.slice();
    if (a[i].indexOf(f) < 0) { log('  ❌ 反证目标找不到：' + name); K.resetBad(b0); ok('r', false, name); return; }
    b[i] = a[i].replace(f, t);
    console.log = x => lines.push(x);
    try { suite('', ...b); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('去掉 ✦ 图标', 1, '<view class="wic"><text>✦</text></view>', '');
  rev('开关不删这条', 0, 'x.specKey !== k', 'x.specKey === k');
  rev('保存不带令牌', 0, 'actionToken: tk.actionToken, bizKey: tk.bizKey', 'bizKey: tk.bizKey');
  rev('卡片不分已读', 3, 'filter(x => !x.read)[0]', 'filter(x => true)[0]');
  rev('去掉 lite 降级', 5, '.lite .wnote{', '.xx .wnote{');
  // 入口／分包／共用的反证：改 ENT 副本
  const revE = (name, k, f, t) => {
    const b0 = K.badN(), log = console.log, lines = [], e = Object.assign({}, ENT);
    if (ENT[k].indexOf(f) < 0) { log('  ❌ 反证目标找不到：' + name); K.resetBad(b0); ok('r', false, name); return; }
    e[k] = ENT[k].replace(f, t);
    console.log = x => lines.push(x);
    try { suite('', ...a, e); } catch (er) { lines.push('  ❌ 抛错 ' + er.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  revE('设置页入口不跳转', 'sj', "'/pages/aitrade/remind'", "'/pages/aitrade/settings'");
  revE('提醒页没注册进分包', 'app', '"settings",\n        "remind"', '"settings"');
  revE('提醒页不共用 watch.js', 'rj', "require('./watch.js')", "require('./xx.js')");
  revE('设置页又画回抽屉', 'sx', '<view class="grp" wx:if="{{wOn}}">', '<view class="sheet"></view><view class="grp" wx:if="{{wOn}}">');
  K.done('d1965');
})();
