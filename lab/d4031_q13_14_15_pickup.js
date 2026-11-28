// -*- coding: utf-8 -*-
// d4031 · 问13／14／15（10-31 定稿）提货页（真本 pages/planexport，工具页 pages/pickup-tool 由 lab/pgmod.py 生成）：
//   13 销售单面板表头「单价（元/吨）」一行放下（宽度够、nowrap），四列表头与数字列同宽；
//   14 封面票根「销售单」标签、已开销售结算单整卡：问1184-03 起不再有 noMoney 门（按单位去钱已删），断言钉「无门、照出」；
//   15 删说明性灰字：「按规定需经司机本人同意后填写」两处、「由业务经理或客户补齐司机后去提货」、
//      「要撤销请先联系业务经理撤销结算」、「上传后可开单」「发货后可开单」尾巴；非业务经理只留状态词「待补司机」。
//   反证：回写任一旧写法必须变红
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '../miniprogram');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
let fails = 0, total = 0;
const ok = (c, m, sink) => { total++; if (!c) sink.push(m); };
const PAGES = ['pages/planexport/index', 'pages/pickup-tool/index'];
function check(R) {
  const bad = [];
  PAGES.forEach(pg => {
    const w = R(pg + '.wxml').replace(/<!--[\s\S]*?-->/g, ''), c = R(pg + '.wxss');
    const tag = '[' + pg.split('/')[1] + '] ';
    // 14
    ok(/<view class="bp-sk"><text class="bp-k">销售单<\/text>/.test(w) && !/noMoney/.test(w), tag + '封面「销售单」标签应无 noMoney 门（问1184-03：按单位去钱已删，钱块照出）', bad);
    ok(/class="card donec[^"]*"[^>]*wx:if="\{\{doneList\.length\}\}"/.test(w) && !/noMoney/.test(w), tag + '「已开销售结算单」整卡应无 noMoney 门、照出（问1184-03）', bad);
    // 15
    ok(!/按规定需经司机本人同意后填写/.test(w) && !/class="idtip"/.test(w), tag + '残留「按规定需经司机本人同意后填写」', bad);
    ok(!/\.idtip\{/.test(c), tag + 'wxss 残留 .idtip 规则', bad);
    ok(!/补齐司机后去提货<\/view>/.test(w) && /wx:elif="\{\{p\.missing\}\}">待补司机</.test(w), tag + '锁卡非业务经理应只留状态词「待补司机」', bad);
    ok(!/要撤销请先联系业务经理/.test(w) && !/上传后可开单|发货后可开单/.test(w), tag + '残留说明性尾巴（撤销指引／可开单）', bad);
    // 13
    ok(/单价（元\/吨）/.test(w), tag + '表头「单价（元/吨）」不在', bad);
    const wp = +((c.match(/\.sc-p\{\s*width:(\d+)rpx/) || [])[1] || 0);
    ok(wp >= 168 && wp % 8 === 0, tag + '.sc-p 列宽应 ≥168rpx 且为 8 的倍数（实 ' + wp + '）', bad);
    ok(/\.saleh \.sc-w\s*,\s*\.saleh \.sc-p\s*,\s*\.saleh \.sc-a\s*\{[^}]*white-space:\s*nowrap/.test(c), tag + '销售单表头未设 nowrap', bad);
    ok(/\.sc-w\{\s*width:128rpx/.test(c), tag + '.sc-w 列宽应 128rpx', bad);
  });
  return bad;
}
const bad0 = check(real);
bad0.forEach(m => { fails++; console.log('❌ ' + m); });
console.log('提货页 13／14／15 检查：' + (bad0.length ? '红 ' + bad0.length : '全绿'));
const mut = (file, fn) => f => { const s = real(f); return f === file ? fn(s) : s; };
const P = 'pages/planexport/index', T = 'pages/pickup-tool/index';
const CP = [
  ['封面销售单加回 noMoney 门', mut(P + '.wxml', s => s.replace('<view class="bp-sk"><text class="bp-k">销售单', '<view class="bp-sk" wx:if="{{!noMoney}}"><text class="bp-k">销售单'))],
  ['工具页封面加回门', mut(T + '.wxml', s => s.replace('<view class="bp-sk"><text class="bp-k">销售单', '<view class="bp-sk" wx:if="{{!noMoney}}"><text class="bp-k">销售单'))],
  ['已开销售单整卡加回门', mut(P + '.wxml', s => s.replace('wx:if="{{doneList.length}}"', 'wx:if="{{!noMoney && doneList.length}}"'))],
  ['回写同意说明', mut(P + '.wxml', s => s.replace('保存司机车牌</view>', '保存司机车牌</view><view class="idtip">按规定需经司机本人同意后填写</view>'))],
  ['回写补齐司机说明', mut(T + '.wxml', s => s.replace('待补司机</view>', '由业务经理或客户补齐司机后去提货</view>'))],
  ['回写撤销指引', mut(P + '.wxml', s => s.replace('已开结算<', '已开结算，要撤销请先联系业务经理撤销结算<'))],
  ['回写可开单尾巴', mut(P + '.wxml', s => s.replace('库房出库单未上传<', '库房出库单未上传，上传后可开单<'))],
  ['表头列宽退回 136', mut(P + '.wxss', s => s.replace(/(\.sc-p\{\s*width:)\d+rpx/, '$1136rpx'))],
  ['表头撤 nowrap', mut(T + '.wxss', s => { const r = s.replace('.saleh .sc-a{white-space:nowrap;}', '.saleh .sc-a{}'); if (r === s) throw new Error('反证锚点失配：replace 前后文本相同'); return r; })],
];
CP.forEach(([n, R]) => { const b = check(R); total++; if (!b.length) { fails++; console.log('❌ 反证「' + n + '」未变红'); } else console.log('  反证「' + n + '」红 ' + b.length + ' 条'); });
console.log(fails ? '❌ d4031 失败 ' + fails : '✅ d4031 全部通过');
process.exit(fails ? 1 : 0);
