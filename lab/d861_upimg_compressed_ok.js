// d861 — 压缩后达标：原图 12MB 压到 5MB，返回压缩后的路径，不提示
var MB = 1024 * 1024, ok = (v, m) => { if (!v) throw new Error('FAIL: ' + m); console.log('  ✓ ' + m); };
var sizes = { 'a.jpg': 12 * MB, 'b.jpg': 2 * MB };
var log = require('./_wxstub_up.js')(sizes, 0.4);
var UP = require('../miniprogram/utils/upimg.js');
console.log('d861 · 压缩后达标');
UP.prep('a.jpg').then(p => {
  ok(p === 'a.jpg.c', '返回压缩后的路径（5MB 以内）');
  ok(log.toast.length === 0, '不提示');
  return UP.prepAll(['a.jpg', 'b.jpg']);
}).then(ps => { ok(ps && ps.length === 2 && ps[0] === 'a.jpg.c' && ps[1] === 'b.jpg.c', '多张都用压缩后的路径'); console.log('d861 通过'); })
  .catch(e => { console.log(e.message); process.exit(1); });
