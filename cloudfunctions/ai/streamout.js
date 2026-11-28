// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问355-5：流式出字的云函数侧——分块与读取接口（前端不动；前端接线要先出预览、用户看过）。
// 为什么不是直接转发模型的字：回答出口还有自检、数字核对、越权硬拦、改写重答（问197-1），模型原文可能在这些步骤里被改掉或整段换掉；
//   先把没核过的字推给用户，等于绕过这些闸。所以这里推的是「已通过全部出口检查的最终回答」，按句切块，前端按序号取。
// 本模块不碰模型、不碰业务数、不写业务集合；写块用调用方注入的 writer（线上接 ai_stream 之类自己的集合，本版未接线）。
//
//   chunkText(text, max)        把最终回答切成块：只在句末标点、换行后切，块长 ≤ max（默认 40，一句话本身更长才硬切）；
//                               不切在数字串中间（1,234.56、12.5%）、不切在代理对中间；块首尾相接＝原文，一字不增不减。
//   push(writer, id, text, o)   把最终回答按块依次写出：每块 { id, seq, text, done:false }，最后补一条 { seq:n, text:'', done:true }
//   pull(reader, id, afterSeq)  读 seq > afterSeq 的块，按 seq 升序；返回 { chunks, done, last }
const SENT_END = /[。！？；!?;\n]/;
const isDigit = c => /[0-9]/.test(c || '');
function chunkText(text, max) {
  const s = String(text == null ? '' : text), M = Math.max(8, Number(max) || 40);
  const out = []; let i = 0;
  while (i < s.length) {
    let end = Math.min(s.length, i + M), cut = -1;
    // 先找窗口内最后一个句末标点；没有再退到逗号顿号；都没有才硬切
    for (const re of [SENT_END, /[，、,：:]/]) {
      for (let j = end - 1; j >= i; j--) {
        if (!re.test(s[j])) continue;
        if ((s[j] === '.' || s[j] === ',') && isDigit(s[j - 1]) && isDigit(s[j + 1])) continue;
        cut = j + 1; break;
      }
      if (cut > 0) break;
    }
    if (cut < 0) {
      cut = end;
      while (cut < s.length && cut > i + 1 && (isDigit(s[cut - 1]) && (isDigit(s[cut]) || ((s[cut] === '.' || s[cut] === ',' || s[cut] === '%') && isDigit(s[cut + 1]) ) || s[cut] === '%'))) cut++;   // 不切在数字串中间
      if (cut < s.length && cut > i && /[\uD800-\uDBFF]/.test(s[cut - 1])) cut++;   // 不切在代理对中间
    }
    // 紧跟的收尾引号括号并进本块，免得下一块以「」）开头
    while (cut < s.length && /[”’」』）)】》]/.test(s[cut])) cut++;
    out.push(s.slice(i, cut)); i = cut;
  }
  return out;
}
async function push(writer, id, text, o) {
  const parts = chunkText(text, o && o.max);
  let seq = 0;
  for (const p of parts) { seq++; await writer({ id, seq, text: p, done: false }); }
  await writer({ id, seq: seq + 1, text: '', done: true });
  return seq + 1;
}
async function pull(reader, id, afterSeq) {
  const rows = (await reader(id, Number(afterSeq) || 0)) || [];
  const chunks = rows.filter(r => r && r.id === id && Number(r.seq) > (Number(afterSeq) || 0)).sort((a, b) => a.seq - b.seq);
  const done = chunks.some(c => c.done === true);
  return { chunks: chunks.filter(c => !c.done), done, last: chunks.length ? chunks[chunks.length - 1].seq : (Number(afterSeq) || 0) };
}
module.exports = { chunkText, push, pull };
