// `request` 提交成功后的结果卡（2026-09-20 代码 1 改完：okDone 时表单整块不渲）
//   cd docs/ui-preview/rt && node render2.js ../20260920-request结果卡.html ./flow40-request结果卡.js
// 怎么打开的：`request` 是二级页（从单据详情点「申请修改 / 申请作废 / 申请撤销结算」进来），
//   返回箭头在、页签条不在。提交成功后**整张表单收起**，屏上只剩这张结果卡。
const base = { gx: 0, gy: 0, ready: true, error: '', okDone: true,
  type: 'edit', typeText: '申请修改', modeText: '出库单', code: 'CK-202609-1187',
  sealedOnly: false, reason: '', f: {}, o: {}, was: {}, isIn: false, sumDiffs: [] };
const DIFFS = [
  { label: '吨数', from: '36.420', to: '38.200', money: true },
  { label: '车牌号', from: '晋M·A3721', to: '晋M·A3271', money: false },
  { label: '司机', from: '李有福', to: '王建国', money: false },
];
const pg = (o) => ({ nav: '申请', back: true, scroll: 0, data: Object.assign({}, base, o) });

module.exports = {
  title: '`request` 提交后的结果卡 · 四种申请',
  intro: '<div class="x-intro"><h1>`request` 提交成功之后那一屏</h1>'
    + '<p><b>怎么打开的</b>：二级页（从单据详情点进来），<b>返回箭头在、页签条不在</b>。'
    + '提交成功后<b>整张表单收起</b>——原来是「填好的表单 + 底下一张结果卡」，'
    + '<b>表单还在、还能编辑，看起来是活的，他改一个字会以为改了这次申请</b>，那是界面说谎。</p>'
    + '<p>验四件：① <b>三段齐不齐</b>（单号 / 状态 / 等谁）；'
    + '② 标题写没写<b>类型</b>（表单收了、页头也收了，不写类型他看不出自己刚提的是「修改」还是「作废」）；'
    + '③ <b>`.diffs` 那段和领导审批页是不是同一个形状</b>；'
    + '④ <b>作废 / 撤销结算 / 解封这三种没有 `.diffs` 段</b>，收起来之后这一屏会不会空得没底。</p></div>',
  rows: [['库管', '修改（带变更）/ 作废 / 撤销结算 / 解封', 'keeper',
    [['request', '① 申请修改：三段 + 三条变更'],
     ['request#void', '② 申请作废：没有变更段'],
     ['request#unsettle', '③ 申请撤销结算'],
     ['request#unseal', '④ 申请解封']]]],
  keeper: {
    todo: 4,
    request:            pg({ sumDiffs: DIFFS }),
    'request#void':     pg({ type: 'void', typeText: '申请作废', sumDiffs: [] }),
    'request#unsettle': pg({ type: 'unsettle', typeText: '申请撤销结算', sumDiffs: [] }),
    'request#unseal':   pg({ type: 'unseal', typeText: '申请解封', sumDiffs: [] }),
  },
};
