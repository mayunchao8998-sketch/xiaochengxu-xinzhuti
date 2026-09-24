const d = require('./data.js');
module.exports = {
  title: 'stock 看板 · 撤掉「今日要点」AI 卡之后',
  intro: '<div class="x-intro"><h1>看板撤卡后的收口</h1><p>「今日要点」那张 AI 卡已撤（2026-09-18）。看「今日进出」车道和下面「进货价趋势」之间的间距，有没有留空或孤立分隔线。</p></div>',
  rows: [
    ['库管', '看板', 'keeper', [['stock', '撤卡后']]],
    ['领导', '看板', 'boss',   [['stock', '撤卡后']]],
  ],
  keeper: d.keeper,
  boss: d.boss,
};
