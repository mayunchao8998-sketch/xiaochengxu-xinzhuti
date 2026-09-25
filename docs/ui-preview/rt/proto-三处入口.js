// 2026-09-25 云会话设计：「三处页面入口」规格的预览原型（规格-三处页面入口-小签-出库单更多-重拍选组-20260925.md）。
// 只在一份 miniprogram 副本上打补丁，给 render2.js 出「改后」帧用；不碰仓库里的 miniprogram/。
//   node proto-三处入口.js <代码快照的 miniprogram 目录> <输出目录>
//   MP_ROOT=<输出目录> node render2.js <out.html> ./flow102-预览三处入口.js   （改后）
//   MP_ROOT=<代码快照的 miniprogram 目录> node render2.js <out.html> ./flow102-预览三处入口.js   （改前）
// 每处补丁找不到锚点就报错退出——代码改了、原型没跟上时不许静默出一张「看着正常」的图。
const fs = require('fs'), path = require('path');
const [src, dst] = process.argv.slice(2);
if (!src || !dst) throw new Error('用法：node proto-三处入口.js <src miniprogram> <dst>');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
function patch(rel, pairs) {
  const f = path.join(dst, rel); let s = fs.readFileSync(f, 'utf8');
  for (const [a, b, all] of pairs) {
    if (s.indexOf(a) < 0) throw new Error(rel + ' 找不到锚点：' + a.slice(0, 60));
    s = all ? s.split(a).join(b) : s.replace(a, b);
  }
  fs.writeFileSync(f, s);
}

// ── 一、详情 ② 状态行：.st1 和 .st2 之间加小签条（1.2）──
const ST2 = '    <view class="st2" wx:if="{{stRow.line2}}">{{stRow.line2}}</view>';
const FLAGS = '    <view class="stflags" wx:if="{{stFlags.length}}"><view class="stflag {{item.tap ? \'tap\' : \'\'}}" wx:for="{{stFlagsShown}}" wx:key="key"><view class="fdot {{item.tone}}" wx:if="{{item.tone}}"></view><text>{{item.label}}</text></view><view class="stflag" wx:if="{{stFlagsMore}}"><text>+{{stFlagsMore}}</text></view></view>\n';
patch('pages/detail/index.wxml', [[ST2, FLAGS + ST2, true]]);

// ── 二、出库单「更多」：退回补充展开（2.1 第 3 行）──
const MORE_BLOCK = '  <block wx:if="{{moreKey}}">\n    <view class="seald" wx:if="{{moreKey === \'waive\'}}">';
const BACK = '  <block wx:if="{{moreKey === \'back\'}}">\n'
  + '    <view class="bkseg"><text class="bksi {{bkTo === \'wx\' ? \'on\' : \'\'}}">闻喜库重拍</text><text class="bksi {{bkTo === \'sales\' ? \'on\' : \'\'}}">业务经理补资料</text></view>\n'
  + '    <view class="c8chips"><text class="c8chip {{item.on ? \'on\' : \'\'}}" wx:for="{{bkTypes}}" wx:key="t">{{item.t}}</text></view>\n'
  + '    <view class="c8chips" wx:if="{{bkTrucks.length}}"><text class="c8chip {{item.on ? \'on\' : \'\'}}" wx:for="{{bkTrucks}}" wx:key="t">{{item.t}}</text></view>\n'
  + '    <view class="c8chips" wx:if="{{bkGroups.length}}"><text class="c8chip {{item.on ? \'on\' : \'\'}}" wx:for="{{bkGroups}}" wx:key="t">{{item.t}}</text></view>\n'
  + '    <textarea class="fixwhy" maxlength="60" value="{{moreWhy}}" placeholder="说明" placeholder-class="sph" />\n'
  + '  </block>\n';
patch('pages/detail/index.wxml', [
  [MORE_BLOCK, BACK + '  <block wx:if="{{moreKey && moreKey !== \'back\'}}">\n    <view class="seald" wx:if="{{moreKey === \'waive\'}}">'],
  ["{{moreBusy ? '提交中…' : (moreKey === 'waive' ? '确认放行' : '确认关闭')}}", "{{moreBusy ? '提交中…' : (moreKey === 'back' ? '退回' : (moreKey === 'waive' ? '确认放行' : '确认关闭'))}}"],
  ["{{moreBusy || !moreWhy ? 'off' : ''}}", "{{moreBusy || !moreWhy || (moreKey === 'back' && !bkOk) ? 'off' : ''}}"],
]);
fs.appendFileSync(path.join(dst, 'pages/detail/index.wxss'), `
/* 原型（规格-三处页面入口 1.2）：小签——L3 浅灰胶囊，颜色只在左边圆点上；告知类无点 */
.stflags{ display:flex; flex-wrap:nowrap; overflow:hidden; margin:8rpx 0 0 28rpx; }
.stflag{ display:flex; align-items:center; flex-shrink:0; margin-right:12rpx; padding:6rpx 18rpx; border-radius:999rpx; font-size:22rpx; line-height:1.4; color:var(--gray); background:rgba(118,112,104,.12); }
.stflag.tap:active{ opacity:.6; }
.fdot{ width:8rpx; height:8rpx; border-radius:50%; margin-right:8rpx; }
.fdot.bad{ background:var(--red); }
.fdot.warn{ background:var(--warnfg); }
/* 原型（2.1）：退回补充两段——L3 灰轨道 + 白色选中块 */
.bkseg{ display:flex; margin:20rpx 0 4rpx; padding:6rpx; border-radius:20rpx; background:rgba(118,112,104,.12); }
.bksi{ flex:1; text-align:center; padding:14rpx 0; font-size:26rpx; color:var(--gray); border-radius:16rpx; }
.bksi.on{ color:var(--ink); font-weight:600; background:#FFFFFF /* PURE-OK 分段控件选中块实白（同 add .seg-btn.on） */; box-shadow:0 6rpx 20rpx rgba(60,50,40,.12); }
`);

// ── 三、planexport 提货卡：「撤销确认」→「同意重拍」，就地展开四组胶囊（3.1）──
const OLD_AGREE = '<text class="pbtn ghost mini" data-id="{{p._id}}" data-truck="{{p.retakeReq.truck}}" catchtap="agreeRetake">撤销确认</text>';
patch('pages/planexport/index.wxml', [[OLD_AGREE,
  '<text class="pbtn ghost mini {{p.rtOpen ? \'on\' : \'\'}}" data-id="{{p._id}}" data-truck="{{p.retakeReq.truck}}" catchtap="agreeRetake">同意重拍</text>'],
  ['          <text class="pbtn ghost mini" data-id="{{p._id}}" data-truck="{{p.retakeReq.truck}}" catchtap="refuseRetake">不同意</text>\n        </view>',
   '          <text class="pbtn ghost mini" data-id="{{p._id}}" data-truck="{{p.retakeReq.truck}}" catchtap="refuseRetake">不同意</text>\n        </view>\n'
   + '        <block wx:if="{{p.rtOpen}}"><view class="rtg"><text class="rtc {{g.on ? \'on\' : \'\'}}" wx:for="{{p.rtGroups}}" wx:for-item="g" wx:key="t">{{g.t}}</text></view>'
   + '<view class="pbtn main {{p.rtN ? \'\' : \'off\'}}">同意重拍 · {{p.rtN}} 组</view></block>']]);
fs.appendFileSync(path.join(dst, 'pages/planexport/index.wxss'), `
/* 原型（规格-三处页面入口 3.1）：四组胶囊，同 detail .c8chip */
.rtg{ display:flex; flex-wrap:wrap; margin:20rpx 0 4rpx; }
.rtc{ margin:0 14rpx 14rpx 0; padding:14rpx 24rpx; border-radius:999rpx; font-size:26rpx; color:var(--ink2); background:rgba(118,112,104,.10); }
.rtc.on{ color:var(--ondark); background:var(--ink); }
.pbtn.mini.on{ color:var(--ondark); background:var(--ink); }
`);
console.log('ok', dst);
