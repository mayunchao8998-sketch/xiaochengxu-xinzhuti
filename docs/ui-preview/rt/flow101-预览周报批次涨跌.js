// 09-24 审核定稿：顶上中间格改「赚 N 批 · 亏 N 批」（本期 A、B、D 赚，E 亏，C 未出不算；全部在库 A、B 赚，E 亏）、块右上「导出 Excel」、不放总毛利
// 09-24 预览（设计，用户直接下令、审核派）：周报 / 月报新加一块「批次价格涨跌」。mockR = 临时镜像里的设计稿页（照抄 report 页样式 + 新块），假数据。
// 数自洽（指导价入→出按出库吨加权：本期 (90×20+50×10+40×25+40×6)/61 = ↑58；全部在库 A、B、E (1800+500+240)/36 = ↑71、毛利 3040+900−240 = 0.370 万元）：批次 A 售价加权 (12×3560+8×3590)/20 = 3572，每吨 3572−3420 = +152，合计 +3,040；B +90 × 10 = +900；D +40 × 25 = +1,000；E −40 × 6 = −240；合计 4,700 元 = 0.470 万元
const clone = o => JSON.parse(JSON.stringify(o));
const A = { code: 'SJ-RK0912-03', inD: '09-12', inW: '30.100', cost: '3,420', g0: '3,380', g1: '3,470', gChg: '↑90', gCls: 'up', outW: '20.000', leftW: '10.100', gp: '每吨 +152 · 合计 +3,040', gpCls: 'up',
  outs: [{ d: '09-16', w: '12.000', p: '3,560', g: '3,440', r: '高 120', cls: 'up' }, { d: '09-19', w: '8.000', p: '3,590', g: '3,470', r: '高 120', cls: 'up' }] };
const B = { code: 'SJ-RK0917-01', inD: '09-17', inW: '28.600', cost: '3,450', est: true, g0: '3,450', g1: '3,500', gChg: '↑50', gCls: 'up', outW: '10.000', leftW: '18.600', gp: '每吨 +90 · 合计 +900', gpCls: 'up',
  outs: [{ d: '09-22', w: '10.000', p: '3,540', g: '3,500', r: '高 40', cls: 'up' }] };
const C = { code: 'SJ-RK0923-02', inD: '09-23', inW: '31.800', cost: '3,510', g0: '3,500', g1: '今日 3,480', gChg: '↓20', gCls: 'down', outW: '0', leftW: '31.800', gp: '未出库', gpCls: '', outs: [] };
const D = { code: 'SJ-RK0910-01', inD: '09-10', inW: '25.000', cost: '3,610', g0: '3,580', g1: '3,620', gChg: '↑40', gCls: 'up', outW: '25.000', leftW: '0', gp: '每吨 +40 · 合计 +1,000', gpCls: 'up',
  outs: [{ d: '09-15', w: '25.000', p: '3,650', g: '3,620', r: '高 30', cls: 'up' }] };
const E = { code: 'SJ-RK0918-02', inD: '09-18', inW: '20.000', cost: '3,680', g0: '3,660', g1: '3,700', gChg: '↑40', gCls: 'up', outW: '6.000', leftW: '14.000', gp: '每吨 −40 · 合计 −240', gpCls: 'down',
  outs: [{ d: '09-23', w: '6.000', p: '3,640', g: '3,700', r: '低 60', cls: 'down' }] };
const bar = (d, v, h, neg, none) => ({ d, v, h, neg: !!neg, none: !!none });
const specs = (open) => [
  { spec: 'Φ20×12 HRB400E', n: 3, bars: [bar('09-12', '+152', 88), bar('09-17', '+90', 52), bar('09-23', '未出', 12, false, true)],
    lots: [Object.assign(clone(A), { open: open }), Object.assign(clone(B), { open: open }), Object.assign(clone(C), { open: open })] },
  { spec: 'Φ12×12 HRB400E', n: 2, bars: [bar('09-10', '+40', 24), bar('09-18', '−40', 24, true)],
    lots: [Object.assign(clone(D), { open: open }), Object.assign(clone(E), { open: open })] }];
const base = { kind: 'month', label: '09-01 — 09-24 · 共 24 天 · 对比 08-01 — 08-24', all: false,
  sum: { n: 5, win: 3, lose: 1, dN: '↑1', guide: '↑58', upCls: 'up' }, specs: specs(true) };
const pg = (data) => ({ nav: '经营报告', back: true, scroll: 0, data });
const cfg = { title: '09-24 预览 · 周报批次价格涨跌', rows: [] };
cfg.b = { todo: 0 };
cfg.b['mockR#a'] = pg(clone(base));
cfg.b['mockR#c'] = pg(Object.assign(clone(base), { specs: specs(false) }));
cfg.b['mockR#all'] = pg(Object.assign(clone(base), { all: true, sum: { n: 4, win: 2, lose: 1, dN: '', guide: '↑71', upCls: 'up' },
  specs: [Object.assign(specs(false)[0], { n: 3 }), { spec: 'Φ12×12 HRB400E', n: 1, bars: [bar('09-18', '−40', 24, true)], lots: [Object.assign(clone(E), { open: false })] }] }));
cfg.b['mockR#s'] = Object.assign(pg(clone(base)), { scroll: 760 });
cfg.b['mockR#e'] = pg(Object.assign(clone(base), { err: true }));
cfg.b['mockR#d'] = pg(Object.assign(clone(base), { lo: true }));
cfg.rows.push(['批次价格涨跌', '', 'b', [['mockR#a', '本期批次 · 展开出库'], ['mockR#s', '往下 · 第二个规格'], ['mockR#c', '本期批次 · 收起'], ['mockR#all', '全部在库批次'], ['mockR#e', '出错'], ['mockR#d', '降级帧']]]);
module.exports = cfg;
