// A 类改前基线 · 第二批（2026-09-20）：第一批覆盖 6 页，这一批补剩下的
//   node render2.js ../20260920-A类基线-改前2.html ./flow48-A类基线2.js
const D1 = require('./data.js');
const D2 = require('./data2.js');
const INV = require('./flow34-第7组.js');     // 库存页那份现成数据
const IMP = require('./flow36-第11组.js');    // 一键导入那份现成数据
const F = (nav, data, scroll, back) => ({ nav, scroll: scroll||0, data, back: !!back });

module.exports = {
  title: 'A 类控件 · 改前基线 第二批（六页）',
  intro: '<div class="x-intro"><h1>A 类控件 —— <b>改前基线 · 第二批</b></h1>'
    + '<p>第一批覆盖了 `plan`/`planexport`/`detail`/`wxtask`/`add`/`mine` 六页 28 处。'
    + '这一批补 `inventory`/`import`/`list`/`settle`/`myplan`/`planapprove`。</p>'
    + '<p><b>拍之前逐页核过白描边还在</b>（13/5/3/3/2/1 处），**都还没改**。</p></div>',
  rows: [
    ['库管 · 库存 + 一键导入', 'inventory 13 · import 5', 'keeper',
      [['inventory', '① inventory：额度卡 / 对清单批量查'], ['import', '② import：落地卡']]],
    ['物采 · 结算 + 流水', 'settle 3 · list 3', 'purchase',
      [['settle', '③ settle：预结算 / 已结算'], ['list', '④ list：流水行']]],
    ['客户 · 我的计划', 'myplan 2', 'guest', [['myplan', '⑤ myplan：合计条 / 幽灵按钮']]],
    ['领导 · 审批', 'planapprove 1', 'boss', [['planapprove', '⑥ planapprove：按钮']]],
  ],
  keeper: { todo:3,
    inventory: F('库存', INV.keeper.inventory.data, 0, true),
    import:    F('一键导入', IMP.keeper.import.data, 0, true) },
  purchase:{ todo:2,
    settle: F('结算', D2.purchase.settle.data, 0),
    list:   F('流水', D2.purchase.list.data, 0) },
  // myplan：data2 里没有这一页的数据，自己摆一张带按钮的卡，
  // 否则 .mp-btn.ghost（「去修改」）渲不出来 —— 基线少一个控件就等于少一处对照。
  guest:  { todo:0, myplan: F('我的计划', {
    gx:0, gy:0, loading:false, error:false, previewing:false, seg:'live',
    cntAll:12, sumW:'412.300', cntLive:2,
    shown:[{ _id:'m1', code:'JH-20260919-003', tone:'amber', stText:'待业务经理确认',
      submitText:'09-19 提交', note:'', w:'81.000',
      chain:[{k:'提交',s:'done'},{k:'确认',s:'now'},{k:'审批',s:''},{k:'提货',s:''},{k:'完成',s:''}],
      action:'', nextText:'确认前你还可以改或撤', canCall:true, needHelp:false,
      salesName:'王建军', salesPhone:'13700001111',
      open:true, trucks:[{ plate:'晋M·A3721', driver:'李有福', phoneText:'137****2222',
        rows:[{ disp:'Φ14×12', grade:'HRB400E', pieces:60, wText:'38.420' }] }],
      canCancel:true, canLockAct:false, lockReady:false, withdrawReq:null }],
    plans:[] }, 0) },
  boss:   { todo:3, planapprove: F('审批', D1.boss.planapprove.data, 0) },
};
