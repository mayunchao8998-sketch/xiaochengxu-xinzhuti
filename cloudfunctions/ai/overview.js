// 2026-10-16 J02：两个高层只读查询，一句话一次查完——「客户全貌」「计划到哪了」。
// 只返回名字和中文状态（客户名、业务经理名、规格名），不返回 id、单号、编号、openid、公司键。
// 范围全部沿用已有的人隔离：单据走 ownOrdersOf（业务经理＝自己名下、分公司领导＝本单位），计划走 env.plans()（data.scopedPlans 已按人／单位裁）。
const CN = require('./custname.js');
const core = require('./core.js');
const mo = (rows, n) => (rows && rows.length > n ? { total: rows.length, shown: n } : undefined);

const PLAN_ST = { customer_submitted: '客户已提交，等业务经理确认', pending: '等领导审批', locked: '已锁货，等提货', approved: '已批准，等库管导出提货申请',
  rejected: '已驳回', canceled: '已作废' };
const LIVE = ['customer_submitted', 'pending', 'locked', 'approved'];

// H：assistant.js 传进来的现成工具（t3、w2、own、ownOrdersOf）
async function custOverview(me, args, today, env, H) {
  const party = String((args && args.party) || '').trim();
  if (!party) return { text: '请说是哪个客户。', table: [] };
  const all = (me.role === 'sales' || me.role === 'boss') ? await H.ownOrdersOf(env, me) : await env.orders();
  const os = all.filter(o => o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && (me.role !== 'sales' || H.own(me, o)));
  const names = [];
  os.forEach(o => { const n = CN.custOf(o); if (n.indexOf(party) >= 0 && names.indexOf(n) < 0) names.push(n); });
  if (!names.length) {
    return me.role === 'sales' ? { text: '这个客户不在您名下，看不了。', table: [], refused: true } : { text: party + ' 还没有成交记录。', table: [] };
  }
  const exact = names.filter(n => n === party)[0];
  if (!exact && names.length > 1) return { text: '「' + party + '」对应好几个客户，你是不是指：', table: [], cands: names.sort().slice(0, 3), notFound: true };
  const name = exact || names[0];
  const mine = os.filter(o => CN.custOf(o) === name);
  const monS = today.slice(0, 8) + '01';
  let monW = 0, n = 0, total = 0;
  const deals = [];
  // 2026-10-16：笔数按单数（一单多行原来按行数），日期在今天之后的（未来出库）不进累计、本月、最近一笔；更正单（负吨）并吨不算一笔
  mine.forEach(o => {
    if (String(o.date || '') > today) return;
    if (!o.correctsCode && (o.items || []).length) n++;
    (o.items || []).forEach(it => {
      const w = Number(it.weight || 0); total += w;
      if (String(o.date || '') >= monS) monW += w;
      if (!o.correctsCode) deals.push({ date: String(o.date || ''), spec: it.spec, w: w });
    });
  });
  deals.sort((a, b) => b.date.localeCompare(a.date));
  const exp = core.customerExposure(mine, String(mine[0].party || ''));
  const mgr = (mine.filter(o => o.salesManager).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0] || {}).salesManager || '';
  const pls = ((await env.plans()) || []).filter(p => p && LIVE.indexOf(p.status) >= 0 && !(p.status === 'approved' && p.exported === true) && CN.custOf(p) === name);
  const stN = {}; pls.forEach(p => { const k = PLAN_ST[p.status]; stN[k] = (stN[k] || 0) + 1; });
  const last = deals[0];
  const text = name + '：本月提 ' + H.t3(monW) + ' 吨，累计成交 ' + n + ' 笔、' + H.t3(total) + ' 吨'
    + (last ? '，最近一笔 ' + last.date + ' ' + H.normSpec(last.spec) + ' ' + H.t3(last.w) + ' 吨' : '') + '。未回款 ' + exp.unpaid.n + ' 单、' + H.w2(exp.unpaid.amount) + ' 万元，已结算未开票 ' + exp.uninvoiced.n + ' 单。'
    + (pls.length ? '在途计划 ' + pls.length + ' 张（' + Object.keys(stN).map(k => k + ' ' + stN[k] + ' 张').join('，') + '）。' : '没有在途计划。') + (mgr ? '业务经理：' + mgr + '。' : '');
  const rows = [{ 项目: '本月提货', 内容: H.t3(monW) + ' 吨' }, { 项目: '未回款', 内容: exp.unpaid.n + ' 单 · ' + H.w2(exp.unpaid.amount) + ' 万元' },
    { 项目: '已结算未开票', 内容: exp.uninvoiced.n + ' 单' }, { 项目: '在途计划', 内容: pls.length + ' 张' }, { 项目: '业务经理', 内容: mgr || '—' }];
  return { text: text, table: rows };
}

// 状态说法 → 判定函数；认不出的说法返回 null（不筛，照旧全部）
const NOT_PICKED_RE = /已批未提/;
function statusKey(raw) {
  const t = String(raw || '').replace(/\s+/g, '');
  if (!t) return null;
  if (NOT_PICKED_RE.test(t)) return p => p.status === 'approved';   // 问733：已批准、还没提走的计划
  if (/待确认|已提交|等确认/.test(t)) return p => p.status === 'customer_submitted';
  if (/待审批|审批中|等审批|等领导/.test(t)) return p => p.status === 'pending';
  if (/已导出/.test(t)) return p => p.status === 'approved' && p.exported === true;
  if (/待导出|等导出/.test(t)) return p => p.status === 'approved' && p.exported !== true;
  if (/锁货|待提货|等提货/.test(t)) return p => p.status === 'locked';
  return null;
}
async function planProgress(me, args, today, env, H) {
  if (args && args.view === 'wait') return require('./planview.js').waitAnswer(me, args, today, env);   // 问737 补：久未提货客户（只给固定流程直出的整句走）
  const party = String((args && args.party) || '').trim();
  let ps;
  try { ps = await (env.plansStrict ? env.plansStrict() : env.plans()); } catch (err) { return { text: '现在查不到计划，请稍后再问。', table: [] }; }
  const cut = core.ymdAdd(today, -30);
  // 问217-3：sales＝某业务经理名下的计划（认名、权限同其它工具，走 staffq.apply）；status＝只看卡在某一步的
  const SQ = require('./staffq.js');
  const sq = (args && args.sales) ? await SQ.apply(me, { sales: args.sales }, env, []) : null;
  if (sq && sq.stop) return sq.stop;
  const stKey = statusKey(args && args.status);
  const live = (ps || []).filter(p => p && (LIVE.indexOf(p.status) >= 0) && (!party || CN.custOf(p).indexOf(party) >= 0)
    && (!sq || SQ.keep(sq, p)) && (!stKey || stKey(p))
    && !(p.status === 'approved' && p.exported === true && String(p.planDate || '') < cut));
  if (!live.length) return { text: party || sq || stKey ? '没有符合条件的在途计划。' : '现在没有在途计划。', table: [] };
  if (NOT_PICKED_RE.test(String((args && args.status) || '').replace(/\s+/g, ''))) {   // 问733：已批未提——按客户合吨数排名，吨数大的在前
    const by = {}; live.forEach(p => { const k = CN.custOf(p) || '—'; const o = by[k] || (by[k] = { 客户: k, w: 0, n: 0 }); o.w += Number(p.totalWeight) || 0; o.n += 1; });
    const rk = Object.keys(by).map(k => by[k]).sort((a, b) => b.w - a.w);
    const tot = rk.reduce((a, x) => a + x.w, 0);
    return { text: '已批准、还没提货的计划 ' + live.length + ' 张，共 ' + H.t3(tot) + ' 吨，涉及 ' + rk.length + ' 个客户。', table: rk.slice(0, 10).map(x => ({ 客户: x.客户, 未提吨: H.t3(x.w), 计划张数: x.n })), more: mo(rk, 10) };
  }
  const ST = Object.assign({}, PLAN_ST);
  const stOf = p => (p.status === 'approved' && p.exported === true ? '已导出提货申请，等闻喜库出库' : ST[p.status]);
  live.sort((a, b) => String(b.planDate || '').localeCompare(String(a.planDate || '')));
  const stN = {}; live.forEach(p => { const k = stOf(p); stN[k] = (stN[k] || 0) + 1; });
  const specs = p => Array.from(new Set((p.rows || []).map(r => H.normSpec(r.spec)).filter(Boolean))).join('、') || '—';
  return { text: '在途计划 ' + live.length + ' 张：' + Object.keys(stN).map(k => k + ' ' + stN[k] + ' 张').join('；') + '。',
    table: live.slice(0, 10).map(p => ({ 客户: CN.custOf(p), 规格: specs(p), 吨: H.t3(p.totalWeight), 到哪了: stOf(p) })), more: mo(live, 10) };
}

module.exports = { custOverview, planProgress };
