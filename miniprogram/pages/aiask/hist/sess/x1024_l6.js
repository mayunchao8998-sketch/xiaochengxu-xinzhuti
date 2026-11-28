// -*- coding: utf-8 -*-
// 2026-10-24 问088 补 L343／L386（定稿 编号预览-20261019-问088补）：历史会话内页——检查点只认「以此提问开始一轮」的那一句，压缩前补一句重点（纯函数，页面里只挂钩）。
// 回合里的 fu＝这句问话是点上一条回答的追问胶囊发的，不开新一轮，也不是检查点；服务端 histx.open 算好给来。
const FOCUS_MAX = 40;
const isFu = t => !!t && t.fu === true;
// 第 i 回合所在这一轮的开头（往前找到第一个不是追问的问话；一路都是追问就取最前面一条）
function roundStart(turns, i) {
  const ts = Array.isArray(turns) ? turns : [];
  let j = Math.min(Math.max(Number(i) || 0, 0), Math.max(ts.length - 1, 0));
  while (j > 0 && isFu(ts[j])) j--;
  return j;
}
// 这一轮的最后一个回合（往后到下一个非追问问话之前）
function roundEnd(turns, i) {
  const ts = Array.isArray(turns) ? turns : [];
  let j = Math.min(Math.max(Number(i) || 0, 0), Math.max(ts.length - 1, 0));
  while (j + 1 < ts.length && isFu(ts[j + 1])) j++;
  return j;
}
// 长按的是一句追问（part=q 且 fu）：不是检查点，菜单只留「复制」
function isCheckpoint(turns, i, part) {
  const t = (Array.isArray(turns) ? turns : [])[i];
  return !(part === 'q' && isFu(t));
}
// 重点：去控制字符、尖括号、方括号，折空白，截 40 字（服务端再截再转义一次）
function cleanFocus(v) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>【】]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, FOCUS_MAX);
}
module.exports = { FOCUS_MAX, isFu, roundStart, roundEnd, isCheckpoint, cleanFocus };
