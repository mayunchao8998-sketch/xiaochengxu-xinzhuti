// d1590～d1599 共用：读文件（可用 <环境变量> 指向别的目录做撤修红）、按花括号配对取 @keyframes、与定稿 effects.py 比
const fs = require('fs'), path = require('path');
module.exports = function (tag) {
  const ROOT = process.env[tag + '_ROOT'] || path.join(__dirname, '..');
  const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const design = fs.readFileSync(path.join(__dirname, '..', 'docs/设计/动效光效-20261004/_src/effects.py'), 'utf8');
  const norm = s => s.replace(/\s+/g, '');
  const kf = (src, name) => {
    const mm = src.match(new RegExp('@keyframes ' + name + '\\s*\\{')); if (!mm) return ''; const i = mm.index;
    let d = 0, j = src.indexOf('{', i);
    for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return norm(src.slice(i, k + 1)); } }
    return '';
  };
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  const done = (n) => { console.log(bad ? '\n❌ ' + n + ' 有 ' + bad + ' 处不对' : '\n✅ ' + n + ' 全过'); process.exit(bad ? 1 : 0); };
  // 取含某片段的每条规则（行）
  const lines = (src, re) => src.split('\n').filter(l => re.test(l));
  return { ROOT, rd, design, norm, kf, ok, done, lines };
};
