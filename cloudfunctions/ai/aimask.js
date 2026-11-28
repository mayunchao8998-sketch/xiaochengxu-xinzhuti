// 2026-10-16 AI 检查 H09 补全打码（只在 ai 云函数用，不动 pii.js——它是小程序、api、export 等六处的镜像）：
// 在 pii.maskText（手机号、身份证）之上再补四样：银行卡号、统一社会信用代码、邮箱、openid。
// 送模型前（llm.scrubMsg）和写 ailogs 前（index.scrubDeep）都走这里，同一份。
// 姓名没有可靠的认法（人名和客户名、品名、地名没法靠规则分开），这里不打；姓名是否能出库由「谁能看到什么」的权限管，不靠打码。
const PII = require('./pii.js');
const BANK_WORD = /银行卡|银行账|卡号|账号|账户|开户|bankcard|bankno|cardno|account/i;
const USCC_WORD = /统一社会信用代码|社会信用代码|信用代码|纳税人识别号|税号|uscc/i;
function luhn(s) {
  let sum = 0, alt = false;
  for (let i = s.length - 1; i >= 0; i--) { let n = s.charCodeAt(i) - 48; if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; }
  return sum % 10 === 0;
}
const star = (s, head, tail) => s.slice(0, head) + '*'.repeat(Math.max(0, s.length - head - tail)) + (tail ? s.slice(-tail) : '');
function maskMore(t) {
  let s = String(t == null ? '' : t);
  // 邮箱：留首字符和域名（全角 ＠ 先折成半角，审核复核 10-16）
  s = s.replace(/([A-Za-z0-9._%+\-])＠(?=[A-Za-z0-9\-])/g, '$1@');
  s = s.replace(/([A-Za-z0-9._%+\-])([A-Za-z0-9._%+\-]*)@([A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,})/g, (m, a) => a + '***@' + m.slice(m.indexOf('@') + 1));
  // 统一社会信用代码：带字样的后面跟的 18 位；不带字样的要结构对（首位 1 5 9 Y、第二位登记管理部门码、字符集去掉 I O Z S V）且含字母（纯 18 位数字归身份证规则管）
  s = s.replace(new RegExp('(' + USCC_WORD.source + ')([:：\\s"\']*)([0-9A-Za-z]{18})(?![0-9A-Za-z*])', 'gi'), (m, w, sp, c) => w + sp + star(c, 4, 4));
  s = s.replace(/(?<![0-9A-Za-z*])[159Y][1-9A-GY][0-9]{6}[0-9A-HJ-NP-RTUW-Y]{10}(?![0-9A-Za-z*])/g, c => (/[A-Z]/.test(c) ? star(c, 4, 4) : c));
  // 银行卡号：带字样的后面跟的 12～19 位（可带空格、短横）只留末 4；不带字样的 16～19 位连续数字，银联 62 / 其他卡头 + Luhn 校验过才打（单号、时间戳不误伤）
  s = s.replace(new RegExp('(' + BANK_WORD.source + ')([:：\\s"\']*)((?:\\d[ -]?){11,18}\\d)(?![\\d*])', 'gi'), (m, w, sp, c) => w + sp + c.replace(/\d(?=(?:[ -]?\d){4})/g, '*'));
  s = s.replace(/(?<![0-9A-Za-z*.])([3-6]\d{15,18})(?![0-9A-Za-z*])/g, (m, c) => (luhn(c) && !(c.length === 18 && /^[1-9]\d{5}(19|20)/.test(c)) ? star(c, 0, 4) : m));
  // 不带字样、按四位一组空格或短横分开的卡号（6222 0212 3456 7891），只认银联 62 开头且去掉分隔后过 Luhn，只留末 4（审核复核 10-16：3～6 开头会把一行排开的四个价格当卡号）
  s = s.replace(/(?<![0-9A-Za-z*])62\d{2}(?:[ -]\d{4}){3}(?:[ -]?\d{1,3})?(?![0-9A-Za-z*])/g, m => { const c = m.replace(/[ -]/g, ''); return c.length >= 16 && c.length <= 19 && luhn(c) ? m.replace(/\d(?=(?:[ -]?\d){4})/g, '*') : m; });
  // openid：微信 openid 28 位、o 打头的字母数字下划线横线；留首字符和末 4 位
  s = s.replace(/(?<![0-9A-Za-z_-])o[A-Za-z0-9_-]{27}(?![0-9A-Za-z_-])/g, c => star(c, 1, 4));
  return s;
}
function maskText(t) { return maskMore(PII.maskText(t)); }
module.exports = { maskText, maskMore };
