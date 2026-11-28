// 2026-10-19 问088 L167／L245／L266／L267：运维 AI 质检——token 成本日表、预演、分诊、采纳率。纯函数，库由 index.js 传入；全部只给运维／公司领导看。
'use strict';
// 腾讯混元按量计价折成每万 token 的元数（预览 25.460 万 ↔ 127.30 元 即 5 元／万）
const YUAN_PER_WAN = 5;
const WAN = n => Math.round(Number(n || 0) / 10) / 1000;      // token → 万，3 位
const YUAN = n => Math.round(Number(n || 0) / 10000 * YUAN_PER_WAN * 100) / 100;   // token → 元，2 位
const ACTION_CN = { assistant: '问 AI', approveRisk: '审批风险', qRisk: '审批风险', docShadow: '拍单据识别', plateCheck: '车牌核对', qDaily: '每日要点', qDoc: '单据校对', sheetKind: '表格识别', specNorm: '规格归一', exportTable: '导出表格' };
const ROLE_CN = { top: '公司领导', boss: '领导', admin: '运维', keeper: '库管', sales: '业务经理', purchase: '物采', guest: '客户' };

// L167：某天各功能、各岗位的 token 与成本；异常＝比前一天翻倍且不少于 1 万 token
const costDaily = (logs, roleOf, day, prevDay) => {
  const on = d => (logs || []).filter(l => String(l.day || '') === d);
  const sum = rows => rows.reduce((s, l) => s + Number(l.tokens || 0), 0);
  const cur = on(day), prev = on(prevDay);
  const group = (rows, keyf) => { const m = {}; rows.forEach(l => { const k = keyf(l); m[k] = (m[k] || 0) + Number(l.tokens || 0); }); return m; };
  const act = group(cur, l => String(l.action || '其他')), actPrev = group(prev, l => String(l.action || '其他'));
  const byAction = Object.keys(act).sort((a, b) => act[b] - act[a]).map(k => ({ name: ACTION_CN[k] || k, tokenWan: WAN(act[k]), cost: YUAN(act[k]), abnormal: act[k] >= 10000 && act[k] >= 2 * (actPrev[k] || 0) && (actPrev[k] || 0) > 0 }));
  const rl = group(cur, l => (roleOf && roleOf[String(l.openid || '')]) || '其他');
  const byRole = Object.keys(rl).filter(k => rl[k] > 0).sort((a, b) => rl[b] - rl[a]).map(k => ({ name: ROLE_CN[k] || k, tokenWan: WAN(rl[k]), cost: YUAN(rl[k]) }));
  const t = sum(cur), p = sum(prev);
  return { day, tokenWan: WAN(t), cost: YUAN(t), vsPrev: p > 0 ? Math.round((t - p) / p * 100) : null, byAction, byRole, total: { tokenWan: WAN(t), cost: YUAN(t) } };
};

// L245：预演。只在内置测试库里走，不碰线上数据；每一步给状态。工具权限用线上同一张 toolsFor 表
const FIXTURE = { getStock: { n: 1, t: '三级螺纹 25 现货 58.400 吨' }, getOutbound: { n: 1, t: '待出库 3 车' }, getBizSummary: { n: 1, t: '本周销售 120.000 吨' }, getCredit: { n: 1, t: '额度可用 80.000 万元' }, getPrices: { n: 1, t: '挂牌价 3,520.00 元' }, getReceivables: { n: 1, t: '结算 2 单' }, getApprovals: { n: 1, t: '待审批 2 张' }, getMyPlans: { n: 1, t: '在途计划 1 张' } };
const ROUTES = [[/库存|现货|还剩|在库/, 'getStock', '查库存'], [/待出库|出库|发货|几车/, 'getOutbound', '查待出库'], [/结算|对账|回款|欠款/, 'getReceivables', '查结算'], [/额度|预付/, 'getCredit', '查额度'], [/价格|挂牌|报价/, 'getPrices', '查价格'], [/审批|待批/, 'getApprovals', '查审批'], [/计划/, 'getMyPlans', '查计划'], [/销售|利润|毛利|周报/, 'getBizSummary', '查经营']];
const rehearse = (role, q, toolsOf) => {
  const allowed = new Set((toolsOf(role) || []).map(t => t.name));
  const t0 = Date.now();
  const steps = [{ n: '理解问题', st: '通过' }];
  const hit = ROUTES.filter(r => r[0].test(String(q || ''))).slice(0, 3);
  let stop = false;
  hit.forEach(r => { if (stop) return; if (!allowed.has(r[1])) { steps.push({ n: r[2], st: '拒绝' }); stop = true; } else steps.push({ n: r[2], st: '成功', out: FIXTURE[r[1]] ? FIXTURE[r[1]].t : '' }); });
  if (!hit.length) { steps.push({ n: '没有对应的查询', st: '拒绝' }); stop = true; }
  if (!stop) steps.push({ n: '核对数字', st: '通过' });
  return { role, q: String(q || '').slice(0, 60), lib: '测试库', steps, count: steps.length, sec: Math.max(0.1, Math.round((Date.now() - t0) / 100) / 10) };
};

// L266：分诊。意图分类＝没调到任何工具；取数＝工具被拒或结果空；表述＝其余（数对但说法不对）。点踩理由「不是我问的」优先归意图分类，「数不对」归取数
const classify = l => {
  const why = (l && l.bad && Array.isArray(l.bad.why)) ? l.bad.why : [];
  if (why.indexOf('不是我问的') >= 0) return '意图分类';
  if (why.indexOf('数不对') >= 0 || why.indexOf('漏了东西') >= 0) return '取数';
  if (why.indexOf('太啰嗦') >= 0 || why.indexOf('没答到点上') >= 0) return '表述';
  const st = Array.isArray(l && l.steps) ? l.steps : [];
  if (!st.length) return '意图分类';
  if (st.some(s => s && (s.denied || s.n === 0))) return '取数';
  return '表述';
};
const QUEUES = ['意图分类', '取数', '表述'];
const triageList = logs => {
  const rows = (logs || []).filter(l => l && l.bad && l.incog !== true).sort((a, b) => Number(b.bad.at || 0) - Number(a.bad.at || 0)).slice(0, 100)
    .map(l => ({ id: String(l._id || ''), q: String(l.q || l.question || '').slice(0, 60), tag: QUEUES.indexOf(l.triage) >= 0 ? l.triage : '', guess: classify(l) }));
  const done = rows.filter(r => r.tag).length;
  const cnt = {}; QUEUES.forEach(k => { cnt[k] = rows.filter(r => (r.tag || r.guess) === k).length; });
  return { rows, done, todo: rows.length - done, cnt, total: rows.length };
};

// L267：采纳率。日志里 adopt 取值 give／adopt／rewrite／abandon；kind＝draft（草稿）或 price（价格提示）
const adoptStats = (logs, kind) => {
  const m = {};
  (logs || []).filter(l => l && l.adoptKind === kind && ['give', 'adopt', 'rewrite', 'abandon'].indexOf(l.adopt) >= 0).forEach(l => {
    const r = String(l.adoptRole || '其他');
    const o = m[r] || (m[r] = { give: 0, adopt: 0, rewrite: 0, abandon: 0 });
    o.give++;
    if (l.adopt !== 'give') o[l.adopt]++;
  });
  return Object.keys(m).map(k => ({ role: ROLE_CN[k] || k, give: m[k].give, adopt: m[k].adopt, rewrite: m[k].rewrite, abandon: m[k].abandon }));
};
// 2026-11-12 问953-B13 运维问「AI 运行状态」：近几天问 AI 的次数、失败率、模型调用耗时（中位／90 分位）、token。只数 action=assistant 的留痕；
//   失败＝留痕 ok===false 或带 err；耗时只取真调了模型的调用（ms>0 且有 model，程序直答不计）；无痕提问也只留次数、耗时，照样计入。
const pctile = (arr, p) => { if (!arr.length) return null; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.ceil(a.length * p) - 1)]; };
const opsStatus = (logs, days) => (days || []).map(day => {
  const rows = (logs || []).filter(l => l && l.action === 'assistant' && String(l.day || '') === day && l.pending !== true);
  const ms = [];
  rows.forEach(l => (l.calls || []).forEach(c => { if (c && c.model && c.model !== 'rescue-fallback' && Number(c.ms) > 0) ms.push(Number(c.ms)); }));
  const fail = rows.filter(l => l.ok === false || (l.err && l.ok !== true)).length;
  return { day: day, n: rows.length, fail: fail, failRate: rows.length ? Math.round(fail / rows.length * 1000) / 10 : null, modelCalls: ms.length, p50: pctile(ms, 0.5), p90: pctile(ms, 0.9), tokenWan: WAN(rows.reduce((s, l) => s + Number(l.tokens || 0), 0)) };
});
module.exports = { opsStatus, costDaily, rehearse, classify, triageList, adoptStats, YUAN_PER_WAN, WAN, YUAN, QUEUES };
