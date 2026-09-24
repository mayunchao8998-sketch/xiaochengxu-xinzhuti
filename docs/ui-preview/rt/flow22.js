// 检查点① 收尾出图：审批页(封账竖条+代行标+价差注同时出现 + 新增撤回申请卡) / 入库·出库改单页 / 闻喜库已传齐后重传链接不跟淡
const clone = o => JSON.parse(JSON.stringify(o));
// —— 审批 approve：reqs 三张卡各带一种标 ——
const dif = [
  { label:'销售单价', from:'3,500', to:'3,400', money:true, down:true, note:'↓100 元/吨 · 影响金额 −3,600 元' },
  { label:'司机', from:'张三', to:'李四' },
];
const req = (o) => Object.assign({ _id:o._id, orderId:o._id, typeText:'修改', isVoid:false, modeText:'出库', code:o.code, diffs:dif, reason:o.reason||'销售单价录错，应为 3,400 元/吨', times:1 }, o);
const approveData = { gx:0, gy:0, ready:true, boss:true, tab:'todo', total:3, plans:[], users:[], actives:[], done:[],
  reqs:[
    req({ _id:'a', code:'XS-0917-02', sealed:true, onBehalf:true, reason:'封账单 + 代行 + 价格改动三标齐' }),
    req({ _id:'b', code:'XS-0917-03', sealed:false, onBehalf:false }),
    req({ _id:'c', code:'TH-0916-05', typeText:'作废', isVoid:true, sealed:false, reason:'重复登记' }),
  ] };
// —— planapprove：撤回申请卡排最前 ——
const paData = { gx:0, gy:0, loading:false, error:'',
  withdraws:[{ _id:'w1', code:'JH-0918-01', byName:'张三（客户）', t:'09-18 14:02', w:'48.000', reason:'客户改主意了，这批先不提', hasExport:true }],
  list:[{ _id:'p1', code:'JH-0918-07', byName:'李磊', t:'09-18 10:30', customerName:'运城中铁建设', w:'37.600', canPass:true, lockMode:false }], done:[] };
// —— request 入库 / 出库 ——
const IN = { gx:0, gy:0, ready:true, type:'edit', isIn:true, sealedOnly:false, reason:'', code:'RK-0917-08', modeText:'入库',
  m:{ party:'供货单位', dateLabel:'到货日期', timeLabel:'卸车时间', ticketLabel:'建龙发货单号' },
  f:{ truck:'晋M·C0916', ticketNo:'SFN26089794', party:'山西建龙', driver:'王海', date:'2026-09-17', opTime:'10:30', note:'', warehouse:'承岳库' },
  items:[{ disp:'Φ16 HRB400E 12m', pieces:58, weight:'23.093' }], totalPieces:58, totalWeight:'23.093' };
const OUT = Object.assign(clone(IN), { isIn:false, code:'CK-0917-02', modeText:'出库',
  m:{ party:'客户名称', dateLabel:'发货日期', timeLabel:'装车时间', ticketLabel:'提货通知单号' },
  f:Object.assign(clone(IN.f), { party:'运城中铁建设', ticketNo:'TH-0917-02' }) });
// —— 闻喜库已传齐（done）：整卡看得出已完成，但「申请重传」那行不跟着淡 ——
const f11 = require('./flow11.js'); const wx = clone(f11.wenxi['wxtask#b']); wx.data.list[0].locked = true;
module.exports = { title:'检查点① 收尾', intro:'<div class="x-intro"><h1>检查点① 收尾</h1></div>',
  rows:[
    ['审批 approve', '封账标+代行标+价差注 同屏', 'x', [['approve', '三标齐']]],
    ['计划审批 planapprove', '撤回申请卡排最前', 'x', [['planapprove', '撤回申请']]],
    ['改单 request', '入库 / 出库 标签走映射', 'x', [['request#in','入库'],['request#out','出库']]],
    ['闻喜库 已传齐', '整卡淡、重传链接不淡', 'wenxi', [['wxtask#done','已传齐+申请重传']]],
  ],
  x:{ todo:0, approve:{ nav:'审批', data:approveData }, planapprove:{ nav:'计划审批', data:paData },
      'request#in':{ nav:'申请修改', data:IN }, 'request#out':{ nav:'申请修改', data:OUT } },
  wenxi:{ todo:0, 'wxtask#done':{ nav:'提货任务', data:wx.data } },
};
