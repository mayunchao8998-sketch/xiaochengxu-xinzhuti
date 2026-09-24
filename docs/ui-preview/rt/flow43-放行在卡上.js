// 提货页那张卡上新加的「放行 · 不再要盖章单」（2026-09-20）
//   cd docs/ui-preview/rt && node render2.js ../20260920-放行在卡上.html ./flow43-放行在卡上.js
// 问题：那张卡上已经有「上传库房出库单」（正路），再加一颗「放行」（例外路），
//       两颗都是 .pbtn ghost2 —— **同一个样式、上下紧挨**。挤不挤、会不会撞？
const D1 = require('./data.js');
const base = D1.keeper.planexport.data;
// 已导出、等传盖章单的那一张（data.js 那份 list 全是 exported:false，走的是另一个分支）
const CARD = {
  _id: 'w1', orderId: 'ow1', schemeCode: 'FA-0904-03', code: 'TH-0904-03', saleCode: 'XS-0904-03',
  customerName: '运城中铁建设', reviewBy: '马总', rt: '09-04 10:40', salesManager: '王磊',
  credit: false, payModeText: '先款后货', w: '37.439', exported: true,
  stage: { c: 'da', t: '已导出 · 等盖章出库单' },
  multiCar: false, carIndex: 1, carTotal: 1, truckNo: '晋M·C0916',
  rows: [
    { disp: 'Φ20 HRB400E 12m', grade: 'HRB400E', weightType: '理计', wText: '25.600', car: 0 },
    { disp: 'Φ22 HRB400E 12m', grade: 'HRB400E', weightType: '理计', wText: '11.839', car: 0 },
  ],
  cars: [{ name: '第 1 车', chip: '1 车', loadW: '37.439', loadN: 2, loadPct: 93,
           truck: '晋M·C0916', driver: '李建军', driverPhone: '13835912207', driverIdNo: '142729198506132217' }],
  hasWxPhotos: false, wbMulti: false, wbCars: [], wbMissText: '', retakeReq: null,
  wbRequired: true, wbDone: false, wbWaived: false,
};
const pg = (o, scroll) => ({ nav: '提货', scroll: scroll || 0,
  data: Object.assign({}, base, { lockedList: [], list: [CARD] }, o) });

module.exports = {
  title: '提货卡上的「放行」——和「上传库房出库单」撞不撞',
  intro: '<div class="x-intro"><h1>提货卡上再加一颗「放行 · 不再要盖章单」</h1>'
    + '<p>那张卡上本来已经有：状态点、客户、批准人、业务经理、付款方式、三行货、合计、'
    + '「提货申请单已导出」、<b>「上传库房出库单」</b>。<b>现在再加一颗「放行 · 不再要盖章单」。</b></p>'
    + '<p>验两件：① <b>挤不挤</b>；② <b>两颗会不会撞</b> —— 它们<b>用的是同一个样式 `.pbtn ghost2`、上下紧挨</b>，'
    + '而<b>一颗是正路（把盖章单传上去），一颗是例外路（不要这张单了）</b>。</p></div>',
  rows: [['库管视角的版面（放行那颗按运维/领导的权限渲）', '没有放行 / 有放行', 'keeper',
    [['planexport', '① 现在：只有「上传库房出库单」'],
     ['planexport#w', '② 加上之后：两颗一模一样，上下挨着']]]],
  keeper: {
    todo: 4,
    planexport:    pg({ canWaive: false }, 260),
    'planexport#w':pg({ canWaive: true }, 260),
  },
};
