// d1605～d1629 共用：读文件（<TAG>_ROOT 指向别的目录做撤修红）、取某选择器的规则体、ok/done
const fs = require('fs'), path = require('path');
module.exports = function (tag) {
  const ROOT = process.env[tag + '_ROOT'] || path.join(__dirname, '..');
  const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  // 取「选择器 { 体 }」；选择器按整串（含逗号组合）出现在规则头；同名多条合并返回
  const rule = (src, sel) => {
    const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
    while ((m = re.exec(src))) { const heads = m[1].replace(/\/\*[\s\S]*?\*\//g, '').split(',').map(x => x.trim().replace(/\s+/g, ' ')); if (heads.includes(sel)) out.push(m[2]); }
    return out.join(';');
  };
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  const done = (n) => { console.log(bad ? '\n❌ ' + n + ' 有 ' + bad + ' 处不对' : '\n✅ ' + n + ' 全过'); process.exit(bad ? 1 : 0); };
  return { ROOT, rd, rule, ok, done };
};
