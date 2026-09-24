// ③ 客户三页签复查：guest myplan 空态(新客户首见) + 填充态，找清单外问题。
//   cd docs/ui-preview/rt && node render2.js ../20260919-客户myplan复查.html ./flow28.js
const base = { gx: 0, gy: 0 };
const empty = { nav: '我的计划', data: Object.assign({}, base, {
  loading: false, error: false, previewing: false, seg: 'live',
  cntAll: 0, sumW: '0.000', cntLive: 0,
  shown: [], plans: [],
}) };
const chain = [
  { label: '提交计划', done: true, at: '09-19 09:12' },
  { label: '业务经理确认', done: true, at: '09-19 10:30' },
  { label: '出提货申请单', done: false, cur: true },
  { label: '库房备货', done: false },
];
const plan1 = {
  _id: 'p1', code: 'JH-20260919-003', tone: 'live', stText: '待出提货单',
  submitText: '09-19 提交', note: '', w: '81.000', chain, action: null,
  open: false, trucks: [], canCancel: false, canAskWithdraw: true, withdrawReq: null,
};
const plan2 = {
  _id: 'p2', code: 'JH-20260918-011', tone: 'live', stText: '待业务经理确认',
  submitText: '09-18 提交', note: '台头化工园区建设项目——这个项目名故意写很长看会不会撑破卡片或截断', w: '120.000',
  chain: [{ label: '提交计划', done: true, at: '09-18 16:40' }, { label: '业务经理确认', done: false, cur: true }],
  action: null, open: false, trucks: [], canCancel: true, withdrawReq: null,
};
const filled = { nav: '我的计划', data: Object.assign({}, base, {
  loading: false, error: false, previewing: false, seg: 'live',
  cntAll: 6, sumW: '642.000', cntLive: 2,
  shown: [plan1, plan2], plans: [plan1, plan2],
}) };
module.exports = {
  title: '客户 myplan 复查',
  intro: '<div class="x-intro"><h1>客户「我的计划」复查</h1><p>空态（新客户首见）+ 填充态（含超长项目名压力）。找清单外问题：空态观感、长文本、状态文案、按钮可达。</p></div>',
  rows: [['myplan', 'guest：空态 + 填充', 'guest', [['myplan', '空态·新客户'], ['myplan#f', '填充·含超长项目名']]],],
  guest: { todo: 0, myplan: empty, 'myplan#f': filled },
};
