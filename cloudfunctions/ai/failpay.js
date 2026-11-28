// -*- coding: utf-8 -*-
// 问556 A：校对失败的回包只走白名单。数格、出处、版本条、追问、按此提、图表、链接、研判尾巴等一律不出，
// 以后回包新增字段默认也不出（要出就在这里加）。不改模型原话；失败回包不带 hsig，前端也不把失败气泡带进下一问的上文。
'use strict';
function build(o) {
  const d = {
    intent: o.intent || '', text: String(o.text || ''), verified: false,
    unverified: o.guest ? undefined : (Array.isArray(o.unverified) ? o.unverified.slice(0, 8).map(x => String(x).slice(0, 24)) : []),
    steps: o.steps || [], quicks: o.quicks, qsig: o.qsig, mode: o.mode || undefined, proc: o.proc,
    table: [], cells: [], tsig: '', ttl: ''
  };
  if (!o.pnl) { d.revFail = true; d.revKinds = (o.kinds || []).slice(0, 5); }   // 前端见 revFail：只一行原因＋一个「重试」
  return d;
}
module.exports = { build };
