// -*- coding: utf-8 -*-
// 问136：领导周报「按规格」表固定列网格、「谁卖的」表头与数据行同一套列；375 宽下列宽总和不超（超出的走横滑，不裁数字）
const run = require('./_a7lib');
run('d3777 问136 周报表列宽', (rd, ok) => {
  const w = rd('pages/report/index.wxss'), x = rd('pages/report/index.wxml');
  const rule = sel => { const m = w.match(new RegExp('(?:^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\{([^}]*)\\}')); return m ? m[1] : ''; };
  const tr = rule('.tr');
  const cols = (tr.match(/grid-template-columns:([^;]+);/) || [, ''])[1].trim().split(/\s+/).map(s => parseInt(s, 10));
  const gap = parseInt((tr.match(/column-gap:(\d+)rpx/) || [, 0])[1], 10), pad = parseInt((tr.match(/padding:\d+rpx (\d+)rpx/) || [, 0])[1], 10);
  // 问965 E：规格表与谁卖的表三列一行表头（规格／出库（吨）／毛利（元））＋行尾 ›，列宽逐个钉死 1fr／176／200／32，卡内左右各 32rpx，不横滑
  const COLS = ['minmax(0,1fr)', '176rpx', '200rpx', '32rpx'];
  ok(tr.match(/grid-template-columns:([^;]+);/)[1].trim().split(/\s+/).join('|') === COLS.join('|') && cols.slice(1).every(n => n % 8 === 0), '规格表四列（名／吨／毛利／›）：' + cols.join('／'));
  ok(gap >= 16 && pad === 32, '规格表列间距 ' + gap + 'rpx ≥ 16，卡内左右各 ' + pad + 'rpx');
  const num = cols.slice(1).reduce((a, b) => a + b, 0) + gap * 3 + pad * 2;
  ok(686 - num >= 112, '名字列 ' + (686 - num) + 'rpx ≥ 112（375 宽去页边后一屏放下）');
  ok(/\.tbi\{[^}]*width:100%/.test(w) && /width:100%/.test(tr), '表与行占满卡宽，表头与数据行同一 .tr');
  ok(!/scroll-x/.test(x) && /<view class="tbs"><view class="tbi">/.test(x) && (x.match(/<view class="tbs"><view class="tbi">/g) || []).length === 2, '按规格、谁卖的都不进横向滚动区（问1184-03 已删集采去钱那块的规格表，剩两处）');
  ok(!/v\.cs\b|noMoney|集采分公司只看吨/.test(x), '问1184-03：集采去钱那块（v.cs／noMoney）已不存在，表数恰为 2 不是放宽');
  ok(/\.c\{[^}]*text-align:right[^}]*tabular-nums/.test(w) && /\.c0\{[^}]*text-align:left/.test(w), '数字列右对齐等宽数字，规格列左对齐');
  ok(/<text class="c0">规格<\/text><text class="c">出库（吨）<\/text><text class="c">毛利（元）<\/text>/.test(x) && /<text class="c0">业务经理<\/text>/.test(x), '表头：单位写进标签，一行不折，名列有标题');
  ok(/\.tr:not\(\.th\) \.c\{ ?font-size:var\(--fs-2\)/.test(w), '同列同字号（问962续）');
  const mr = (rule('.mr').match(/grid-template-columns:([^;]+);/) || [, 'a'])[1], bhm = (rule('.bhm').match(/grid-template-columns:([^;]+);/) || [, 'b'])[1];
  ok(mr === bhm && /128rpx 168rpx 136rpx 32rpx/.test(mr), '谁卖的表头与数据行共用同一套列：' + mr);
  ok(parseInt(mr.split(' ')[1], 10) + parseInt(mr.split(' ')[2], 10) + parseInt(mr.split(' ')[3], 10) + 32 + 32 + 64 + 112 <= 750, '谁卖的 375 宽下名字列≥112rpx，不挤');
}, [{ name: '表头列改回弹性百分比', fn: (f, t) => f === 'pages/report/index.wxss' ? t.replace('.bhm{display:grid;grid-template-columns:minmax(0,1fr) 128rpx 168rpx 136rpx 32rpx;', '.bhm{display:flex;') : t },
  // 问965 E 反证：横滑区塞回、数列压窄、名列拆成五列、表头文字加回折行，都必须红
  { name: '规格表塞回横滑区', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('<view class="tbs"><view class="tbi">', '<scroll-view scroll-x enable-flex class="tbs"><view class="tbi">') : t },
  { name: '集采去钱块放回', fn: (f, t) => f === 'pages/report/index.wxml' ? t + '<block wx:if="{{noMoney && v.cs}}"></block>' : t },
  { name: '数列压窄', fn: (f, t) => f === 'pages/report/index.wxss' ? t.replace('minmax(0,1fr) 176rpx 200rpx 32rpx', 'minmax(0,1fr) 176rpx 120rpx 32rpx') : t },
  { name: '规格表加回第五列', fn: (f, t) => f === 'pages/report/index.wxss' ? t.replace('minmax(0,1fr) 176rpx 200rpx 32rpx', 'minmax(0,1fr) 104rpx 104rpx 104rpx 152rpx') : t },
  { name: '卡内边距收回 8', fn: (f, t) => f === 'pages/report/index.wxss' ? t.replace('padding:24rpx 32rpx;width:100%;border-bottom:1rpx solid var(--sand-a3)', 'padding:24rpx 8rpx;width:100%;border-bottom:1rpx solid var(--sand-a3)') : t }]);
