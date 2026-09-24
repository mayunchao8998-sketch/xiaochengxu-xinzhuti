// 2026-09-24 C2（路由表-C2-v2 §一-④）+ 口径审查 3（审核定）：页面逻辑可以搬进 logic.js（原页 Page(require('./logic.js')())，
// 槽内模块 pg-* 同一份）。按文本做静态断言的演练一律显式调 readPageSrc(rel)：读 index.js，再接上它**真正 require** 的 logic.js
// （先去掉注释再认 require）。**不拦截任何模块加载**——require / mkPage 跑的都是原样的真机代码。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
function readPageSrc(rel) {
  const file = path.isAbsolute(rel) ? rel : path.join(ROOT, 'miniprogram', rel.replace(/^miniprogram\//, ''));
  let txt = fs.readFileSync(file, 'utf8');
  const code = txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const re = /require\('([^']*logic\.js)'\)/g; let m;
  while ((m = re.exec(code))) { const lg = path.resolve(path.dirname(file), m[1]); if (fs.existsSync(lg)) txt += '\n' + fs.readFileSync(lg, 'utf8'); }
  return txt;
}
module.exports = { readPageSrc };
