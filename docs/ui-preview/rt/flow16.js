const W3 = [
  { key:'week',  label:'本周经营', sub:'进货、销售和毛利' },
  { key:'stock', label:'今日库存', sub:'各规格在库吨数' },
  { key:'arrivals', label:'今日到货', sub:'今天到了几车、核实没有' },
];
const W5 = W3.concat([
  { key:'ask_report', label:'帮我写段汇报', sub:'把这周的经营情况写成一段话' },
  { key:'ask_market', label:'最近行情怎么看', sub:'螺纹、盘螺的走势和原因' },
]);
const base = w => ({ nav:'AI 助手', data:{ gx:0, gy:0, on:true, ready:true, msgs:[], welcome:w, small:false,
  greet:{ title:'我是山晋国贸智能体', sub:'小程序里的业务数据，都可以问我' }, quicks:[], input:'', typing:false } });
module.exports = {
  title:'AI 欢迎页：3 张卡 vs 5 张卡',
  intro:'<div class="x-intro"><h1>AI 欢迎页卡片数量</h1><p>用户 9-18 定过「提示太多，参考支付宝阿宝精简」，代码注释也写着「3 张推荐问题卡片」。放开行情/动笔类之后变成 5 张，看看首屏还放不放得下。</p></div>',
  rows: [['aiask 欢迎态','领导视角','x',[['aiask#w3','现在定的 3 张'],['aiask#w5','加两条之后 5 张']]]],
  x: { todo:0, 'aiask#w3': base(W3), 'aiask#w5': base(W5) },
};
