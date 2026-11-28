// d2590～d2595 共用：读 wxss/wxml、取规则、撤修反证（把被测文本改回旧样子，断言必须变红）
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// 取 wxss 里选择符恰为 sel 的规则体（可多条，合并）
const rule = (css, sel) => { const re = new RegExp('(?:^|[}\\n/])\\s*' + esc(sel) + '\\s*\\{([^}]*)\\}', 'g'); let m, o = ''; while ((m = re.exec(css))) o += m[1] + ';'; return o; };
let bad = 0, pass = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); c ? pass++ : bad++; };
const done = name => { console.log(bad ? '\n' + name + ' 失败 ' + bad + ' 项' : '\n' + name + ' 全过 ' + pass + ' 项'); process.exit(bad ? 1 : 0); };
// 不透明度上限（青瓷 ≤ .45）：取 rgba(92,170,172,x) 与 rgba(66,146,150,x)
const tealMax = s => Math.max(0, ...[...s.matchAll(/rgba\((?:92,170,172|66,146,150),([.\d]+)\)/g)].map(m => +m[1]));
// 问1143 全站颜色规范：图标描边色令牌由 --cel-11 换为 --cel-ink（#4A4F4E，青底字一律深灰）
const hasFileIcon = s => /border:3rpx solid var\(--cel-11\)/.test(s) && /#1F5A5C/.test(s);
const greyBlock = s => /background:\s*(#EDE8E0|#F2EFE9|rgba\(118,112,104,\.0?8\))/i.test(s);
module.exports = { MP, rd, rule, ok, done, tealMax, hasFileIcon, greyBlock, fs, path };
