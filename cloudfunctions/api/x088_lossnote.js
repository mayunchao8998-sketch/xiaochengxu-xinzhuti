// 问088 L366 亏损单确认备注：领导点「知道亏，照出」时可附一句理由，随确认记留痕。
// 备注是用户输入，只当纯文本存、显示；不进任何提示词、不当指令。这里只做清洗：去控制字符、折叠空白、截断。
'use strict';
const MAX = 60;
const CTRL = new RegExp('[\\x00-\\x1f\\x7f\\u2028\\u2029]+', 'g');
function clean(s) {
  if (typeof s !== 'string') return '';
  const t = s.replace(CTRL, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(t).slice(0, MAX).join('');
}
module.exports = { clean, MAX };
