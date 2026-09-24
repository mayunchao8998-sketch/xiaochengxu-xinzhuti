const b2 = require('./data2.js');
const toast = t => `<div style="position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);max-width:260px;padding:12px 16px;border-radius:10px;background:rgba(17,17,17,.72);color:#fff;font-size:15px;line-height:1.45;text-align:center;z-index:80">${t}</div>`;
const greet = { title: '我是山晋国贸智能体', lead: '我可以帮你：', items: ['查现货规格、在库吨数和件数', '看我的计划走到哪一步了', '按你说的车和规格，起草一张提货申请（你核对后自己提交）', '看今天的钢材价格走势'] };
const quicks = [{ key: 'stock', label: '现在有哪些现货？', sub: '按规格看在库吨数' }, { key: 'myPlans', label: '我的计划到哪一步了？', sub: '审批、出库、结算进度' }, { key: 'draft', label: '帮我做一张提货申请', sub: '起草后到计划页核对提交' }];
const base = { gx: 0, gy: 0, on: true, ready: true, input: '', thinking: false, quicks, greet, small: false, msgs: [] };
const me = t => ({ id: 'u' + t.length, who: 'me', text: t });
const q1 = '帮我做个提货申请：明天晋M·C0916 李建军 13835912207，拉Φ20的25.6吨、Φ22的12吨，送运城北站配套道路';
const draft = { id: 'd1', who: 'ai', kind: 'draft', text: '按你说的起草好了，还差不了几项，去计划页核对后自己提交。',
  lines: [{ k: '规格与吨数', v: 'Φ20 HRB400E 12m 25.6 吨 64 件；Φ22 HRB400E 12m 12 吨 30 件' }, { k: '客户', v: '' }, { k: '项目', v: '运城北站配套道路' }, { k: '地址', v: '山西省运城市盐湖区北站东路与机场大道交叉口西 200 米' }, { k: '计划日期', v: '2026-09-18' }, { k: '车牌', v: '晋M·C0916' }, { k: '司机', v: '李建军' }, { k: '司机电话', v: '13835912207' }] };
const cfg5 = require('./cfg5p.js');
const planSubmitted = { ...b2.guest.plan.data, cars: [{ prov: '晋', plateBody: '', driver: '', driverPhone: '', driverIdNo: '', rows: [{ line: 1, spec: '', disp: '', pieces: '', wText: '', quoteText: '' }] }], carTally: [{ w: '0.000', amt: '', over: false }], sumW: '0.000', projectName: '', addrDetail: '',
  plans: [{ _id: 'q0', schemeCode: 'FA-0917-05', dot: 'da', meta: '09-17 16:52 提交 · 待业务经理确认', w: '37.600' }, ...b2.guest.plan.data.plans] };
module.exports = {
  title: '视觉演练 ① 客户', intro: '<div class="x-intro"><h1>视觉演练 ① 客户：首页 → 小钢 → 提货申请 → 计划页 → 我的计划</h1></div>',
  rows: [['客户', '', 'guest', [
    ['customer', '<b>1 现货首页</b>　左下「问AI」'],
    ['aiask#w', '<b>2 小钢欢迎态</b>'],
    ['aiask#t', '<b>3 提问后 · 思考中</b>'],
    ['aiask#d', '<b>4 草稿卡</b>'],
    ['plan', '<b>5 计划页预填</b> + toast'],
    ['plan#s', '<b>6 提交后</b>'],
    ['myplan', '<b>7 我的计划</b>'],
  ]]],
  guest: { todo: 0,
    customer: { data: b2.guest.customer.data, scroll: 700, ai: true },
    'aiask#w': { nav: 'AI 助手', data: base },
    'aiask#t': { nav: 'AI 助手', data: { ...base, msgs: [me(q1)], thinking: true, slow: false } },
    'aiask#d': { nav: 'AI 助手', data: { ...base, msgs: [me(q1), draft] }, scroll: 200 },
    plan: { data: cfg5.guest, extra: toast('已按 AI 草稿预填，请核对后提交') },
    'plan#s': { data: planSubmitted, extra: toast('已提交，等业务经理确认') },
    myplan: { data: b2.guest.myplan.data },
  },
};
