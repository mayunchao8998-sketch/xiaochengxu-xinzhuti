// iOS 27 全量 A 类：**改前基线**（2026-09-20，趁那 52 处还没落抢拍）
//   cd docs/ui-preview/rt && node render2.js ../20260920-A类基线-改前.html ./flow47-A类基线.js
// 基线只能在改之前拍；改完再拍就只剩「改后」，对照图就成了单边的。
const D1 = require('./data.js');
const D2 = require('./data2.js');

// plan：照 flow39 那份（走页签进去、多车长表，正好覆盖 .pfixk/.numfld/.cbk/.pfixw/.pfixv/.dbb）
const car = (n,p) => ({ prov:'晋', plateBody:'MA'+(1000+n), driver:'李有福', driverPhone:'13700002222', driverIdNo:'', err:'',
  rows:[{ disp:'Φ14×12', spec:'Φ14×12', grade:'HRB400E', pieces:p, wText:'38.420', quoteText:'3980', catIndex:0 },
        { disp:'Φ16×12', spec:'Φ16×12', grade:'HRB400E', pieces:40, wText:'26.100', quoteText:'3960', catIndex:0 }] });
const plan = { gx:0, gy:0, loading:false, error:false, isStaff:false, isSalesRole:false,
  editPlanId:'', editCode:'', editMode:'change', mode:'multi', carCount:2, carCountInput:'2',
  cars:[car(1,60), car(2,55)],
  carTally:[{w:'64.520',amt:'256,700.00',over:false},{w:'64.520',amt:'256,700.00',over:false}],
  capTons:40, lockMode:false, payMode:'prepay', channel:'external', planType:'out',
  customerName:'', projectName:'台头化工园区建设', addrRegion:['山西省','运城市','闻喜县'],
  addrDetail:'化工园区 3 号门', planDate:'2026-09-21', deliver:'', fri:0, region:'运城', freight:80,
  freightLabels:['运城','临汾','太原'], freightNote:'', sumW:'193.560', sumAmt:'770,100.00', sumAll:'',
  noQuoteN:0, submitting:false, perr:'', stockErr:'', salesManager:'王建军', salesNames:['王建军'],
  payProofs:[], payUploading:false, imgErr:{}, plans:[], inbox:[], specNames:['Φ14×12','Φ16×12'],
  drvList:[], drvFocus:-1, drvField:'' };

const F = (nav, data, scroll, back, tabHide) => ({ nav, scroll: scroll||0, data,
  back: !!back, tabHide: !!tabHide });

module.exports = {
  title: 'iOS 27 全量 A 类 · **改前基线**（六页 / 覆盖 52 处里的 28 处）',
  intro: '<div class="x-intro"><h1>A 类控件 —— <b>改前基线</b></h1>'
    + '<p><b>为什么现在拍</b>：那 52 处还没落（六页的白描边计数 3/3/6/1/3/4，都还在）。'
    + '<b>基线只能在改之前拍</b> —— 改完再拍就只有「改后」，那组对照图是单边的、没法比。</p>'
    + '<p>要盯的两件（改后逐页对）：① <b>浅灰控件在玻璃卡上还看不看得出是控件</b>；'
    + '② <b>原来靠白色撑的层级有没有塌</b>（`wxtask` 的 `.wt-truck` 里还套着 `.wt-thumb`，那处最危险）。</p></div>',
  rows: [
    ['客户 · 提计划', 'plan 7 处', 'guest', [['plan', '① plan：选规格 / 件数吨数单价 / 只读行']]],
    ['库管 · 提货', 'planexport 7 处', 'keeper', [['planexport', '② planexport：粘贴框 / 车片 / 按钮']]],
    ['库管 · 出入库 + 我的', 'add 3 + mine 3', 'keeper',
      [['add', '③ add：导入条 / 结算提示'], ['mine', '④ mine：头像 / 用户块']]],
    ['闻喜库 · 提货任务', 'wxtask 4 处（**层级最危险**）', 'wenxi', [['wxtask', '⑤ wxtask：车卡里套缩略图']]],
  ],
  guest:  { todo:0, plan: F('提计划', plan, 900) },
  keeper: { todo:3,
    planexport: F('提货', D1.keeper.planexport.data, 300),
    add:        F('出入库', D1.keeper.add.data, 0),
    mine:       F('我的', D1.keeper.mine.data, 0) },
  wenxi:  { todo:0, wxtask: F('提货任务', D2.wenxi.wxtask.data, 200) },
};
