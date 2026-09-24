const b1 = require('./data.js'); const b2 = require('./data2.js'); const f2 = require('./flow2.js');
const M = '@@M';
const CO = /[一-龥·]{2,}?(有限责任公司|有限公司|建设|钢铁|城投|项目部|钢构|商贸|建材|建工|物资)/g;
function mask(o) {
  if (typeof o === 'string') return o
    .replace(/山西建龙实业有限公司/g, '@@JL')
    .replace(CO, '××建设有限公司').replace(/(××建设有限公司)+/g, '××建设有限公司')
    .replace(/晋[A-Z]·?[A-Z0-9]{5,6}/g, '晋M·xxxxx')
    .replace(/1[3-9]\d[\s\d*]{8,10}\d/g, 'xxxxxxxxxxx')
    .replace(/李建军|张师傅|赵敏|王海/g, 'xx').replace(/王磊/g, '王经理')
    .replace(/运城北站配套道路/g, '××道路项目').replace(/北站东路与机场大道交叉口西 200 米/g, '××路××号')
    .replace(/@@JL/g, '山西建龙实业有限公司');
  if (Array.isArray(o)) return o.map(mask);
  if (o && typeof o === 'object') { const r = {}; for (const k in o) r[k] = mask(o[k]); return r; }
  return o;
}
// 8 AI 助手
const greet = { title: '我是山晋国贸的智能体小钢', lead: '我可以帮你：', items: ['查现货规格、在库吨数和件数', '看我的计划走到哪一步了', '按你说的车和规格，起草一张提货申请（核对后自己提交）', '看今天的钢材价格走势'] };
const quicks = [{ key: 'stock', label: '现在有哪些现货？', sub: '按规格看在库吨数' }, { key: 'myPlans', label: '我的计划到哪一步了？', sub: '审批、出库、结算进度' }, { key: 'draft', label: '帮我做一张提货申请', sub: '起草后到计划页核对提交' }];
const A = { gx: 0, gy: 0, on: true, ready: true, input: '', thinking: false, quicks, greet, small: false, msgs: [] };
const chat = [
  { id: 'u1', who: 'me', text: 'Φ20 的螺纹现在有多少？' },
  { id: 'a1', who: 'ai', kind: 'answer', text: 'Φ20 螺纹钢现货共 2 个长度，合计 214.900 吨。', grid: [], rows: [{ k: 'Φ20×12米', v: '186.400 吨　476 件' }, { k: 'Φ20×9米', v: '28.500 吨　97 件' }], used: '库存' },
  { id: 'u2', who: 'me', text: '帮我做个提货申请，明天拉 Φ20 的 25.6 吨' },
  { id: 'd1', who: 'ai', kind: 'draft', text: '按你说的起草好了，车牌和司机还没填，去计划页核对补全后自己提交。', lines: [
    { k: '规格与吨数', v: 'Φ20 HRB400E 12m 25.6 吨 64 件' }, { k: '项目', v: '××道路项目' }, { k: '计划日期', v: '2026-09-18' }, { k: '车牌', v: '' }, { k: '司机', v: '' }] },
];
// 9 凭证核对
const wx = mask(JSON.parse(JSON.stringify(b2.wenxi.wxtask.data)));
wx.list[0].code = 'SJTH-202609-019'; wx.list[0].isNew = false; wx.list[0].doneCount = 1;
wx.list[0].trucks[0].done = true; wx.list[0].trucks[0].by = '闻喜库 xx';
wx.list[0].trucks[0].ai = { state: 'bad', text: '车牌不一致，建议重拍', note: '车尾照上的车牌与计划不一致，请重拍车尾照' };
const wxs = { data: wx, scroll: 120, nav: '提货任务' };
const cf = { show: true, title: '核对出库单识别结果', checking: false, unseen: 1, rows: [
  { key: 'a', label: '车牌', value: '晋M·xxxxx', seen: true, state: 'adopted' },
  { key: 'b', label: '规格', value: 'Φ20 HRB400E 12m', seen: true },
  { key: 'c', label: 'Φ20×12000 件数', value: '64', low: true, seen: false },
  { key: 'd', label: 'Φ20×12000 实发吨数', value: '25.617', seen: true, state: 'pending', ai: '25.671' },
  { key: 'e', label: '出库日期', value: '2026-09-17', seen: true },
  { key: 'f', label: '收货单位', value: '××建设有限公司', seen: true, state: 'adopted' }] };
const det = mask(f2.keeper['detail#cf'].data); det.cfFields = cf; det.aiPlates = [];
// 10 研判
const rep = { ...f2.boss.report.data }; rep.ai = { ...rep.ai, alertNote: '巡检发现 2 张单据超过 5 天未结算，请到「结算」页处理' };
const prof = { ...f2.sales.profit.data, hasStock: true, one: { total: '+1,152', unit: '+45', tons: '25.600', even: '3,412', net: '3,445', rate: '1.3%', deliver: true, price: '3,480', fr: '35', neg: false } };
// 11 审批
const pa = mask(JSON.parse(JSON.stringify(b1.boss.planapprove.data)));
const p0 = pa.list[0]; p0.customerName = '××建设有限公司'; p0.byName = '王经理'; p0.schemeCode = 'JH-202609-012';
p0.aiRisk = '该客户上月回款逾期 12 天；本单金额高于其近 3 月单笔均值 2.1 倍；另有 1 张单据未结算';
p0.rows.forEach(r => { r.quoteText = M; r.amtText = M; });
p0.amt = M; Object.assign(p0.pl, { quoteText: M, saleText: M, costText: M, capText: M, grossText: M, rateText: M, perTonText: M, stdText: M, diffText: M, diffAmtText: M, daysText: M });
pa.done.forEach(d => { d.customerName = '××建设有限公司'; });
// 12 首页
const st = mask(JSON.parse(JSON.stringify(b1.keeper.stock)));
module.exports = { mask, M, intro: '', rows: [['', '', 'guest', [['aiask#w', ''], ['aiask#c', '']]], ['', '', 'wenxi', [['wxtask', '']]], ['', '', 'keeper', [['detail', ''], ['stock', '']]], ['', '', 'boss', [['report', ''], ['planapprove', '']]], ['', '', 'sales', [['profit', '']]]],
  guest: { 'aiask#w': { nav: 'AI 助手', data: A }, 'aiask#c': { nav: 'AI 助手', data: { ...A, msgs: chat }, scroll: 170 } },
  wenxi: { wxtask: { ...wxs, ai: true } },
  keeper: { detail: { data: det, nav: '单据详情' }, stock: { ...st, ai: true, nav: '看板', scroll: 600 } },
  boss: { report: { data: rep, nav: '经营报告' }, planapprove: { data: pa, ai: true, nav: '审批·计划单', scroll: 30 } },
  sales: { profit: { data: prof, nav: '出库定价', scroll: 330 } } };
