// -*- coding: utf-8 -*-
// 问1020-04：删句后不留残句。程序删掉带数的小句后，后面常剩「但是……」「因此……」这种没了前文的句子，
//   剩下不足一句完整结论时整段换成「程序成品句＋数格」。纯函数，不调模型、不读库、不改数。
//   「没查到」再带一个换问：把问句里的时间词换成「近一个月」，程序拼，不带新数；工具结果带 nearest（最近有数时段）才报时段，没有就不编。
'use strict';

const SPLIT = /(?<=[。！？\n；])/;
// 承接前文的句首词：前一句被删，这句就悬空
const LEAD = /^[\s，、]*(但是|但|不过|然而|因此|所以|因而|而且|并且|同时|此外|另外|其中|其余|这说明|这意味着|这就是|这也|这样|那么|还有|以及|再加上|对比之下|相比之下|换句话说|也就是说|即|而)/;
const cn = s => (String(s).match(/[一-龥]/g) || []).length;
// 完整结论：以句号／叹号／问号收尾、至少 8 个汉字、不以承接词开头、不是「某某：」这类抬头
const isConclusion = s => { const t = String(s).trim(); return /[。！？]$/.test(t) && cn(t) >= 8 && !LEAD.test(t) && !/[：:]$/.test(t); };

// text：最终回答；pre：删句之前的回答（textBeforeZeroFix）。返回 { text, dropped, noConclusion }
function clean(text, pre) {
  const t = String(text == null ? '' : text), p = String(pre == null ? '' : pre);
  if (!t || !p || t === p) return { text: t, dropped: [], noConclusion: false };
  const fin = t.split(SPLIT).filter(x => x !== ''), prs = p.split(SPLIT).filter(x => x !== '');
  const finSet = new Set(fin.map(x => x.trim()));
  if (fin.length === prs.length && fin.every((x, i) => x.trim() === prs[i].trim())) return { text: t, dropped: [], noConclusion: false };
  // 按终稿的顺序和位置做：终稿里别的兜底（polish 挪句、补「没查到」抬头、趟次句）加进来、挪过位置的句子都原样留着，不被打回原稿顺序
  const used = new Set(), idxOf = fin.map(x => { const k = x.trim(); const i = prs.findIndex((y, n) => !used.has(n) && y.trim() === k); if (i >= 0) used.add(i); return i; });
  const gone = new Set();   // 原稿里已经没了（被删或被判悬空）的句子下标
  prs.forEach((s, i) => {
    const k = s.trim();
    if (!k) return;
    if (!used.has(i)) { gone.add(i); return; }
    // 前一句被删、这句又以承接词开头 → 悬空，一并去掉（连环：被去掉的也算前文没了）
    if (i > 0 && gone.has(i - 1) && LEAD.test(k)) gone.add(i);
  });
  const dropped = [], keepFin = [];
  fin.forEach((x, j) => { const i = idxOf[j]; if (i >= 0 && gone.has(i)) dropped.push(x.trim()); else keepFin.push(x); });
  const res = keepFin.join('').trim();
  const sents = res.split(SPLIT).filter(x => x.trim());
  // 只有原稿本来有完整结论、删完剩下的没有一句「带数或成句、且不是承接句」才算「剩不足一句」；原稿本来就是短答、数行的不动；
  //   原稿里的客套句（「好的，我来帮您查一下。」）被 polish 去掉不算删了结论：剩下只要有带数的句子就不换
  const stands = x => !LEAD.test(String(x).trim()) && (cn(x) >= 8 || /\d/.test(x));
  return { text: res, dropped, noConclusion: prs.some(isConclusion) && !sents.some(stands) };
}

// 剩不足一句完整结论：整段换成「最后一个有数工具的成品句＋数格」；没有可用工具结果就不换（返回 null，不编）
function gridFix(outs, FG) {
  const ok = (outs || []).filter(o => o && !o.denied && o.result && !o.result.error && typeof o.result.text === 'string' && o.result.text && /\d/.test(FG.withRows(String(o.result.text), o.result.table)));
  if (!ok.length) return null;
  const o = ok[ok.length - 1];
  return FG.withRows(String(o.result.text), o.result.table).trim();
}

// 「没查到」换问：问句里的时间词换成「更长的时段」，不带新期间词、不带数；nearest 由工具给（{from,to} 或字符串），没有就不说
const TIME_RE = /(今天|昨天|前天|本周|上周|本月|上月|今年|去年|近\s*[\d一二两三四五六七八九十]+\s*[天日周月]|\d{4}-\d{2}-\d{2}|\d{1,2}\s*月(?:份)?(?:\d{1,2}\s*[日号])?)/;
function emptyHint(text, outs, q) {
  const t = String(text == null ? '' : text);
  if (!/^没查到/.test(t) || /换成|换个问|最近有数|可以(?:改|换)问/.test(t)) return t;
  const parts = [];
  const nr = (outs || []).map(o => o && o.result && o.result.nearest).filter(Boolean)[0];
  if (nr) {
    const s = typeof nr === 'string' ? nr : (nr.from && nr.to ? nr.from + ' 至 ' + nr.to : '');
    if (s) parts.push('最近有数的时段是 ' + s + '。');
  }
  const qq = String(q || '').trim().replace(/[？?。！!]+$/, '').slice(0, 40);
  if (qq && TIME_RE.test(qq) && !/更长的时段/.test(qq)) parts.push('可以换成「' + qq.replace(TIME_RE, '更长的时段') + '」再问一次。');   // 问1081-38-22：换问不写问句和工具里都没有的时间说法（问050 期间一致）——只把问句自己的时间词换成「更长的时段」，不带新期间词、不带新数
  return parts.length ? t.replace(/\s+$/, '') + parts.join('') : t;
}

module.exports = { clean, gridFix, emptyHint, isConclusion, LEAD };
