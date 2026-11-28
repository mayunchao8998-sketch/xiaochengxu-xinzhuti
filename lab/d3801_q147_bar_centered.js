// d3801 · 问377 改回单行细条后钉：见下方换钉。原 问147-1 输入条居中（10-29 补上下：单行居中、多行贴底）：.bar 左右内距相等；加号钮、发送钮同为热区 88rpx（问300 拿掉上一问钮）。
// 正例＋反证（造旧写法 左40右16／发送钮80 应失败）。末行「共 N 项，通过 M，失败 K」
'use strict';
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const path = require('path'), fs = require('fs');
const S = 'miniprogram/pages/aiask/index.wxss';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const W0 = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.wxml'), 'utf8');
const J0 = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
function suite(s, W = W0, J = J0) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  const bar = (s.match(/\n\.bar\{[^\n]*/) || [''])[0];
  const pm = bar.match(/padding:\s*(\d+)rpx\s+(\d+)rpx\s+(\d+)rpx\s+(\d+)rpx/);
  put(pm && pm[2] === pm[4], '.bar 左右内距相等');
  put(pm && pm[1] === pm[3] && +pm[2] % 8 === 0, '.bar 上下内距相等且左右为 8 的倍数');
  const sz = re => { const m = (s.match(re) || [''])[0].match(/width:(\d+)rpx;\s*height:(\d+)rpx/); return m ? m[1] + 'x' + m[2] : ''; };
  // 10-29 审核换钉：问173 规格（晚于问147-1）定发送钮 64 圆；改钉「看得见的 64、::after 外扩后热区 ≥88」，热区要求不放松
  const ax = (s.match(/\n\.sendb::after\{[^\n]*/) || [''])[0], ex = ['top', 'bottom', 'left', 'right'].map(k => +((ax.match(new RegExp(k + ':-(\\d+)rpx')) || [])[1] || 0));
  put(sz(/\n\.sendb\{[^\n]*/) === '64x64' && /position:absolute/.test(ax) && 64 + ex[0] + ex[1] >= 88 && 64 + ex[2] + ex[3] >= 88, '发送钮 64 圆、热区 ≥88（问173）');
  put(sz(/\n\.plusb\{[^\n]*/) === '88x88', '加号钮 88x88');
  put(!/\.prevb|\.previ/.test(s), '样式里没有上一问钮（问300）');
  put(/align-items:center/.test(bar) && !/flex-end/.test(bar), '.bar 单行上下居中（＋、输入区、发送键同一水平中线）');
  // 问377 换钉（更严，推翻问316 两行式）：单行细条——.bar 不换行、整条最小高 96、圆角 48；.inp 与＋／发送同一行（flex:1、不设 order、不占满宽）、最小高 96、无缩放角；多行时工具钮贴底、输入区向上长
  put(!/flex-wrap/.test(bar) && /min-height:96rpx/.test(bar) && /border-radius:48rpx/.test(bar), '.bar 不换行、最小高 96、圆角 48（单行细条，问377）');
  const inp = (s.match(/\n\.inp\{[^\n]*/) || [''])[0];
  put(/flex:1/.test(inp) && !/order:/.test(inp) && !/width:100%/.test(inp) && /min-height:96rpx/.test(inp) && /resize:none/.test(inp), '.inp 与＋／发送同一行（flex:1、无 order、非满宽）、最小高 96、无缩放角（问377）');
  put(/\n\.bar\.multi\{\s*align-items:flex-end;/.test(s), '.bar.multi 多行时＋和发送贴底、输入区向上长');
  put(/class="bar [^"]*barMulti && input \? 'multi'/.test(W), 'wxml 按 barMulti 且有输入才挂 multi');
  put(/onLineChange\(\)\s*\{\s*this\.measureFoot\(\);[^\n]*arguments\[0\][^\n]*lineCount[^\n]*barMulti: n > 1/.test(J), 'onLineChange 先量悬浮条实高，再按行数切 barMulti');
  put(pm && +pm[1] === 0, '.bar 上下内距 0（单行高由 min-height:96 定，问377；高度天花板由 d4001 真渲染量）');
  return out;
}
const s0 = fs.readFileSync(path.join(__dirname, '..', S), 'utf8');
suite(s0).forEach(([c, m]) => ok(c, m));
const old = s0.rg('padding:0rpx 16rpx 0rpx 16rpx;', 'padding:0rpx 16rpx 0rpx 40rpx;'); ok(old !== s0, '反证1 注入锚点命中');
ok(suite(old).some(([c]) => !c), '反证：左40右16 旧写法应被抓');
const old2 = s0.rg('.sendb::after{ content:\'\'; position:absolute; top:-12rpx; bottom:-12rpx;', '.sendb::after{ content:\'\'; position:absolute; top:-4rpx; bottom:-4rpx;'); ok(old2 !== s0, '反证2 注入锚点命中');
ok(suite(old2).some(([c]) => !c), '反证：发送钮热区外扩缩到 4（72<88）应被抓');
const old3 = s0.rg('.bar{ min-height:96rpx; display:flex; align-items:center;', '.bar{ min-height:96rpx; display:flex; align-items:flex-end;');
ok(old3 !== s0 && suite(old3).some(([c]) => !c), '反证：单行仍贴底（10-29 真机上空下挤）应被抓');
ok(suite(s0, W0, J0.rg('barMulti: n > 1', 'barMulti: false')).some(([c]) => !c), '反证：不按行数切 multi 应被抓');
const old4 = s0.rg('.bar{ min-height:96rpx; display:flex;', '.bar{ min-height:96rpx; display:flex; flex-wrap:wrap;'); ok(old4 !== s0 && suite(old4).some(([c]) => !c), '反证：.bar 允许换行（两行式）应被抓');
const old5 = s0.rg('.inp{ flex:1; min-width:0;', '.inp{ order:-1; width:100%; min-width:0;'); ok(old5 !== s0 && suite(old5).some(([c]) => !c), '反证：.inp 改回 order:-1 width:100%（两行式）应被抓');
const old7 = s0.rg('.inp{ flex:1; min-width:0; min-height:96rpx;', '.inp{ flex:1; min-width:0; min-height:160rpx;'); ok(old7 !== s0 && suite(old7).some(([c]) => !c), '反证：单行输入区撑高到 160 应被抓');
const old6 = s0.rg('box-sizing:border-box; resize:none;', 'box-sizing:border-box; resize:both;'); ok(old6 !== s0 && suite(old6).some(([c]) => !c), '反证：缩放角放回应被抓');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
