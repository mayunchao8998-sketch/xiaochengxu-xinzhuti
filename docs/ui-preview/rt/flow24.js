// 检查点② 结构性改动出图：G28 list 四筛选chip / G11 detail 类型标签 / H23 myplan 分段+多车标 / H23 salesplan
const d = require('./data.js'), d2 = require('./data2.js');
const list = { gx:0, gy:0, loading:false, list:[{ _id:'1', code:'RK-0917', party:'山西建龙', mode:'in', w:'23.093', date:'09-17', flags:[] }], month:'2026-09', filter:'all', fltOpts:['all','noWeigh','unsettled','noInvoice'] };
const detail = { gx:0, gy:0, ready:true, o:{ code:'RK-0917-08', mode:'in', dateLabel:'到货日期', partyLabel:'供货单位', pieces:58, grade:'HRB400E', cost:'71,588', truck:'晋M·C0916' }, chain:[], stateLine:'', editInfo:null };
const myplan = { gx:0, gy:0, loading:false, error:'', seg:'live', cntLive:3,
  shown:[{ _id:'p1', code:'JH-0918-01', statusText:'待业务经理确认', open:false, trucks:[{truck:'晋M·A1'},{truck:'晋M·A2'}], w:'48.000' }] };
module.exports = { title:'检查点② 结构性改动', intro:'<div class="x-intro"><h1>检查点② · 结构性 10 条视觉</h1></div>',
  rows:[
    ['list · G28', '月份行下四个筛选 chip', 'x', [['list','筛选 chip']]],
    ['detail · G11', '假分段→单个类型标签', 'x', [['detail','类型标签']]],
    ['myplan · H23', '进行中/已完成分段 + 多车标', 'x', [['myplan','分段']]],
  ],
  x:{ todo:0, list:{ nav:'流水', data:list }, detail:{ nav:'单据详情', data:detail }, myplan:{ nav:'我的计划', data:myplan } },
};
