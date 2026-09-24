const base = { gx:0,gy:0,loading:false,error:'',showForm:false,fromSettle:false,directOpen:false,
  canInImport:false,canOutImport:false,canPlan:false,canPlanExport:true,canArrival:true,
  planPool:0,planExport:3,todoItems:[],operator:'李库管',
  arrOpen:false,arrStart:'2026-09-19',arrEnd:'2026-09-20',arrErr:'',arrBusy:false,
  vfOpen:false,vfList:[] };
const ROWS=[{disp:'Φ14×12',grade:'HRB400E',pieces:60,wText:'38.420'},
            {disp:'Φ16×12',grade:'HRB400E',pieces:42,wText:'27.300'}];
const VF=p=>({ 'verify-sheet':{ show:true, loading:false, code:'JH-202609-012', party:'山西建龙实业',
  date:'2026-09-20', truck:'晋MA1234', rows:ROWS, left:2, photo:p, busy:false, err:'' } });
module.exports = { title:'第 6 组 · 核实到货弹层（全新，没人看过）',
  intro:'<div class="x-intro"><h1>第 6 组：核实到货 · <b>弹层（页签页上弹起，页签条退场）</b></h1>'
      + '<p>验三件：① 点开就是这一张单、没有列表让他选；② 货摆出来了、对着实物能核；'
      + '③ 没拍照时按钮是灰的。<b>库管是在库房里看这个——手上有灰、光线差、赶着装车。</b></p></div>',
  rows:[['库管','未拍照（按钮灰）/ 已拍照（按钮亮）','keeper',
    [['add','未拍照 —— 按钮该是灰的'],['add#p','已拍照 —— 按钮亮']]]],
  keeper:{ todo:4,
    add:{ nav:'出入库', tabHide:true, scroll:0, data:Object.assign({},base,{vfOpen:true}), comp:VF('') },
    'add#p':{ nav:'出入库', tabHide:true, scroll:0, data:Object.assign({},base,{vfOpen:true}),
      comp:VF('https://placehold.co/600x400/8a8578/ffffff?text=%E5%88%B0%E8%B4%A7%E5%AE%9E%E7%89%A9') } } };
