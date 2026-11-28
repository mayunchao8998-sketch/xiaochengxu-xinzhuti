// -*- coding: utf-8 -*-
// 问1093-04（问601）：需用计划表「账期周期」列怎么认——现金进预付，账期进赊销，认不出的不归任何一边。
// 审核裁认法：去空格后恰为「现金」进预付；含「账期」或「N 天」进赊销；空白或其他认不出（标红不许提交，不默认）。
// ★ 纯函数、不 require 别的文件；只在服务端认，小程序拿 settle planParse 回的 payTerm，不另认一份。
function payTermOf(raw) {
  const s = String(raw == null ? '' : raw).replace(/\s/g, '');
  if (!s) return '';
  if (s === '现金') return 'cash';
  if (/账期/.test(s) || /\d+天/.test(s)) return 'credit';
  return '';
}
module.exports = { payTermOf: payTermOf };
