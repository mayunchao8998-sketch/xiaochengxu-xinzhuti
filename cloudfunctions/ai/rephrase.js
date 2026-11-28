// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问237-4：服务端记「改写重问」——同一个人在 N 分钟内把刚问过的事换个说法再问，ailogs 里那条记 rephrase:true（只加字段，不改界面、不改回答）。
//  判法（程序判，不进模型）：
//   ①上一条是同一个人、N 分钟内、已答（ok）、问句指纹不同，且意图相同（同一件事换了说法）；
//   ②或者本句开头就是「我是说／不是这个意思／换个问法／再问一次」这类改口话，且 N 分钟内有上一条。
//  问句本身不入库：只存指纹 qfp（归一化后的短哈希），用来跟下一问比；无痕的人不记。
const WINDOW_MIN = 10;
const REPHRASE_RE = /^(?:我是说|我的意思是|我问的是|不是这个意思|不是这个|不对[，,\s]|换个(?:问法|说法)|重新问|再问一次|我再问一遍|我换个问法)/;
function norm(q) { return String(q == null ? '' : q).toLowerCase().replace(/[\s，。,.？?！!、；;：:“”"'（）()【】\[\]]/g, ''); }
function fp(q) {
  const s = norm(q);
  if (!s) return '';
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
// prev：同一个人最近一条助手留痕 { at, ok, intent, qfp }；now：毫秒
function judge(prev, cur, now, minutes) {
  const win = (minutes || WINDOW_MIN) * 60000;
  if (!prev || !cur) return false;
  const pt = prev.at instanceof Date ? prev.at.getTime() : (prev.at && prev.at.getTime ? prev.at.getTime() : (typeof prev.at === 'string' ? Date.parse(prev.at) : Number(prev.at)));
  if (!(pt > 0) || now - pt > win || now < pt) return false;
  if (REPHRASE_RE.test(String(cur.q || '').trim())) return true;
  if (prev.ok !== true || !cur.qfp || !prev.qfp || cur.qfp === prev.qfp) return false;
  // 意图是各步工具名连起来的串；闲聊（chat）、没走到工具的（空）不算「同一件事」，免得两句不相干的闲聊被记成改写
  const real = x => !!x && x !== 'chat' && x !== 'memory';
  const set = x => String(x).split(',').filter(real);
  const pa = set(prev.intent), ca = set(cur.intent);   // 工具名串按个比，有一个工具相同就算同一件事（同一问有时多带一个预取工具）
  return pa.length > 0 && ca.some(x => pa.indexOf(x) >= 0);
}
module.exports = { WINDOW_MIN, REPHRASE_RE, norm, fp, judge };
