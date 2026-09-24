const AG = [
  { t: '本协议是你与山晋国际贸易（海南）有限公司（山西建投物资贸易有限公司控股子公司，以下简称"我们"）就使用"山晋国贸"小程序（以下简称"本小程序"）所订立的协议。请你在使用前仔细阅读。' },
  { h: '一、服务内容', t: '本小程序是企业内部厂边库的出入库、库存、结算与建龙进项发票管理工具，面向经审核的授权人员提供服务。未注册或未通过审核的访客，仅可浏览现货规格等公开信息，不能查看库存吨数、进出流水、结算与发票等业务数据。' },
  { h: '二、账号与审核', t: '使用完整功能需先注册，并经管理员审核通过后方可成为正式用户（库管、物采、业务经理、领导或客户）。你应填写真实的姓名等信息，妥善保管自己的账号，因保管不善造成的后果由你自行承担。' },
  { h: '三、使用规范', t: '你不得利用本小程序从事任何违法违规或损害我们及他人合法权益的行为；不得擅自抓取、复制、公开或向无关第三方泄露本小程序内的业务数据。' },
];
const lk = d => ({ nav: '查库存', data: Object.assign({ gx:0, gy:0, busy:false, fileName:'', done:false, rows:[], total:0, hit:0, error:'', aiTip:'' }, d) });

module.exports = {
  title: '漏走查四页 · browse / agreement / lookup',
  intro: '<div class="x-intro"><h1>漏走查的页面</h1><p>welcome、agreement、browse、lookup 在历次走查文档里几乎没被点到。这里先把能静态渲染的三页拉出来看。</p></div>',
  rows: [
    ['browse 未登录落地页', '微信审核会看这一页', 'x', [['browse', '首屏']]],
    ['agreement 协议页', 'navigateTo 进来', 'x', [['agreement', '用户服务协议']]],
    ['lookup 查库存', '各状态', 'x', [
      ['lookup#a', '初始'],
      ['lookup#b', '出错 + AI 提示'],
      ['lookup#c', '有结果'],
    ]],
  ],
  x: { todo: 0,
    browse: { nav: '山晋国贸', data: { gx:0, gy:0 } },
    agreement: { nav: '协议', data: { gx:0, gy:0, title:'用户服务协议', paras: AG } },
    'lookup#a': lk({}),
    'lookup#b': lk({ error:'清单里没认出钢筋规格，请确认表里有规格那一列', aiTip:'AI 看着像：Φ12 HRB400E 9m、Φ20 HRB400E 12m、Φ25 HRB400E 12m。把清单的规格写成这种格式再查（AI 生成，仅供参考）' }),
    'lookup#c': lk({ done:true, fileName:'中铁十二局9月用料清单', total:8, hit:5, rows:[
      { label:'Φ12 HRB400E 9m',  has:true,  stock:'412.600' },
      { label:'Φ16 HRB400E 12m', has:true,  stock:'286.100' },
      { label:'Φ20 HRB400E 12m', has:false, hasOther:true, others:[{spec:'Φ20 9m', weight:'58.200'}] },
      { label:'Φ22 HRB400E 12m', has:true,  stock:'93.400' },
      { label:'Φ25 HRB400E 12m', has:false },
    ] }),
  }
};
