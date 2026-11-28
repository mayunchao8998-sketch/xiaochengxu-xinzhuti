// -*- coding: utf-8 -*-
// 问088 L183：程序按问题类型选规则段，不让模型自己选。
// 常驻守则里只有算保本价、赔赚、撑几天、资金占用、毛利这类才用到的两条（8、8-1，算法摊开）挪出 system，
// 问句里（和上一轮用户句）沾到这些词才放到问句后面的做法规则位；其余问题 system 少这两条，前缀更短。
// 开关 m23.rules，默认关；关时 system 原样（含这两条），本模块不出东西。
const NEED = /保本|赔|赚|亏|盈|毛利|利润|撑几天|能撑|资金占用|占用|压库|库龄|成本|算法|怎么算|周报|经营|卖还是压|报价|划算|值不值/;
function needed(q, history) {
  const prev = (Array.isArray(history) ? history : []).filter(m => m && m.role === 'user').slice(-1).map(m => String(m.content || '')).join('');
  return NEED.test(String(q || '')) || NEED.test(prev);
}
function text(me, q, history, on) {
  if (!on || !needed(q, history)) return '';
  const lines = require('./assistant.js').calcRules(me).filter(Boolean);
  return lines.length ? '\n' + lines.join('\n') : '';
}
module.exports = { text, needed, NEED };
