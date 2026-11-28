// d750～d757 共用：按 MUT 环境变量在加载时替换源码（只改内存里那份，不动仓库文件），证明演练抓得到
// muts = { 名字: [[文件尾巴, 原文, 换成], …] }；原文找不到当场抛（变异没打上就不算红）
const fs = require('fs'), Module = require('module');
function arm(muts) {
  const name = process.env.MUT || '';
  if (!name) return '';
  const list = muts[name];
  if (!list) throw new Error('没有这个变异：' + name);
  const hit = list.map(() => false);
  const apply = (file, src) => {
    list.forEach(([tail, from, to], i) => {
      if (!String(file).endsWith(tail)) return;
      if (src.indexOf(from) < 0 && hit[i] && src.indexOf(to) >= 0) return;   // 读文件那一步已打过（加载器先读后编译）
      if (src.indexOf(from) < 0) throw new Error('变异 ' + name + ' 找不到原文：' + from.slice(0, 60));
      src = src.split(from).join(to); hit[i] = true;
    });
    return src;
  };
  const rf = fs.readFileSync;
  fs.readFileSync = function (f, enc) { const r = rf.apply(this, arguments); return typeof r === 'string' && typeof f === 'string' && list.some(([t]) => f.endsWith(t)) ? apply(f, r) : r; };
  const oc = Module.prototype._compile;
  Module.prototype._compile = function (content, filename) { if (list.some(([t]) => String(filename).endsWith(t))) content = apply(filename, content); return oc.call(this, content, filename); };
  process.on('exit', () => { if (hit.some(x => !x)) { console.log('变异 ' + name + ' 没全打上：' + JSON.stringify(hit)); process.exitCode = 3; } });
  return name;
}
module.exports = { arm };
