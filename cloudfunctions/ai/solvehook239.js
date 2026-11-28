// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问239：解题单挂入回答链路的两个点——①查数前补参数（augment，程序定仓库／单位／起止）；②下笔前核（finalize，核不上就补查，补不上首句明说、不亮已核对）。
const S = require('./solve239.js');
const WH = require('./whfilter.js');
const P234 = require('./period234.js');

const MODES = { 入库: ['in'], 出库: ['out', 'direct'], 毛利: ['in', 'out', 'direct'] };
// 数据起点：只在开放起点的问句里要查订单
async function fillStart(sol, env) {
  if (!sol || !sol.时间.open || sol.时间.started) return;
  sol.时间.started = true;
  let os = [];
  try { os = await env.ordersAll(); } catch (e) { os = []; }
  const modes = [].concat.apply([], sol.对象.map(o => MODES[o] || []));
  const st = P234.dataStart(os, modes.length ? modes : null);
  if (st) sol.时间.from = st;
}
// 查数前：补参数。只补模型没填的，开放起点／今年至今的起止由程序定（覆盖模型自己编的区间）
// 不写进给模型的工具说明（说明总字数有上限），只由程序补、白名单放行的参数
const HIDE = { getArrivals: { from: 1, to: 1, warehouse: 1, unit: 1 }, getInboundBatches: { warehouse: 1, unit: 1 }, getOutbound: { warehouse: 1, unit: 1, groupBy: 1, detail: 1 }, getApprovals: { view: 1 }, getPlanProgress: { view: 1 }, getSales: { view: 1 } };   // 问737 补：view 只由程序直出链带（逐张盈亏、久未提货），不进给模型的说明
function augment(sol, name, safe, props) {
  if (!sol || !sol.对象.length) return safe;   // 解题单没认出要核的对象（进出存价钱回款）就不替模型改参数
  const a = Object.assign({}, safe);
  const t = sol.时间;
  if (props.warehouse && sol.范围.仓库 && !a.warehouse) a.warehouse = sol.范围.仓库;
  if (props.unit && sol.范围.单位 && !a.unit) a.unit = sol.范围.单位 === '*' ? '全公司' : sol.范围.单位;
  if (props.from && props.to && (t.种类 === '累计' || t.种类 === '今年至今') && t.from) { a.from = t.from; a.to = t.to; if (t.open) a.since = true; }
  // 问句有明确区间、模型没给起止：按问句的区间查（不让工具的默认窗口顶替）
  else if (props.from && props.to && t.from && t.种类 !== '无(现状)' && !a.from && !a.to && !a.start && !a.end && !a.date && !a.n) { a.from = t.from; a.to = t.to; }
  // 问492：没说时段（无(现状)）的入库／出库取数，与 plan() 同一口径按本月查，不让工具的默认窗口（今天）顶替
  else if (props.from && props.to && t.种类 === '无(现状)' && !a.from && !a.to && !a.start && !a.end && !a.date && !a.n && name !== 'getInboundBatches' && (S.COVER[name] || []).some(c => c === '入库' || c === '出库')) {   // 问1081-22：入库批次是「最近几批」按批数取的，没说时段不按本月截（截了只剩本月几批，到货间隔统计行排不出）
    const m = S.monthDefault(sol); if (m) { a.from = m.from; a.to = m.to; }
  }
  return a;
}
const ACK = /^(?:好的|好|行|可以|明白|知道了|收到|嗯|OK|ok)[，,。.！!\s]*$/;
const first = s => String(s || '').split('\n').filter(x => x.trim())[0] || '';
async function finalize(o) {
  const { sol, outs, me, asst, env, today, text, TOOLS } = o;
  const rep = { sol: sol, plan: [], miss: [], fixed: false };
  if (!sol || !sol.对象.length) return { text, verified: true, rep };
  // 问493：denied 只指权限闸（无 result）；工具层自己拒的（result.refused，a1d8c8a1 起同样记 denied）仍走下面的核对与补查，不然模型自编的数无人拦
  if ((outs || []).some(x => x && x.denied && !(x.result && x.result.refused === true))) return { text, verified: true, rep };   // 本轮有工具被权限拦下：由原有的权限话术管，不在这里补查、不提别的单位账
  // 审核裁定-4：工具把这个单位的账拒了（越权问别家）：只出程序那句拒绝话，不挂「没核上」、不留模型正文，也不亮已核对
  const refd = (outs || []).filter(x => x && x.result && x.result.refused && x.result.text);
  if (refd.length && !(outs || []).some(x => x && !x.denied && x.result && !x.result.refused && !x.result.error && !x.result.ask && S.COVER[x.tool] && x.result.text)) {
    rep.check = '拒绝'; return { text: first(refd[refd.length - 1].result.text), verified: false, rep, ok: false, refused: true };
  }
  await fillStart(sol, env);
  let ck = S.check(sol, outs, TOOLS);
  if (ck.ok) {
    // 对象核上了，再核文字里的数和进出口径是不是都出自本轮工具结果；对不上整句换成工具自带的程序文字
    const au = require('./consist239.js').audit(text, outs, sol.对象, sol.问句);
    rep.check = '全项核上'; rep.consist = au;
    // 全公司：三本账各占一行，文字里三个单位名缺一个就整句换成分单位那份（问237）
    const uo = sol.范围.单位 === '*' ? outs.filter(x => x && !x.denied && x.result && x.result.data && x.result.data.units && x.result.text).pop() : null;
    // 问1004-121：问的是进出两样（对象不止一个）时，分单位那份每个对象各取一份；模型分两轮各调一个工具时，空表直答只留了最后一轮的话，漏了另一半
    const unitOuts = sol.范围.单位 === '*' ? outs.filter(x => x && !x.denied && x.result && x.result.data && x.result.data.units && x.result.text) : [];
    const per = sol.对象.map(ob => unitOuts.filter(x => S.COVER[x.tool] && S.COVER[x.tool].indexOf(ob) >= 0).pop()).filter((x, i, arr) => x && arr.indexOf(x) === i);
    const lns = x => String(x.result.text).split('\n').filter(z => z.trim() && !/^（以上数据取自/.test(z));
    const halfMiss = sol.对象.length > 1 && per.length > 1 && per.some(x => lns(x).some(z => String(text || '').indexOf(z.trim()) < 0));
    if (uo && (halfMiss || !['贸易分公司'].concat(require('./orgunits.js').CONSIGN_UNITS).every(n => String(text || '').indexOf(n) >= 0))) {
      rep.fixed = true; rep.consist.units = halfMiss ? '全公司进出只答了一半' : '全公司文字缺单位行';
      if (halfMiss) return { text: [].concat.apply([], per.map(lns)).slice(0, 12).join('\n'), verified: true, rep, ok: true, replaced: true, pick: null };
      return { text: String(uo.result.text).split('\n').filter(z => z.trim()).slice(0, 8).join('\n'), verified: true, rep, ok: true, replaced: true, pick: uo.result.table && uo.result.table.length ? uo : null };
    }
    if (au.bad.length || au.obj || ACK.test(String(text || '').trim())) {   // 审核裁定-4：模型只回一句「好的。」不算答了，换成程序那份
      const live = outs.filter(x => x && !x.denied && x.result && x.result.text && S.COVER[x.tool] && sol.对象.some(ob => S.COVER[x.tool].indexOf(ob) >= 0));
      // 取哪份结果：全公司要三行的（data.units）优先；其次只管这一个对象的专用工具；最后取最新的
      const rank = x => (sol.范围.单位 === '*' && x.result.data && x.result.data.units ? 2 : 0) + (S.COVER[x.tool].length === 1 ? 1 : 0);
      const pick = live.length ? live.slice().sort((x, y) => rank(y) - rank(x) || outs.indexOf(y) - outs.indexOf(x))[0] : null;
      if (pick) { rep.fixed = true; const pt = String(pick.result.text).split('\n').filter(z => z.trim()).slice(0, 6).join('\n'); return { text: pt, verified: true, rep, ok: true, replaced: true, pick: pick }; }
    }
    return { text, verified: true, rep, ok: true };
  }
  // 补查：按查数计划里能程序直查的项
  const pl = S.plan(sol, o.allowed, { ledger: !!(me && require('./data.js').ledgerUnit(me)) });
  rep.plan = pl.map(p => ({ 对象: p.对象, tool: p.tool, args: p.args, cannot: p.cannot }));
  const got = [];
  for (const it of pl) {
    if (!it.tool) continue;
    const def = TOOLS[it.tool]; if (!def) continue;
    try {
      const args = Object.assign({}, it.args);
      const r = await asst.answer(me, def.intent, args, today, env);
      if (r) { outs.push({ tool: it.tool, result: r, args: args, prog: true }); got.push({ it, r }); }
    } catch (e) { /* 补查失败：按查不了处理 */ }
  }
  ck = S.check(sol, outs, TOOLS);
  rep.miss = ck.miss.map(m => m.项 + ':' + m.话);
  if (ck.ok && got.length) {
    // 全项查回：由程序按查到的结果拼，不用模型那份对不上的文字
    const parts = [];
    if (got.some(g => g.it.consignNote)) parts.push('集采分公司、物资贸易总部各看本账，这里没有单算毛利，下面是该账的出库和到货。');
    const seen = {};
    got.forEach(g => { const f = first(g.r.text); if (f && !seen[f]) { seen[f] = 1; parts.push(f); } });
    rep.fixed = true;
    const tabs = got.filter(g => g.r.table && g.r.table.length);
    const withTab = new Set(tabs.map(g => g.it.tool)).size > 1 ? null : tabs.pop();   // 审核裁1：进出两张表（出库、到货）吨列各自合计，并成一张会对不上结论——两张以上不带表，数以文字为准
    return { text: parts.join('\n'), verified: true, rep, ok: true, replaced: true, pick: withTab ? { tool: withTab.it.tool, result: withTab.r, args: withTab.it.args } : null };
  }
  // 补不上：首句明说，不亮已核对
  const cd = S.canDo(sol);
  // 审核裁定-4：问的是本单位寄存账（集采、本部）：核上的那份程序文字照出，不留模型自己写的数（尤其是查不了的入库数）
  const own = sol.范围 && sol.范围.单位 && WH.CONSIGN.indexOf(sol.范围.单位) >= 0
    ? outs.filter(x => x && !x.denied && x.result && !x.result.refused && !x.result.error && !x.result.ask && x.result.text && x.result.data && x.result.data.unit === sol.范围.单位).pop() : null;
  if (own) return { text: S.missLead(ck.miss) + (cd ? cd + '。' : '') + '\n' + String(own.result.text).split('\n').filter(z => z.trim()).slice(0, 4).join('\n'), verified: false, rep, ok: false, replaced: true, pick: own };
  return { text: S.missLead(ck.miss) + (cd ? cd + '。' : '') + '\n' + dropMadeUpOptions(String(text || '')), verified: false, rep, ok: false };
}
// 问232-⑧／问239：留痕用的解题单摘要（脱敏：不带问句原文、金额、人名车牌）；生效的筛选条件逐项记，
// 问句里点了名（仓库、单位、规格）而工具参数里没带上的记进 dropped——「筛选被悄悄丢掉」的核对
function logOf(sol, rep, toolArgs) {
  if (!sol) return null;
  const sc = sol.范围 || {}, tm = sol.时间 || {}, r = rep || {};
  const blob = JSON.stringify((toolArgs || []).map(x => x && x.args)) + JSON.stringify((r.plan || []).map(x => x && x.args));
  const filters = {}; const dropped = [];
  [['仓库', sc.仓库], ['单位', sc.单位 === '*' ? '' : sc.单位], ['规格', sc.规格]].forEach(kv => {
    if (!kv[1]) return; filters[kv[0]] = String(kv[1]).slice(0, 20);
    if (blob.indexOf(String(kv[1])) < 0 && !(r.miss || []).some(m => m && m.项 === kv[0])) dropped.push(kv[0]);
  });
  if (sc.单位 === '*') filters.单位 = '全公司';
  return { 对象: (sol.对象 || []).slice(0, 6), 指标: (sol.指标 || []).slice(0, 4), 时间: { 种类: tm.种类 || '', from: tm.from || '', to: tm.to || '' }, 比较: (sol.比较 || []).slice(0, 3),
    filters: filters, dropped: dropped, check: r.check || (r.err ? '异常' : ''), fixed: !!r.fixed, miss: (r.miss || []).slice(0, 4).map(m => (m && m.项) || ''), plan: (r.plan || []).slice(0, 6).map(x => x && (x.tool || '无')) };
}
// 问235／问236：「查不了」时的可选项只由程序给（canDo／点选项）。模型自己编的备选（「按每月分别查」「各查一天」「你可以改成……」「方案一」）整行不要
const MADE_UP_OPT = /按每月|每月分别|逐月|分别查|各查一天|一天一天|你可以|您可以|可以(?:改为|改成|试试|试着)|或者(?:改|按|你|您)|方案[一二三四1-4]|选项[一二三四1-4]?|^\s*(?:[①②③④]|[1-4][.、)）])/;
function dropMadeUpOptions(t) {
  return String(t == null ? '' : t).split('\n').map(line => {
    if (!MADE_UP_OPT.test(line)) return line;
    const sens = line.match(/[^。！？!?]+[。！？!?]?/g) || [line];
    return sens.filter(z => !MADE_UP_OPT.test(z)).join('');
  }).filter((l, i, a) => l.trim() || (i > 0 && a[i - 1].trim() && i < a.length - 1)).join('\n').trim();
}
module.exports = { augment, finalize, fillStart, HIDE, logOf, dropMadeUpOptions };
