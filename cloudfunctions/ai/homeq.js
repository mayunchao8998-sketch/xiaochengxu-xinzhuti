// -*- coding: utf-8 -*-
// 问942：问AI 首屏「待问问题」。只放让 AI 回答的一句话提问；每条点开＝用户自己发了这句，走问940／问932 固定流程：
//   程序按本表并行取数、一次成文，不让模型先选工具（慢、会选错、会答「AI 不能用」）。
// 本表只列「快路径／数字快路径／场景表直答不了」的问法；直答能答的问法不在此表，原样发出。
// 每条自带：本岗位要有这个功能的权限（INTENTS 岗位表）、单位／额度闸（闸住的这条不出，不让点了才说看不了）。
// 签发走 pickstore（与追问胶囊同一套签名），calls 不下发前端；点选回传 { pid, oid }。
'use strict';
const pruneArgs = o => { const r = {}; Object.keys(o || {}).forEach(k => { if (o[k] !== undefined && o[k] !== '') r[k] = o[k]; }); return r; };
const C = (tool, args) => ({ tool, args: pruneArgs(args) });
const ymd = d => d.toISOString().slice(0, 10);

// ask → { intent, calls(today) , gate?(me) }
const TABLE = {
  '库存压了多少': { intent: 'fnStockValue', calls: () => [C('getStockValue', {})] },
  '各规格还能撑几天': { intent: 'runout', calls: () => [C('getRunout', {})] },
  '额度用了多少': { intent: 'credit', calls: () => [C('getCredit', {})], gate: me => require('./fundgate.js').creditSeeOk(me) },
  '待开票有几单': { intent: 'unbilled', calls: () => [C('getUnbilled', {})] },
  '我本月出了多少货': { intent: 'mySales', calls: t => [C('getMySales', { start: t.slice(0, 8) + '01', end: t })] },
  '我现在能提哪些货': { intent: 'stock', calls: () => [C('getStock', {})] },
  '我名下待办有哪些': { intent: 'docStatus', calls: () => [C('getDocStatus', {})] },
  'Φ12×12000还剩多少': { intent: 'stock', calls: () => [C('getStock', { spec: 'Φ12×12000' })] },
  'Φ25×12000还剩多少': { intent: 'stock', calls: () => [C('getStock', { spec: 'Φ25×12000' })] },
  '最近入库有哪些批次': { intent: 'inboundBatches', calls: () => [C('getInboundBatches', {})], gate: me => !require('./followups.js').toolGated(me, 'getInboundBatches') }
};

function bjToday(now) { return ymd(new Date((now || new Date()).getTime() + 8 * 3600 * 1000)); }

// 本岗位能不能点这一条：表里有就按岗位表＋闸；表里没有的（直答问法）原样放行
function allowed(me, ask, INTENTS) {
  const d = TABLE[ask];
  if (!d) return true;
  const row = INTENTS && INTENTS[d.intent];
  if (!row || row.roles.indexOf(me && me.role) < 0) return false;
  try { if (d.gate && !d.gate(me)) return false; } catch (e) { return false; }
  return true;
}

// suggest：[{key,label,ask,kb?}]；返回 { suggest, pick }——表里有的条目带 oid，pick 为签发后的 { pid, opts }
function attach(me, suggest, INTENTS, o) {
  const list = (Array.isArray(suggest) ? suggest : []).filter(x => x && allowed(me, x.ask, INTENTS));
  const t = bjToday(o && o.now);
  const opts = [], idx = {};
  list.forEach(x => {
    const d = TABLE[x.ask];
    if (!d) return;
    idx[x.key] = opts.length;
    opts.push({ t: x.label, send: x.ask, act: 'send', calls: d.calls(t), fixed: true });
  });
  if (!opts.length) return { suggest: list };
  const pk = require('./pickstore.js').issue(me, { kind: 'next', lead: '', src: '', opts });
  return {
    suggest: list.map(x => idx[x.key] == null ? x : Object.assign({}, x, { oid: pk.opts[idx[x.key]].oid })),
    pid: pk.pid
  };
}

// 没带 pick 的问句恰是表里一句：服务端自己还原一个固定取数的选项（与 attach 签发的同形）
function synth(me, question, INTENTS, o) {
  const ask = String(question || '').trim();
  const d = TABLE[ask];
  if (!d || !allowed(me, ask, INTENTS)) return null;
  return { ok: true, kind: 'next', src: '', opt: { t: ask, send: ask, act: 'send', calls: d.calls(bjToday(o && o.now)), fixed: true } };
}

module.exports = { TABLE, allowed, attach, synth, bjToday };
