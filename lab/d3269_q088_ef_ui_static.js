// -*- coding: utf-8 -*-
// d3269 · 问088 L374～L380／L382／L389／L393／L394／L395／L399：问 AI 页界面静态核对＋重答版本切换。
// 控件与数格都在模板里；不写说明性灰字；热区 ≥88rpx；半屏、全屏、录音有降级帧；插件与话筒触摸事件齐。反证：撤掉任一处断言变红。
const L = require('./lib_d313x');
const W = 'miniprogram/pages/aiask/index.wxml', C = 'miniprogram/pages/aiask/index.wxss', A = 'miniprogram/app.json';
L.mutate({
  nomic: [W, 'bindtouchstart="recStart"', ''],
  nofold: [W, '<view class="jobr in-flow" wx:if="{{job && jobRun}}">', '<view class="jobr in-flow" wx:if="{{job && jobRun}}"><view class="jfh" bindtap="jobFoldTap"><text>已完成（项）</text><text>总数（项）</text></view>'],
  noproc: [W, 'bindtap="procFold"', ''],
  nodetail: [W, 'bindtap="detailPick"', ''],
  badgrid: [C, '.lite .qgrid{', '.zzq{ width:690rpx; }\n.lite .qgrid{'],
  nolite: [C, '.lite .qgrid{', '.xx .qgrid{'],
  noplug: [A, '"WechatSI"', '"Other"'],
  smallhot: [C, '.qback::after{ content:\'\'; position:absolute; top:-12rpx; bottom:-12rpx;', '.qback::after{ content:\'\'; position:absolute; top:0; bottom:0;']
});
const w = L.src(W), c = L.src(C), a = L.src(A);
L.ok(/<view class="xsh">详略<\/view>/.test(w) && /bindtap="detailPick"/.test(w) && !/bindtap="detailOpen"/.test(w), '1 详略档位在「＋」半屏里（问438 并入），顶栏不再有独立入口');
L.ok(/排队（条）/.test(w) && /bindtap="qBack"/.test(w) && /发送中/.test(w) && /item\.st === 'send' \? 'off'/.test(w), '2 排队数格带单位，每条有「取回」，发送中置灰');
L.ok(/bindtap="delAtt"/.test(w) && /bindtap="refAtt"/.test(w) && /class="mchip"/.test(w), '3 图 N 芯片：待发条可删可引用，气泡里带序号');
L.ok(/bindtouchstart="recStart"/.test(w) && /bindtouchend="recEnd"/.test(w) && /bindtouchmove="recMove"/.test(w) && /rec === 'wait' \? '识别中'/.test(w), '4 话筒按住录音：触摸事件齐、有识别中态');
L.ok(/"plugins"/.test(a) && /"WechatSI"/.test(a), '5 app.json 声明语音插件');
const jj = L.src('miniprogram/pages/aiask/index.js');
L.ok(/k === 'deep'\) \{ this\.toggleDeep\(\)/.test(jj) && /k === 'mode'\) \{ this\.modeOpen\(\)/.test(jj) && /预计耗时（秒）/.test(w) && /已等待（秒）/.test(w) && /占用额度（次）/.test(w), '6 深度查证开关、档位胶囊；多想时显示预计耗时与已等待，档位列占用额度');
L.ok(/第几次|rgrid/.test(w) && /倒计时（秒）|retry\.cells/.test(w) && />\{\{item\.rcells \? '重新提问' : '重试'\}\}</.test(w) && /bindtap="stopAsk"/.test(w), '7 重试数格＋停止；用完后按钮写「重新提问」');
L.ok(/k === 'full'\) \{ this\.fullOpen\(\)/.test(jj) && /bindkeyboardheightchange="fullKb"/.test(w) && /bindtap="fullSend"/.test(w) && /class="fulle"/.test(w), '8 全屏编辑：入口、键盘高度、右上发送');
L.ok(/bindtap="rmEdit"/.test(w) && /bindtap="rmCancel"/.test(w) && /已取消/.test(w) && /重新设置/.test(w) && /title="编辑提醒"/.test(w), '9 提醒回显：编辑、取消提醒、已取消后可重新设置');
L.ok(/title="过程"/.test(w) && !/bindtap="procOpen"/.test(w) && /次数（次）/.test(w) && /用时（秒）/.test(w) && /bindtap="procFold"/.test(w), '10 过程：只在服务端给了且有权限时显示，数格带单位，可折叠');
{ const jb = w.slice(w.indexOf('class="jobr in-flow"'), w.indexOf('class="wait ')); L.ok(!/jobFoldTap|jfh|已完成（项）|总数（项）/.test(jb) && /wx:for="\{\{job\.steps\}\}"/.test(jb) && /jrd jrd-\{\{item\.s\}\}/.test(jb) && /进行中\.\.\./.test(jb) && !/wx:if="\{\{!jobFold\}\}"/.test(jb), '11 任务清单（J09 定稿②）：只留步骤行，无表头数格、不折叠'); }
L.ok(/title="回答详略"/.test(w) && /额度不足/.test(w) && /title="回答方式"/.test(w), '12 详略半屏、回答方式半屏');
// 规矩
const added = w.slice(w.indexOf('2026-10-19 问088 E/F：回答方式'));
L.ok(!/·/.test(added) && !/class="[^"]*hint/.test(added), '13 新增界面不用「·」串数字，没有说明性灰字');
const css = c.slice(c.indexOf('2026-10-19 问088 E/F 组'));
L.ok(/\.lite \.qgrid\{/.test(css) && /\.lite \.achip\{/.test(css) && /\.lite \.rmd\{/.test(css) && /\.lite \.xsr\{/.test(css) && /\.lite \.fulle\{/.test(css), '14 各新块有 .lite 降级帧');
const bad = []; (css.match(/(?<=[{;\s])(?:width|height|margin|padding|top|bottom|left|right|min-height|min-width|line-height)[a-z-]*:[^;{}]*rpx/g) || []).forEach(s => { (s.match(/-?\d+(?:\.\d+)?rpx/g) || []).forEach(v => { const n = Math.abs(parseFloat(v)); if (n && n % 8 !== 0 && n % 4 !== 0 && n !== 686) bad.push(s); }); });
L.ok(bad.length === 0, '15（686＝750 减两侧页边 32，是页边规矩推出的整宽，其余都须 4pt 网格）新样式 rpx 都在 4pt 网格上 ' + bad.slice(0, 3).join(' | '));
L.ok(/\.qback::after\{[^}]*top:-12rpx; bottom:-12rpx/.test(css) && /\.acx::after\{[^}]*top:-24rpx/.test(css) && /\.xsr\{[^}]*min-height:96rpx/.test(css) && /\.rday\{[^}]*height:88rpx/.test(css), '16 热区不小于 88rpx（小钮用伪元素外扩）');
L.ok(/\.fulh\{[^}]*safe-area-inset-top/.test(css) && /\.fult\{[^}]*safe-area-inset-bottom/.test(css) && /\.recv\{[^}]*safe-area-inset-bottom/.test(css), '17 全屏编辑、录音浮层让出安全区');
L.ok(!/pages\/wxtask/.test(w + css), '18 没碰冻结区');
// L399 重答版本切换
const F = 'miniprogram/pages/aiask/index.js';
const { loadPage } = require('./_n15_fake.js');
const { pg } = loadPage(F, { role: 'boss' });
pg.setData({ msgs: [{ id: 'a1', who: 'ai', vg: 'g', vi: 1, vc: 3, vis: true }, { id: 'a2', who: 'ai', vg: 'g', vi: 2, vc: 3, vis: false }, { id: 'a3', who: 'ai', vg: 'g', vi: 3, vc: 3, vis: false }], thinking: false, typing: false });
pg.switchVer({ currentTarget: { dataset: { id: 'a1', d: 1 } } });
L.ok(pg.data.msgs.filter(m => m.vis).map(m => m.id).join() === 'a2' && pg.data.actsId === 'a2', '19 切到 2/3：只显示第二版');
pg.switchVer({ currentTarget: { dataset: { id: 'a2', d: 1 } } });
pg.switchVer({ currentTarget: { dataset: { id: 'a3', d: 1 } } });
L.ok(pg.data.msgs.filter(m => m.vis).map(m => m.id).join() === 'a3', '20 3/3 再往后不越界');
pg.setData({ thinking: true }); pg.switchVer({ currentTarget: { dataset: { id: 'a3', d: -1 } } });
L.ok(pg.data.msgs.filter(m => m.vis).map(m => m.id).join() === 'a3', '21 回答中不能切版');
L.ok(/\{\{item\.vi\}\}\/\{\{item\.vc\}\}/.test(w) && /item\.vc > 1/.test(w), '22 版本标签 1/2、3/3，只有一版不出');
L.done(__filename, { nomic: 1, nofold: 1, noproc: 1, nodetail: 1, badgrid: 1, nolite: 1, noplug: 1, smallhot: 1 });
