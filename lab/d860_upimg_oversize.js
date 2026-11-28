// d860 — 超大图：压缩后仍超 7MB，不上传，提示「图片太大，请重拍」
var MB = 1024 * 1024, ok = (v, m) => { if (!v) throw new Error('FAIL: ' + m); console.log('  ✓ ' + m); };
var sizes = { 'a.jpg': 30 * MB };
var log = require('./_wxstub_up.js')(sizes, 0.5);   // 30MB 压一半还有 15MB
var UP = require('../miniprogram/utils/upimg.js');
console.log('d860 · 超大图不上传');
UP.prep('a.jpg').then(p => {
  ok(p === '', '返回空路径（调用方不再往下传）');
  ok(log.toast.length === 1 && log.toast[0] === '图片太大，请重拍', '提示「图片太大，请重拍」');
  ok(log.compress.length === 1, '先压缩过');
  return UP.prepAll(['a.jpg', 'b.jpg']);
}).then(ps => { ok(ps === null, '多张里有一张超限，整批不传'); ok(log.upload.length === 0, '没有任何 uploadFile'); console.log('d860 通过'); })
  .catch(e => { console.log(e.message); process.exit(1); });
