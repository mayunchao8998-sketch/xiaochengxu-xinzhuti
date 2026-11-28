// -*- coding: utf-8 -*-
// 问168 时机①：开答前判歧义，命中就直接给选项，不调模型、不占额度（点选那次才占）。纯程序，不查库：名单由调用方按调用人范围裁好传进来。
// 返回：{ pick }（要问）｜{ note }（不问，答首写口径）｜null（不问）。
// 规则：人名同时是员工和客户名 → 问；只中员工 → 不问，按名下查；只中客户/都不中 → 不问；时间词含糊 → 问；规格缺 → 问；提货裸数字缺单位 → 问。
// 一次只问一个；同会话同句已问过 → 不再问。选项文字全部来自程序（名单、规格表、固定词），模型不能自编。
'use strict';
const SQ = require('./staffq.js');
const { SPECS } = require('./specs.js');
const { SPEC_ALIAS } = require('./alias.js');
const ALIAS_ALL = Object.keys(SPEC_ALIAS).reduce((a, m) => a.concat(SPEC_ALIAS[m]), []);   // 回考修二 项2：口语写法（螺纹18九米、18九米…）也算已点名规格，不反问
// 问798：问句里已经点了规格就不反问——去掉空格、φ 统一成 Φ 再对规格表（「盘螺 Φ6」「盘螺φ6」「盘螺6」「盘螺8mm」「高线 Φ8」写法都认；品类＋直径只在表里有这个直径时认）
function specNamed(q) {
  const qn = String(q || '').replace(/\s+/g, '').replace(/φ/g, 'Φ');
  if (SPECS.some(s => qn.indexOf(s.name) >= 0)) return true;
  const m = /(盘螺|高线)Φ?(\d{1,2})(?!\d)(?:mm|毫米)?/.exec(qn);
  return !!(m && SPECS.some(s => s.name === m[1] + 'Φ' + m[2]));
}
const OUT_RE = /出了?多少|出库|出货|发了?多少|发货|拉走|提走|出了几/;
const VAGUE = /最近|这段时间|前阵子|前几天|这几天|这些天|近期|近来|这阵子|前段时间|一阵子|过去一段时间/;   // 问227 第 2 步：近期、这阵子这类也算含糊
const EXPLICIT = /今天|昨天|前天|本月|这个月|上月|上个月|本周|这周|上周|近\s*\d+|\d+\s*(号|日|月|天)|\d{4}|年/;
const AGG_RE = /一共|合计|总量|总共|全部|所有|各规格|加起来/;
// 问666 G18：主销规格不写死（三家各一本账，各家不同）。由调用方按本单位隔离范围取近 30 天出库吨数（getOutbound 的 data.bySpec），这里只按品类挑吨数最大的规格；没数据返回空，走势类退回问规格
function mainSpecOf(bySpec) {
  const out = {};
  (Array.isArray(bySpec) ? bySpec : []).forEach(r => {
    const sp = SPECS.filter(x => x.name === (r && r.spec))[0], t = Number(r && r.tons);
    if (!sp || !(t > 0)) return;
    const k = sp.cat === '盘螺' ? '盘螺' : sp.cat === '螺纹钢' ? '螺纹钢' : '';
    if (k && (!out[k] || t > out[k].t)) out[k] = { name: sp.name, t };
  });
  return Object.keys(out).reduce((a, k) => { a[k] = out[k].name; return a; }, {});
}
const BATCH_RE = /批次|入库批|进价明细/, TREND_RE = /走势|涨跌|涨了|跌了/;
const UNIT_RE = /提\s*(\d+(?:\.\d+)?)(?!\s*[\d.]*\s*(?:吨|车|件|根|捆|支|t|T))/;

function addDays(s, n) { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function monthRange(today, back) { const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1 - (back || 0); const a = new Date(Date.UTC(y, m, 1)), b = new Date(Date.UTC(y, m + 1, 0)); return [a.toISOString().slice(0, 10), b.toISOString().slice(0, 10)]; }
const has = (allowed, t) => Array.isArray(allowed) && allowed.indexOf(t) >= 0;
const topicTool = q => OUT_RE.test(q) ? 'getOutbound' : /销售|卖了/.test(q) ? 'getSales' : /毛利|利润/.test(q) ? 'getMargin' : '';

// 同会话同句已问过：历史里有 pick.kind=ask 且 src 相同
function askedBefore(history, q) {
  return (Array.isArray(history) ? history : []).some(h => { const p = h && (h.pick || (h.data && h.data.pick)); return p && p.kind === 'ask' && p.src === q; });
}
const other = q => ({ t: '其他，自己写', send: q, act: 'fill', tone: 'mute' });
// 问1191：选项说明（提问卡的一行灰字）。全由程序从已有数据拼：规格表、客户名单、时间区间、名册；没有数据就不写，不编、不让模型写
const specDesc = n => { const s = SPECS.filter(x => x.name === n)[0]; return s ? s.cat + '，定尺 ' + s.len + ' 米' : ''; };
const clip = (s, n) => String(s || '').slice(0, n);

// ctx: { staff:[staffq.build 名册], custNames:[调用人看得到的客户名], today:'YYYY-MM-DD', allowed:[工具名], history:[] }
function detect(q, me, ctx) {
  ctx = ctx || {}; q = String(q || '').trim();
  const role = me && me.role;
  if (!q || !role || role === 'wenxi') return null;
  if (askedBefore(ctx.history, q)) return null;
  const allowed = ctx.allowed, today = ctx.today;
  // 1 人名：员工还是客户
  if (OUT_RE.test(q) && has(allowed, 'getOutbound') && ['boss', 'admin', 'sales'].indexOf(role) >= 0) {
    const p = SQ.fromQuestion(ctx.staff, q);
    if (p && p.role === 'sales') {
      const mine = SQ.idsOf(me);
      const self = role === 'sales' && p.ids.some(x => mine.indexOf(x) >= 0);
      if (role === 'sales' && !self) return null;   // 业务经理问别人：沿用工具层拒答，不给「某某名下」选项
      const custs = (ctx.custNames || []).filter(n => n && n.indexOf(p.name) >= 0).slice(0, 3);
      if (!custs.length) return { note: '按业务经理 ' + p.name + ' 名下查' };
      const who = self ? '我自己' : '业务经理' + p.name;
      const cc = custs.map(n => ({ tool: 'getOutbound', args: { party: n } })), sc = { tool: 'getOutbound', args: { sales: p.name } };
      return { pick: { kind: 'ask', header: '人名', src: q, lead: '「' + p.name + '」有两种可能，查哪一个？', opts: [
        { t: who + '名下的出库', desc: clip((p.orgUnit || '') + '业务经理' + p.name, 60), send: who + '名下的出库', act: 'send', tone: 'rec', calls: [sc] },
        { t: '客户名含「' + p.name + '」的出库（' + custs.length + ' 家）', desc: clip(custs.slice(0, 2).join('、') + (custs.length > 2 ? ' 等' : ''), 60), send: '客户名含「' + p.name + '」的出库', act: 'send', calls: cc },
        { t: '两个都查', desc: '两路出库放在一起看', send: who + '名下和客户名含「' + p.name + '」的出库都查', act: 'send', calls: [sc].concat(cc) },
        other(q)] } };
    }
  }
  // 2 时间段不明
  const tool = topicTool(q);
  if (tool && has(allowed, tool) && today && VAGUE.test(q) && !EXPLICIT.test(q) && !/最近/.test(q)) {   // 问276-1：「最近」不反问，服务端兜底近 7 天（问196），其余含糊词照问
    const m0 = monthRange(today, 0), m1 = monthRange(today, 1);
    const rs = [['近 7 天', addDays(today, -6), today], ['近 30 天', addDays(today, -29), today], ['本月', m0[0], today], ['上月', m1[0], m1[1]]];
    return { pick: { kind: 'ask', header: '时间段', src: q, lead: '要看哪一段时间？', opts: rs.map((r, i) => ({ t: r[0], desc: r[1] + ' 至 ' + r[2], send: q.replace(VAGUE, r[0]), act: 'send', tone: i === 0 ? 'rec' : undefined, calls: [{ tool, args: { from: r[1], to: r[2] } }] })).concat([other(q)]) } };
  }
  // 2b 单位不明（问227 第 2 步）：公司领导、运维问「分公司」没说是哪一家，不猜、给选项；说了具体单位、说了各／所有／全部的不问
  if (tool && has(allowed, tool) && (role === 'boss' || role === 'admin') && /分公司/.test(q) && !/各|所有|全部|每个|汇总|合计|比较|对比/.test(q)) {
    const OU = require('./orgunits.js').ORG_UNITS || [];
    if (!OU.some(u => q.indexOf(u) >= 0 || q.indexOf(u.replace(/分公司$/, '')) >= 0 && u.length > 3 && /分公司$/.test(u))) {
      const us = OU.filter(u => /分公司$/.test(u) && !require('./orgunits.js').isCancelledUnit(u)).slice(0, 4);   // 问623：已撤单位（ORG_CANCELLED）不再进选项
      if (us.length >= 2) return { pick: { kind: 'ask', header: '分公司', src: q, lead: '要看哪一家分公司？', opts: us.map((u, i) => ({ t: u, send: q.replace('分公司', u), act: 'send', tone: i === 0 ? 'rec' : undefined })).concat([other(q)]) } };
    }
  }
  // 3 规格不明（批次明细、走势这类必须带规格的工具）
  const sTool = BATCH_RE.test(q) ? 'getInboundBatches' : TREND_RE.test(q) ? 'getPriceHistory' : '';
  if (sTool && has(allowed, sTool) && !specNamed(q) && !ALIAS_ALL.some(a => a.length >= 4 && q.indexOf(a) >= 0)) {
    let cand = [];
    if (/盘螺/.test(q)) cand = SPECS.filter(s => s.cat === '盘螺').map(s => s.name);
    else if (/螺纹/.test(q)) {
      const d = /Φ?\s*(\d{2})(?!\d)/.exec(q);
      cand = d ? SPECS.filter(s => s.cat === '螺纹钢' && s.name.indexOf('Φ' + d[1] + '×') === 0).map(s => s.name)
               : ['Φ16×12000', 'Φ18×12000', 'Φ20×12000', 'Φ25×12000'].filter(n => SPECS.some(s => s.name === n));
    }
    cand = cand.slice(0, 4);
    // 问261-5：问句没点规格、本来要反问时，用本人常看规格代替反问；问合计／总量／全部的不收窄，照原样反问
    if (cand.length >= 2 && ctx.fav && !AGG_RE.test(q)) {
      const f = String(ctx.fav), hit = SPECS.filter(s => s.name === f || (f.indexOf('×') < 0 && s.name.indexOf(f + '×') === 0));
      const cat = /盘螺/.test(q) ? '盘螺' : '螺纹钢', named = /Φ?\s*\d{2}(?!\d)/.test(q);   // 问句已点直径的，常看规格须在该直径之内；没点直径的，同品类即可
      if (hit.length === 1 && (cand.indexOf(hit[0].name) >= 0 || (!named && hit[0].cat === cat))) return { narrow: { spec: hit[0].name, lead: '按常看的 ' + f + ' 算：', q: q + '（' + hit[0].name + '）', tool: sTool } };
    }
    // 问666 G18：走势／价格类（getPriceHistory）能合理假设就不反问——问句没点规格也没常看规格时，取本单位近 30 天出库吨数最大的规格（ctx.mainSpec，调用方按单位隔离范围取），首句写明，要别的再说；没数据（取不到、候选里没有）仍照原样反问。批次明细等不动；问合计／全部的仍反问
    if (cand.length >= 2 && sTool === 'getPriceHistory' && !AGG_RE.test(q) && ctx.mainSpec) {
      const pickN = ctx.mainSpec[/盘螺/.test(q) ? '盘螺' : '螺纹钢'];
      const named0 = /Φ?\s*\d{2}(?!\d)/.test(q);   // 没点直径：本单位主销规格不限于候选里那四个（也可能是 9 米）；点了直径：必须在该直径的候选里
      if (pickN && (named0 ? cand.indexOf(pickN) >= 0 : true)) return { narrow: { spec: pickN, lead: '先按本单位近 30 天出库最多的规格 ' + pickN + ' 看，要别的规格直接说：', q: q + '（' + pickN + '）', tool: sTool } };
    }
    if (cand.length >= 2) return { pick: { kind: 'ask', header: '规格', src: q, lead: '查哪个规格？', opts: cand.map((n, i) => ({ t: n, desc: specDesc(n), send: q + '（' + n + '）', act: 'send', tone: i === 0 ? 'rec' : undefined, calls: [{ tool: sTool, args: { spec: n } }] })).concat([{ t: '全部规格', desc: '各规格合在一起', send: q + '（全部规格）', act: 'send', calls: [{ tool: sTool, args: sTool === 'getPriceHistory' ? { spec: '全部规格' } : {} }] }]) } };   // 问367-3：走势工具不带规格会整句「请说是哪个规格」，全部规格明说
  }
  // 4 单位不明（提计划裸数字）
  const um = UNIT_RE.exec(q);
  if (um && has(allowed, 'draftPlan') && /提货|计划|提/.test(q)) {
    const n = um[1], at = q.indexOf(um[0]) + um[0].length;
    const mk = u => q.slice(0, at) + ' ' + u + q.slice(at).replace(/^\s+/, '');
    return { pick: { kind: 'ask', header: '数量', src: q, lead: '这个数是多少？', opts: [
      { t: n + ' 吨', send: mk('吨'), act: 'send', tone: 'rec' }, { t: n + ' 车', send: mk('车'), act: 'send' }, other(q)] } };
  }
  return null;
}

// 问652-③：规格歧义（工具回「是A还是B？」）时的选项，全部取自工具结果里的候选规格；点选按所选规格带原参数重查同一个工具，不经模型
function specPick(q, sa) {
  const cands = (sa && Array.isArray(sa.cands) ? sa.cands : []).filter((c, i, a) => typeof c === 'string' && a.indexOf(c) === i).slice(0, 4);
  if (cands.length < 2 || !sa.tool) return undefined;
  const src = String(q || '').trim();
  return { kind: 'ask', header: '规格', src, lead: '是' + cands.join('还是') + '？', opts: cands.map((n, i) => ({ t: n, desc: specDesc(n), send: src + '（' + n + '）', act: 'send', tone: i === 0 ? 'rec' : undefined, calls: [{ tool: sa.tool, args: Object.assign({}, sa.args || {}, { spec: n }) }] })).concat([other(src)]) };
}

module.exports = { specPick, detect, askedBefore, OUT_RE, VAGUE, addDays, mainSpecOf };
