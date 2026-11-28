// 2026-11-12 问953-B7 库房对账异常：读 recon_exceptions（库房台账与系统对不上、迟到上传等，系统发现时自动记的），给事实，不下结论。
//   问「账上和实物对得上吗」「库存对不上」「对账有没有异常」都查这个。它是系统已发现的差异记录，不是逐批点库；没有未处理记录只说「没有未处理的对账异常」，不说「全部对得上」。
//   口径：状态 open＝未处理、resolved＝已处理；差＝系统吨－台账吨（吨，3 位）；按记录日期筛区间（不填＝全部未处理，不限日期）。
//   范围：两类领导（公司级）和运维；分公司领导、其他岗位一律拒。
'use strict';
const IN = require('./insight.js');
const T2 = require('./tools2.js');

const ROLES = ['boss', 'admin'];
const MAX_TOPN = 50;
const DIR = { out: '出库', inn: '入库', in: '入库' };
const t3 = v => (Math.round(Number(v || 0) * 1000) / 1000).toFixed(3);
const ymd = v => { const s = v instanceof Date ? v.toISOString() : String((v && v.$date) || v || ''); return s.slice(0, 10); };

async function answer(me, args, today, env) {
  const g = IN.gate(me, ROLES, '库房对账异常'); if (g) return g;
  args = args || {};
  const st = String(args.status || 'open').toLowerCase();
  if (['open', 'resolved', 'all'].indexOf(st) < 0) return { text: '状态只有未处理（open）、已处理（resolved）、全部（all）。', table: [] };
  let topN = Number(args.topN); if (!Number.isFinite(topN) || topN < 1) topN = 10; topN = Math.min(MAX_TOPN, Math.floor(topN));
  const hasSpan = !!(args.start || args.end || args.from || args.to);
  const sp = hasSpan ? T2.spanInfo(args, today, 30) : null;
  let rows;
  try { rows = await (env.reconEx ? env.reconEx() : Promise.resolve(null)); } catch (e) { rows = null; }
  if (!Array.isArray(rows)) return { text: '现在查不到对账异常记录，请稍后再问。', table: [] };
  // 2026-11-12 问1004 d7151③：记录行上没有账本字段，按所连订单（orderIds，缺则同日同车牌）认账本；三本账分开出数、不跨账合计；认不出的单列「未能归属」，不并入任何一家
  let ords = []; try { ords = (env.ordersRaw ? await env.ordersRaw() : (env.ordersAll ? await env.ordersAll() : [])) || []; } catch (e) { ords = []; }   // 用原表：点集采／本部时 ordersAll 已换成抹掉货主的本账
  const byId = {}, byTruck = {}; ords.forEach(o => { if (!o) return; byId[String(o._id)] = o; if (o.truck) (byTruck[ymd(o.date) + '|' + o.truck] = byTruck[ymd(o.date) + '|' + o.truck] || []).push(o); });
  const OUX = require('./orgunits.js');
  const bookName = o => { const so = String((o && o.stockOwner) || ''); return !so ? '自营' : (OUX.isConsignUnit(so) ? (/集采|集中采购/.test(so) ? '集采' : '本部') : '外部寄存'); };
  const bookOfRow = x => {
    const hit = (Array.isArray(x.orderIds) ? x.orderIds : []).map(i => byId[String(i)]).filter(Boolean);
    const cand = hit.length ? hit : (byTruck[ymd(x.date) + '|' + x.truck] || []);
    const bs = Array.from(new Set(cand.map(bookName)));
    return bs.length === 1 ? bs[0] : '未能归属';
  };
  const unitArg = String(args.unit || '').trim();
  const wantBook = !unitArg || /^(\*|全公司)$/.test(unitArg) ? '' : (/集采|集中采购/.test(unitArg) ? '集采' : /本部|总部|物贸/.test(unitArg) ? '本部' : /自营|贸易分公司/.test(unitArg) ? '自营' : '');
  rows = rows.filter(x => x).map(x => Object.assign({}, x, { _book: bookOfRow(x) })).filter(x => !wantBook || x._book === wantBook);
  rows = rows.filter(x => x && (st === 'all' || String(x.status || 'open') === st) && (!sp || (ymd(x.date) >= sp.a && ymd(x.date) <= sp.b)));
  rows.sort((x, y) => ymd(y.date).localeCompare(ymd(x.date)) || String(y._id).localeCompare(String(x._id)));
  const label = st === 'open' ? '未处理' : st === 'resolved' ? '已处理' : '全部';
  const span = sp ? sp.a + ' 至 ' + sp.b + ' ' : '';
  if (!rows.length) return { text: span + '库房对账异常记录里没有' + label + '的（这是系统发现差异时自动记的记录，不是逐批点库）。', table: [], data: { n: 0, status: st } };
  // 一次回包只出一本账：点名了按点名的，没点名先出自营（没有自营记录就出排在最前的那本），其余账本只提示「请点名再问」、不给数、不合计
  const BOOKS = ['自营', '集采', '本部', '外部寄存', '未能归属'].filter(b => rows.some(x => x._book === b));
  const shown = wantBook || BOOKS[0];
  const others = BOOKS.filter(b => b !== shown);
  rows = rows.filter(x => x._book === shown);
  const byBook = {}; byBook[shown] = rows.length;
  const byKind = {}; rows.forEach(x => { const k = String(x.kindText || x.kind || '其他'); byKind[k] = (byKind[k] || 0) + 1; });
  const kinds = Object.keys(byKind).sort((a, b) => byKind[b] - byKind[a]);
  const pick = rows.slice(0, topN);
  const line = x => ymd(x.date) + ' ' + (DIR[x.dir] || '') + (x.truck ? ' ' + x.truck : '') + ' ' + String(x.kindText || x.kind || '');
  const head = span + label + '的库房对账异常 ' + rows.length + ' 条（' + kinds.map(k => k + ' ' + byKind[k]).join('、') + '）。' + (shown !== '自营' ? '（' + shown + (shown === '未能归属' ? '' : '账') + '）' : '')
    + (others.length ? '另有' + others.join('、') + (others.some(o => o !== '未能归属') ? '账' : '') + '的记录，各账分开出、不跨账合计，请点名账本再问。' : '');
  return {
    text: head + '最近：' + pick.slice(0, 3).map(x => '[' + x._book + '] ' + line(x)).join('；') + '。',
    table: pick.map(x => ({ 账本: x._book, 日期: ymd(x.date), 方向: DIR[x.dir] || '', 车牌: String(x.truck || ''), 类型: String(x.kindText || x.kind || ''), '台账（吨）': t3(x.ledgerW), '系统（吨）': t3(x.systemW), '差（吨）': t3(Number(x.systemW || 0) - Number(x.ledgerW || 0)), 状态: String(x.status || 'open') === 'open' ? '未处理' : '已处理' })),
    data: { n: rows.length, status: st, byKind: byKind, byBook: byBook, shown: pick.length }
  };
}

module.exports = { answer, ROLES, MAX_TOPN };
