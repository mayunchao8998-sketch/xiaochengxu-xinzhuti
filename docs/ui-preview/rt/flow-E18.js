// E18（2026-10-10）AI 运行状态：真 wxml/wxss 渲染 8 帧，对照设计《AI运行状态.png》A1–A4 / B1–B4。假数据。
// 用法：cd docs/ui-preview/rt && ISO_SPOT=1 node render2.js ../../../lab/render_out/e18/e18.html ./flow-E18.js
const base = { gx: 0, gy: 0, lite: false, allowed: true, loading: false, error: '', win: '14', admin: true, kpi: [
    { k: '调用次数', v: 128, subs: [{ l: '成功', v: 120 }] }, { k: '识别准确率', v: '92%', subs: [{ l: '规则', v: '80%' }, { l: '字段', v: '40 个' }] },
    { k: '风险提示次数', v: 3, subs: [{ l: '车牌不符', v: 1 }, { l: '审批', v: 2 }] }, { k: '预判命中率', v: '66.7%', subs: [{ l: '已到期', v: 3 }, { l: '共', v: 4 }] }],
  rows: [{ k: 'AI 助手', n: 90, ok: '95%' }], metrics: [], cfg: { enabled: true, guestEnabled: false }, busy: '', auWho: '', auKw: '', auBusy: false, auErr: '', auRows: [], auDone: false,
  roles: [{ role: 'sales', name: '业务经理', limitText: '30/30 次', usedText: 'x', usedCalls: 30, limCalls: 30, usedTok: '1.2', limTok: 5, barW: 100, full: true, limit: { calls: 30 } }],
  qOpen: false, rsOpen: false, rsRow: null, rsBtns: [], runAct: true };
const cell = (l, v) => ({ l, v });
const R = (key, name, st, cls, reason, act, last, extra) => Object.assign({ key, name, stateText: st, cls, reason, act, cells: reason ? [cell('原因', reason), cell('最后成功', last)] : [cell('最后成功', last)] }, extra || {});
const rA = R('assistant', 'AI 助手', '正常', 'ok', '', '', '10-10 09:12');
const rD = R('daily', '每日批量', '预算用完', 'am', '岗位额度已满', '调额度 ›', '10-09 18:00');
const rG = R('guest', '客户侧 AI', '总开关已关', 'gr', '运维手动关闭', '去开启 ›', '10-08 17:40');
const rT = R('trade', '定时研判', '来源不认', 'am', '定时器来源未登记', '查看 ›', '10-09 06:00');
const rK = R('age', '库龄提醒', '事实源缺', 'am', '库存快照缺少今日', '查看 ›', '10-09 06:00');
const rP = R('ping', 'AI 自检', '超时', 'am', '模型 30 秒无回应', '重试 ›', '10-10 08:50');
const rN = R('notify', '到期通知', '通知失败', 'am', '订阅消息被拒', '查看 ›', '10-09 18:00');
const pOk = R('ping', 'AI 自检', '正常', 'ok', '', '', '10-10 10:21');
const st = (rows, o) => ({ nav: 'AI 使用统计', back: true, scroll: (o && o.scroll) || 0, data: Object.assign({}, base, { runRows: rows }, o || {}) });
const sc = 560;
const x = {
  'aistats#a1': st([rA, rD, rG, rT], { scroll: sc }),
  'aistats#a2': st([rK, rP, rN], { scroll: sc }),
  'aistats#a3': st([rD, rP], { scroll: sc, rsOpen: true, rsBtns: ['ping'], rsRow: Object.assign({}, rP, { cells: [cell('原因', '模型 30 秒无回应'), cell('最后成功', '10-10 08:50'), cell('已连续失败', '2次')] }) }),
  'aistats#a4': st([pOk, rD], { scroll: sc }),
  'aiask#b3': { nav: 'AI 助手', back: true, data: { gx: 0, gy: 0, lite: false, on: true, down: true, ready: true, msgs: [{ id: 'm1', who: 'me', text: '今天哪几个规格库存最紧？' }], quicks: [], welcome: [], input: '', usedUp: false, leftCalls: 20, role: '' } },
};
const k = require('./flow91-复核C2第3块.js');
const clone = o => JSON.parse(JSON.stringify(o));
const stock = k.k1['stock#k'];
const mk = ai => Object.assign(clone(stock), { ai, tabHide: false });
x['stock#b1'] = mk(true); x['stock#b2'] = mk('down'); x['stock#b4'] = mk(false);
const names = [['aistats#a1', 'A1'], ['aistats#a2', 'A2'], ['aistats#a3', 'A3'], ['aistats#a4', 'A4'], ['stock#b1', 'B1'], ['stock#b2', 'B2'], ['aiask#b3', 'B3'], ['stock#b4', 'B4']];
module.exports = { title: 'E18', intro: '', keeper: x, rows: names.map(([p, c]) => ['', '', 'keeper', [[p, c]]]) };
