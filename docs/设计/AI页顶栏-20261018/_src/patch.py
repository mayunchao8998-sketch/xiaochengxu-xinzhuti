# -*- coding: utf-8 -*-
import io
d='after/pages/aiask/'
w=io.open(d+'index.wxml',encoding='utf-8').read()
old_tag='    <view class="incogtag" wx:if="{{incog}}">无痕</view>\n'
assert old_tag in w
row='''    <view class="chathd">
      <view class="hdb" bindtap="goHist" aria-role="button" aria-label="历史会话"><view class="gi hi"></view></view>
      <view class="hdr">
        <view class="hdb {{incog ? 'on' : ''}}" wx:if="{{role !== 'guest'}}" bindtap="toggleIncog" aria-role="button" aria-label="{{incog ? '关闭无痕' : '开启无痕'}}"><view class="gi"></view><text class="hdt" wx:if="{{incog}}">无痕</text></view>
        <view class="hdb hdw" wx:if="{{msgs.length}}" bindtap="newChat" aria-role="button"><text class="hdt">新对话</text></view>
      </view>
    </view>
'''
w=w.replace(old_tag,row)
old_else='''    <block wx:else>
      <view class="chathd"><text class="newc" bindtap="newChat">新对话</text></view>
    </block>
'''
assert old_else in w
w=w.replace(old_else,'')
g1='''      <view class="ghost {{incog ? 'on' : ''}}" bindtap="toggleIncog" aria-role="button" aria-label="{{incog ? '关闭无痕' : '开启无痕'}}"><view class="gi"></view></view>
      <view class="ghost hbtn" bindtap="goHist" aria-role="button" aria-label="历史会话"><view class="gi hi"></view></view>
'''
assert g1 in w
w=w.replace(g1,'')
io.open(d+'index.wxml','w',encoding='utf-8').write(w)
s=io.open(d+'index.wxss',encoding='utf-8').read()
s+='''
/* 问081：顶部一排＝左历史、右无痕＋新对话；三个同一套液态玻璃 .hdb；输入栏上方不再有悬浮钮 */
.chathd{ display:flex; align-items:center; justify-content:space-between; padding:8rpx 0; }
.page.incog .chathd{ padding-right:0; }
.hdr{ display:flex; align-items:center; }
.hdr .hdb + .hdb{ margin-left:16rpx; }
.hdb{ position:relative; box-sizing:border-box; height:72rpx; min-width:72rpx; padding:0 18rpx; /* GRID-OK 36rpx 图标居中成 72rpx 圆 */ border-radius:36rpx; display:flex; align-items:center; justify-content:center; font-size:26rpx; line-height:72rpx; color:var(--ink2);
  background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.46)); backdrop-filter:blur(16px) saturate(1.6); -webkit-backdrop-filter:blur(16px) saturate(1.6);
  box-shadow:inset 0 3rpx 0 rgba(255,255,255,.95), inset 0 0 0 2rpx rgba(255,255,255,.55), inset 8rpx 0 8rpx -6rpx rgba(255,255,255,.9), inset -8rpx 0 8rpx -6rpx rgba(255,255,255,.9), inset 0 -10rpx 14rpx -10rpx rgba(60,76,68,.16), 0 0 0 1rpx rgba(60,50,40,.10), 0 8rpx 22rpx -6rpx rgba(40,30,20,.16); }
.hdb::after{ content:''; position:absolute; top:-8rpx; bottom:-8rpx; left:-8rpx; right:-8rpx; }
.hdb.on{ padding:0 24rpx; }
.hdb.hdw{ padding:0 32rpx; }
.hdb .gi + .hdt{ margin-left:8rpx; }
.hdb .gi{ width:36rpx; height:36rpx; background-size:contain; background-position:center; background-repeat:no-repeat; }
.hdb .gi:not(.hi){ background-image:url("data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23464C52' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 21V11a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2z'/%3E%3Ccircle cx='9.5' cy='11' r='.6' fill='%23464C52'/%3E%3Ccircle cx='14.5' cy='11' r='.6' fill='%23464C52'/%3E%3C/svg%3E"); }
.hdb .gi.hi{ background-image:url("data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23464C52' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='8.5'/%3E%3Cpath d='M12 7.5V12l3 2'/%3E%3C/svg%3E"); }
.welcome{ padding-top:8rpx; }
.page.incog .hdb{ color:#F1F2F4; background:linear-gradient(180deg,rgba(255,255,255,.24),rgba(255,255,255,.10)); backdrop-filter:blur(16px) saturate(1.4); -webkit-backdrop-filter:blur(16px) saturate(1.4);
  box-shadow:inset 0 2rpx 0 rgba(255,255,255,.30), inset 0 0 0 2rpx rgba(255,255,255,.18), inset 8rpx 0 8rpx -6rpx rgba(255,255,255,.14), inset -8rpx 0 8rpx -6rpx rgba(255,255,255,.14), 0 8rpx 22rpx -6rpx rgba(0,0,0,.30); }
.page.incog .hdb.on{ background:linear-gradient(180deg,rgba(255,255,255,.36),rgba(255,255,255,.18)); }
.page.incog .hdb .gi{ filter:invert(1) brightness(1.6); }
.page.v8.lite .hdb{ background:#FAF8F4; border:1rpx solid #D9D5CC; box-shadow:none; backdrop-filter:none; -webkit-backdrop-filter:none; }
.page.v8.incog.lite .hdb{ background:#4A4E55; border:1rpx solid #5C6068; box-shadow:none; }
'''
io.open(d+'index.wxss','w',encoding='utf-8').write(s)
print('ok')
