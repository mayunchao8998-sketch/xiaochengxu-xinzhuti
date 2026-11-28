// d862 — 超大表格：超过 20MB 不上传，提示「文件太大」；20MB 以内放行
var MB = 1024 * 1024, ok = (v, m) => { if (!v) throw new Error('FAIL: ' + m); console.log('  ✓ ' + m); };
var log = require('./_wxstub_up.js')({}, 1);
var FS = require('../miniprogram/utils/filesize.js');
console.log('d862 · 表格 20MB 闸');
ok(FS.okSize({ size: 25 * MB, name: 'x.xlsx' }, '表') === false, '25MB 被拒');
ok(log.toast.length === 1 && log.toast[0] === '文件太大', '提示「文件太大」');
ok(FS.okSize({ size: 15 * MB, name: 'x.xlsx' }, '表') === true, '15MB 放行（旧闸 10MB 会拒）');
ok(FS.okSize({ size: 20 * MB, name: 'x.xlsx' }, '表') === true, '恰好 20MB 放行');
ok(FS.okSize({ name: 'x.xlsx' }, '表') === true, '读不到大小放行');
ok(log.toast.length === 1, '放行时不提示');
console.log('d862 通过');
