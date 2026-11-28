// -*- coding: utf-8 -*-
// 问088 L169：长对话中途重新压入三条最重要的硬规则（只复用守则里已有的三条，不新增守则长度）。
// 放在最近一轮问句后面的提醒位（原来的「长对话提醒」之后），不进 system 前缀，不动缓存；开关 m23.remind，默认关。
const BASE = '\n（长对话提醒：本公司的数一律按当前身份调工具现查，前面几轮里的数和单号不作依据；查不到就说这个还查不了，不编。）';
const RULES = '\n（硬规则再提一遍：金额只引用工具给的数，不自己算；决定交给人，不替人拍板；山晋先款后货、不做应收，集采、本部的应收按工具结果说。）';
const USER_TURNS = 3, RULE_TURNS = 5;
const turns = h => (Array.isArray(h) ? h : []).filter(m => m && m.role === 'user').length;
function text(history, on) {
  const n = turns(history);
  if (n < USER_TURNS) return '';
  return on && n >= RULE_TURNS ? BASE + RULES : BASE;
}
module.exports = { text, BASE, RULES, USER_TURNS, RULE_TURNS };
