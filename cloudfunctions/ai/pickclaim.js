// -*- coding: utf-8 -*-
// 问901 第 8.1 节（先款后货）：模型答案里不许出现「可提货／可以出库／能放行」这类结论句——额度够不够由程序数格给，结论不归模型。
//   只处理触及提货、出库的问句；整句撤回、不改写（同 claimcheck 的做法）；撤了之后补一句不带数的程序话。纯函数，不读库、不调模型。
'use strict';
const SENT = /\n*[^。！？!?；;\n]+[。！？!?；;]?\n*/g;   // 问953 审查：分句带上前后换行，撤句后分段不挤成一段（撤句判据不变）
const SCOPE = /提货|出库|放行|提走|拉货|发货|提车/;
// 结论句：说可以／能／没问题 + 提货出库放行；「不能提货」「先补预付再提货」这类否定、条件句不算
const CLAIM = /(?:可以|可|能够?|没问题|已?放行|同意|批准)[^，。；,;]{0,4}(?:提货|出库|放行|提走|拉货|发货)|(?:提货|出库|放行|发货)[^，。；,;]{0,4}(?:没问题|可行|通过|无碍)/;
const NEG = /不(?:能|可|可以|予|宜|建议)|无法|不得|先.{0,6}(?:补|到账)|若|如果|需要|须|得先|之前|之后|再提货/;
const retract = (text, q) => {
  const t = String(text == null ? '' : text);
  if (!SCOPE.test(String(q || ''))) return { text: t, n: 0 };
  let n = 0;
  const kept = (t.match(SENT) || []).filter(s => { if (CLAIM.test(s) && !NEG.test(s)) { n++; return false; } return true; });
  if (!n) return { text: t, n: 0 };
  return { text: (kept.join('').trim() + ' 能不能提货要先看预付额度，这里不下结论。').trim(), n };
};
module.exports = { retract, CLAIM, SCOPE };
