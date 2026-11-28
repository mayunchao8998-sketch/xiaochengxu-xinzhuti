// d1800 系列共用：REVERT=1 时把 07c8783c 的旧源码写成同目录临时兄弟文件再 require（反证用），用完即删。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const BASE = '07c8783c';
function req(rel) {
  if (!process.env.REVERT) return require(path.join(ROOT, rel));
  const src = cp.execFileSync('git', ['show', BASE + ':' + rel], { cwd: ROOT, maxBuffer: 1 << 26 }).toString('utf8');
  const tmp = path.join(path.dirname(path.join(ROOT, rel)), '__base_' + path.basename(rel));
  fs.writeFileSync(tmp, src);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
function mk() {
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  const done = name => { console.log(name + (bad ? '：' + bad + ' 红' : '：全绿')); process.exit(bad ? 1 : 0); };
  return { ok, done };
}
module.exports = { req, mk, ROOT };
