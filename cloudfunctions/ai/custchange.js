// -*- coding: utf-8 -*-
// 2026-11-12 问953-A4 客户新增／久未下单／月度客户数：从成交单（出库、直发）推出，系统没有单独的「客户建档日」，以首张成交单日期当「新客户」。
//   范围＝调用人自己读得到的成交单（env.ownOrders：业务经理只自己名下、分公司领导只本单位、两单位寄存账只本账），首单日期按这个范围算，回答里照实交代。
//   三种看法：new 区间内首次成交的客户；idle 最近一次成交距今超过 N 天的客户；monthly 近几个月每月下单客户数、新客户数、上月下过本月没下的客户数。
//   全部程序算、不进模型；不出钱的数（只家数、笔数、日期、吨数）。
'use strict';
const core = require('./core.js');
const T2 = require('./tools2.js');
const CN = require('./custname.js');
const IN = require('./insight.js');

const ROLES = ['boss', 'admin', 'sales'];
const t3 = v => (Math.round(Number(v || 0) * 1000) / 1000).toFixed(3);
const isDeal = o => !!o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && o.channel !== 'internal' && !o._other && !o.stockOwner;
const tonsOf = o => (o.items || []).reduce((t, it) => t + (Number(it.weight) || 0), 0);

// 每个客户的成交概况：首单日、末单日、笔数、吨数、各月出现过
function profile(os) {
  const m = Object.create(null);
  (os || []).forEach(o => {
    if (!isDeal(o)) return;
    const d = String(o.date || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    const n = CN.custOf(o); if (!n || n === CN.NO_CO) return;
    const c = m[n] || (m[n] = { name: n, first: d, last: d, firstCode: String(o.code || ''), n: 0, tons: 0, months: Object.create(null) });
    if (d < c.first) { c.first = d; c.firstCode = String(o.code || ''); }
    if (d > c.last) c.last = d;
    c.n++; c.tons += tonsOf(o); c.months[d.slice(0, 7)] = 1;
  });
  return Object.keys(m).map(k => m[k]);
}
const monthAdd = (ym, k) => { const y = Number(ym.slice(0, 4)), mm = Number(ym.slice(5, 7)) - 1 + k; const yy = y + Math.floor(mm / 12), m2 = ((mm % 12) + 12) % 12; return yy + '-' + String(m2 + 1).padStart(2, '0'); };

async function answer(me, args, today, env) {
  const g = IN.gate(me, ROLES, '客户新增与久未下单'); if (g) return g;
  args = args || {};
  const os = typeof env.ownOrders === 'function' ? await env.ownOrders() : await env.orders();
  const ps = profile(os);
  const scope = '首单、末单都按您能看到的成交单算（系统没有单独的客户建档日，以第一张成交单当新客户）。';
  if (!ps.length) return { text: '您能看到的成交单里还没有客户。', table: [], data: { n: 0 } };
  const view = String(args.view || '').toLowerCase();
  if (view === 'idle') {
    const days = Math.max(1, Math.min(365, Math.round(Number(args.days) || 30)));
    const rows = ps.map(c => ({ c: c, since: core.daysFrom(c.last, today) })).filter(x => x.since >= days).sort((a, b) => b.since - a.since);
    if (!rows.length) return { text: '最近一次成交距今超过 ' + days + ' 天的客户：没有。' + scope, table: [], data: { n: 0, days: days } };
    const top = rows.slice(0, 20);
    return {
      text: '最近一次成交距今超过 ' + days + ' 天没下单的客户共 ' + rows.length + ' 家' + (rows.length > top.length ? '，下面列最久的 ' + top.length + ' 家' : '') + '。' + scope,
      table: top.map(x => ({ 客户: x.c.name, 最近成交: x.c.last, '未下单（天）': String(x.since), '累计成交（笔）': String(x.c.n), '累计成交（吨）': t3(x.c.tons) })),
      data: { n: rows.length, days: days, rows: top.map(x => ({ name: x.c.name, last: x.c.last, since: x.since, n: x.c.n })) }
    };
  }
  if (view === 'monthly') {
    const k = Math.max(1, Math.min(12, Math.round(Number(args.months) || 3)));
    const cur = today.slice(0, 7), rows = [];
    for (let i = k - 1; i >= 0; i--) {
      const ym = monthAdd(cur, -i), prev = monthAdd(ym, -1);
      const act = ps.filter(c => c.months[ym]), fresh = ps.filter(c => c.first.slice(0, 7) === ym);
      const lost = ps.filter(c => c.months[prev] && !c.months[ym]);
      rows.push({ ym: ym, active: act.length, fresh: fresh.length, lost: lost.length });
    }
    const note = '本月（' + cur + '）只算到今天；「上月下过本月没下」是月内还没再下单的客户数，月末才定。';
    return {
      text: '近 ' + k + ' 个月每月下单的客户数、新客户数、上月下过本月没下单的客户数见下表。' + note + scope,
      table: rows.map(r => ({ 月份: r.ym, '下单客户（家）': String(r.active), '新客户（家）': String(r.fresh), '上月下过本月没下（家）': String(r.lost) })),
      data: { months: k, rows: rows }
    };
  }
  // 缺省＝新客户
  const sp = T2.spanInfo(args, today, 'month');
  const rows = ps.filter(c => c.first >= sp.a && c.first <= sp.b).sort((a, b) => (a.first < b.first ? 1 : -1));
  const head = sp.a + ' 至 ' + sp.b;
  if (!rows.length) return { text: head + ' 没有首次成交的新客户。' + scope, table: [], data: { n: 0, from: sp.a, to: sp.b } };
  const top = rows.slice(0, 20);
  return {
    text: head + ' 首次成交的新客户 ' + rows.length + ' 家' + (rows.length > top.length ? '，下面列最近的 ' + top.length + ' 家' : '') + '。' + scope,
    table: top.map(c => ({ 客户: c.name, 首单日期: c.first, 首单单号: c.firstCode, '累计成交（笔）': String(c.n), '累计成交（吨）': t3(c.tons) })),
    data: { n: rows.length, from: sp.a, to: sp.b, rows: top.map(c => ({ name: c.name, first: c.first, code: c.firstCode })) }
  };
}

module.exports = { answer, profile, ROLES };
