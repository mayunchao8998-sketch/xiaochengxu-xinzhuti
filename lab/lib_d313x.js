// d3130～d3169 共用（问088 H 批）：断言计数、按环境变量 MUT 在加载时给目标文件打「撤修」补丁、自跑反证
// 反证做法：MUT=<名> 时，用 muts[名] = [文件相对路径, 旧文本, 新文本] 在 require 阶段把源码改回「没修」的样子，正例断言必须有红。
const fs = require('fs'), path = require('path'), cp = require('child_process'), Module = require('module');
const ROOT = path.join(__dirname, '..');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
let CUR = null;
// 读源文件文本（静态断言用）：当前反证命中该文件时返回撤修后的文本
function src(rel) {
  let t = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  if (CUR && CUR[0] === rel) t = t.split(CUR[1]).join(CUR[2]);
  return t;
}
function mutate(muts) {
  const name = process.env.MUT || '';
  if (!name) return;
  // 问1083-07：MUT=甲+乙 同时撤两处以上（逐层单撤不红、要「全撤才红」的冗余防线用）；每个名字都必须在表里
  const parts = name.split('+');
  const ms = [];
  parts.forEach(pn => { const mm = muts[pn]; if (!mm) { console.log('没有这个反证 ' + pn); process.exit(3); } ms.push(mm); });
  CUR = ms[0];
  const files = {};
  ms.forEach(mm => { const f = path.join(ROOT, mm[0]); (files[f] = files[f] || []).push(mm); });
  const old = Module._extensions['.js'];
  let hit = 0;
  // 问766：lab/load.js 用 vm 直接读源码加载（不走 Module._extensions），撤修补丁也要落到这条路上，否则行为类断言的反证是空转
  const rfs = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const r = rfs.apply(this, arguments);
    if (typeof f === 'string' && files[f] && enc && typeof r === 'string') {
      let t = r;
      files[f].forEach(m => { if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + name); process.exit(3); } t = t.split(m[1]).join(m[2]); });
      return t;
    }
    return r;
  };
  Module._extensions['.js'] = function (mod, filename) {
    if (files[filename]) {
      const src = fs.readFileSync(filename, 'utf8');   // 上面的 fs 钩子已经把撤修补丁打在这份文本上（锚点找不到会在那里退出）
      hit++;
      return mod._compile(src, filename);
    }
    return old(mod, filename);
  };
}
function done(selfFile, muts) {
  if (!process.env.MUT && muts) {
    const names = Object.keys(muts);
    names.forEach(n => {
      const r = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', selfFile], { env: Object.assign({}, process.env, { MUT: n }), encoding: 'utf8' });
      ok(r.status === 1, '反证 ' + n + '：撤修后必须有断言变红（退出码 ' + r.status + '）');
    });
  }
  if (process.env.MUT) { console.log('撤修 ' + process.env.MUT + '：失败 ' + K + ' 项'); process.exit(K ? 1 : 0); }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
}
module.exports = { ROOT, ok, mutate, done, src, fs, path };
