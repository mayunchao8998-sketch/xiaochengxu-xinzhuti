// register 首次注册态（!loading && !me && !netErr）—— 2026-09-20
//   cd docs/ui-preview/rt && node render2.js ../20260920-register首次注册.html ./flow46-register首次.js
// 起因：闻喜库那个人说「没有一键验证手机号的功能」。那颗按钮在代码里是在的（index.wxml:140），
//   所以要么她没走到这一页，要么它在她那儿落在折叠线以下、不滚就看不见。
const ROLES = [
  { key: 'keeper',   name: '库管',     desc: '核实到货、登记入库、导提货单、上传库房出库单' },
  { key: 'purchase', name: '物采',     desc: '对建龙：提货申请、指导价、厂库存、结算与进项票' },
  { key: 'sales',    name: '业务经理', desc: '对客户：计划单、出库直发、报价、销售结算与销项票' },
  { key: 'guest',    name: '客户',     desc: '只看各规格现货结存，不涉及金额、流水与单据' },
];
const base = { gx: 0, gy: 0, loading: false, me: null, netErr: false, editMode: false,
  first: false, lastReject: null, name: '', phone: '', phoneVerified: false,
  company: '', role: '', roles: ROLES, agreed: false, saving: false, ferr: {},
  needPhone: false, profReq: false, nameChanged: false };
const pg = (o, scroll) => ({ nav: '注册', back: false, scroll: scroll || 0,
  data: Object.assign({}, base, o) });

module.exports = {
  title: 'register 首次注册态 · 「一键验证手机号」在第几屏',
  intro: '<div class="x-intro"><h1>注册页首次注册态 —— <b>那颗「一键验证手机号」在第几屏？</b></h1>'
    + '<p><b>起因</b>：闻喜库那位说「<b>没有一键验证手机号的功能</b>」。'
    + '那颗按钮在代码里<b>是在的</b>（`register/index.wxml:140`）。所以要么她没走到这一页，'
    + '要么<b>它落在折叠线以下，她不滚就看不见 —— 那对她来说就等于「没有这个功能」</b>。</p>'
    + '<p>验三件：① <b>那颗在第几屏</b>；② <b>岗位里有没有「闻喜库」</b>；③ <b>滚多久才到「提交注册」</b>。</p></div>',
  rows: [['任何人 · 首次注册', '第一屏 / 往下滚 / 到底', 'keeper',
    [['register', '① 第一屏：能看到什么'],
     ['register#s1', '② 往下一屏'],
     ['register#s2', '③ 再往下'],
     ['register#s3', '④ 滚到底：提交注册']]]],
  keeper: { todo: 0,
    register:      pg({}, 0),
    'register#s1': pg({}, 420),
    'register#s2': pg({}, 840),
    'register#s3': pg({}, 1400),
  },
};
