// G22 + J40 出规格用：add 入口卡六个图标 / settle 两卡图标 / ai-card 长短标题
const add = { gx:0, gy:0, fromSettle:false, isKeeper:true, canPlan:false };
const settle = { gx:0, gy:0, isPurchase:true, isSales:false, fileName:'', stat:null, pre:null, settledList:[], todoItems:[], saleTodo:[] };
// ai-card 用 prices 页承载，塞长短两个标题
const pr = { gx:0, gy:0, loading:false, aiBand:{ text:'螺纹钢近五期挂牌价累计上行 120 元/吨，主因钢厂检修集中、到货偏紧；盘螺同步。', gen:'9 月 18 日 06:00', note:'AI 研判，需人工确认' } };
module.exports = { title:'G22 图标 / J40 ai-card', intro:'<div class="x-intro"><h1>G22 图标方向性 / J40 ai-card 长标题</h1></div>',
  rows:[
    ['add 入口卡', '6 个入口：导入/导出图标是否同形', 'x', [['add','入口图标']]],
    ['settle 两卡', 'iic-inv vs iic-simp', 'x', [['settle','上传/对账']]],
    ['ai-card 长标题', '现状会不会截', 'x', [['prices','价格走势预判（AI 研判）']]],
  ],
  x:{ todo:0, add:{ nav:'入库', data:add }, settle:{ nav:'结算', data:settle }, prices:{ nav:'指导价', data:pr } },
};
