// L3 收尾四件「改后」（2026-09-20 晚）。改前基线见 base49（flow19），
// 但 flow19 有 9 个目标元素没出镜 —— 这一份专门把它们摆出来。
const D1 = require('./data.js');
const D2 = require('./data2.js');

const car = (n, p) => ({ prov:'晋', plateBody:'MA'+(1000+n), driver:'李有福', driverPhone:'13700002222', driverIdNo:'', err:'',
  rows:[{ disp:'Φ14×12', spec:'Φ14×12', grade:'HRB400E', pieces:p, wText:'38.420', quoteText:'3980', catIndex:0 },
        { disp:'Φ16×12', spec:'Φ16×12', grade:'HRB400E', pieces:40, wText:'26.100', quoteText:'3960', catIndex:0 }] });
// 三车：.cbk 撤底之后「一辆车一块」还断不断得开 —— 代码 1 点名要看的那一帧
const plan3 = { gx:0, gy:0, loading:false, error:false, isStaff:false, isSalesRole:false,
  editPlanId:'', editCode:'', editMode:'change', mode:'multi', carCount:3, carCountInput:'3',
  cars:[car(1,60), car(2,55), car(3,48)],
  carTally:[{w:'64.520',amt:'256,700.00',over:false},{w:'64.520',amt:'256,700.00',over:false},{w:'58.300',amt:'231,400.00',over:false}],
  capTons:40, lockMode:false, payMode:'prepay', channel:'external', planType:'out',
  customerName:'', projectName:'台头化工园区建设', addrRegion:['山西省','运城市','闻喜县'],
  addrDetail:'化工园区 3 号门', planDate:'2026-09-21', deliver:'', fri:0, region:'运城', freight:80,
  freightLabels:['运城','临汾','太原'], freightNote:'', sumW:'251.860', sumAmt:'1,001,500.00', sumAll:'',
  noQuoteN:0, submitting:false, perr:'', stockErr:'', salesManager:'王建军', salesNames:['王建军'],
  payProofs:[], payUploading:false, imgErr:{}, plans:[], inbox:[], specNames:['Φ14×12','Φ16×12'],
  drvList:[], drvFocus:-1, drvField:'', kb:false };

// detail：一次把 alertack / wbscan / cmslot / trkadd 全摆出来
const det = { ready:true, gx:0, gy:0,
  o:{ isSale:true, mode:'out', truck:'晋M·C0916', weight:'37.600', party:'运城中铁建设',
      rows:[], ourLogi:true, saleSettled:false, code:'TH-0917-02' },
  logs:[], allLogs:false, showMore:false, chain:[], aiPlates:[], cfShow:false,
  alerts:['实发 94 件，计划 96 件','实发 37.600 吨，计划 38.420 吨'],
  alertsShown:['实发 94 件，计划 96 件','实发 37.600 吨，计划 38.420 吨'],
  alertsMore:0, alertAck:false, canApprove:true, ackBusy:false,
  wbOpen:true, wbBusy:false, wbFile:'', wbCars:[{truck:'晋M·C0916'}], wbTruck:'晋M·C0916',
  canCarMedia:true,
  cars:[{ truck:'晋M·C0916', head:'', tail:'', unload:'', tracks:[] }],
  waiveOpen:true, waiveWhy:'' };

const F = (nav, data, scroll, back, tabHide) => ({ nav, scroll: scroll||0, data, back: !!back, tabHide: !!tabHide });

module.exports = {
  title: 'L3 收尾四件 · **改后**（flow19 没出镜的那 9 处，这一份专门摆出来）',
  intro: '<div class="x-intro"><h1>L3 收尾四件 —— <b>改后</b></h1>'
    + '<p><b>基线情况要说清</b>：20:44 抢的那张基线（flow19）里，<b>detail 五处、planexport .wbscan、wxtask .wt-acts/.wt-btn.ghost、salesplan .btn-reject、mine 那一段共 9 个元素根本没画出来</b>——'
    + '当时只查了「html 里的 CSS 是不是改前的值」，没查「元素在帧里出没出镜」。<b>值对了，人没出镜。</b>'
    + '所以这 9 处<b>没有拍得到的改前图</b>，下面只判改后本身。<code>.cbk</code>/<code>.wt-truck</code>/<code>plan</code> 那几处基线是真的，另出真对照图。</p>'
    + '<p><b>代码 1 点名要看的三处</b>：① <code>.cbk</code> 撤底后<b>三车还断不断得开</b>；'
    + '② <code>.wt-acts</code> 撤底后<b>外圈描边 + 内部分隔线两种线会不会显乱</b>；'
    + '③ 切换页签视图那一段<b>整屏 + 滚到底</b>（块变高了，确认还能滚到「退出登录」）。</p></div>',
  rows: [
    ['客户 · 提计划（三车）', '.cbk 撤底 · 多车分组', 'guest', [['plan', '① plan：三车，看一辆车一块断不断得开'], ['plan#bot', '② plan：滚到底（留白 340→440）']]],
    ['闻喜库 · 提货任务', '.wt-truck / .wt-acts / .wt-btn.ghost', 'wenxi',
      [['wxtask', '③ wxtask：车卡'], ['wxtask#act', '④ wxtask：实发件数弹层（.wt-acts 两种线）']]],
    ['库管 · 流水详情 + 提货', 'detail 5 处 · planexport .wbscan', 'keeper',
      [['detail', '⑤ detail：知道了 / 扫磅单 / 照片格子'], ['detail#bot', '⑥ detail：轨迹 + 盖章原因'], ['planexport', '⑦ planexport：扫磅单']]],
    ['业务经理 · 计划池', 'salesplan .btn-reject', 'sales', [['salesplan', '⑧ salesplan：驳回（红描边已去、红字保留）']]],
    ['运维 · 设置弹层', '切换页签视图 —— 本轮新做', 'admin',
      [['mine', '⑨ mine：整屏'], ['mine#bot', '⑩ mine：滚到底，确认够得着「退出登录」']]],
    ['库管 · 装订', 'binder .save.ghost', 'keeper', [['binder', '⑪ binder：次按钮']]],
  ],
  guest: { todo:0, plan: F('提计划', plan3, 900), 'plan#bot': { nav:'提计划', data: plan3, scroll: 99999 } },
  wenxi: { todo:2,
    wxtask: F('提货任务', D2.wenxi.wxtask.data, 600),
    'wxtask#act': { nav:'提货任务', data: Object.assign({}, D2.wenxi.wxtask.data, { actOpen:true }) } },
  keeper: { todo:3,
    detail: F('单据详情', det, 0, true),
    'detail#bot': F('单据详情', det, 99999, true),
    planexport: F('提货', D1.keeper.planexport.data, 300),
    binder: F('装订清单', Object.assign({}, D1.keeper.mine.data, { canUse:true }), 300, true) },
  sales: { todo:2, salesplan: F('计划', D2.sales.salesplan.data, 200) },
  admin: { todo:0,
    mine: { nav:'我的', data: Object.assign({}, D1.keeper.mine.data, { isAdmin:true, setOpen:true }) },
    'mine#bot': { nav:'我的', sheetScroll: 99999, data: Object.assign({}, D1.keeper.mine.data, { isAdmin:true, setOpen:true }) } },
};
