const base = require('./data2.js');
const p0 = base.guest.plan.data;
const car = (rows) => ({ prov: '晋', plateBody: 'M·C0916', driver: '李建军', driverPhone: '13835912207', driverIdNo: '', rows });
const ai = { projectName: '运城北站配套道路', addrRegion: ['山西省', '运城市', '盐湖区'], addrDetail: '北站东路与机场大道交叉口西 200 米', planDate: '2026-09-18', plans: [] };
const guest = { ...p0, ...ai, cars: [car([
  { line: 1, spec: 'a', disp: 'Φ20 HRB400E 12m', pieces: 64, wText: '25.600', quoteText: '' },
  { line: 2, spec: 'b', disp: 'Φ22 HRB400E 12m', pieces: 30, wText: '12.000', quoteText: '' }])],
  carTally: [{ w: '37.600', amt: '', over: false }], sumW: '37.600', noQuoteN: 2 };
const sales = { ...guest, isStaff: true, isSalesRole: true, editMode: '', custList: [], mruMgr: [], custName: '运城中铁建设', salesManager: '王磊', channel: 'external' };
const over = { ...guest, cars: [car([
  { line: 1, spec: 'a', disp: 'Φ20 HRB400E 12m', pieces: 70, wText: '28.000', quoteText: '' },
  { line: 2, spec: 'b', disp: 'Φ22 HRB400E 12m', pieces: 36, wText: '14.400', quoteText: '' }])],
  carTally: [{ w: '42.400', amt: '', over: true }], sumW: '42.400',
  perr: 'AI 草稿共 42.400 吨，超过每车 40 吨，请改成多车或减量后再提交。' };
module.exports = { guestData: guest, salesData: sales, overData: over,
  title: 'AI 草稿预填 · 计划页',
  intro: '<div class="x-intro"><h1>从 AI 助手「去核对并提交」进入计划页</h1><p>用计划页真实模板渲染，数据是示意。</p></div>',
  rows: [
    ['客户', '预填后的单车表单', 'guest', [['plan', '<b>客户</b>　预填规格件数吨数、车牌司机、项目地址日期']]],
    ['业务经理', '预填后的单车表单', 'sales', [['plan', '<b>业务经理</b>　同上，多出客户、业务经理、付款方式']]],
    ['超 40 吨', '在原 perr 位置提示', 'guest2', [['plan', '<b>超 40 吨</b>　提示出现在原有报错位置']]],
  ],
  guest: { todo: 0, plan: { data: guest, scroll: 0 } },
  sales: { todo: 0, plan: { data: sales, scroll: 0 } },
  guest2: { todo: 0, plan: { data: over, scroll: 400 } },
};
module.exports.guest = module.exports.guestData;
module.exports.sales = module.exports.salesData;
module.exports.over = module.exports.overData;
