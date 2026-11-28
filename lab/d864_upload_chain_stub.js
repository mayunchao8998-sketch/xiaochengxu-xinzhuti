// d864 — 链路桩：add 页 addPhoto 超大图不进 photos，达标图进的是压缩后路径
var MB = 1024 * 1024, ok = (v, m) => { if (!v) throw new Error('FAIL: ' + m); console.log('  ✓ ' + m); };
var sizes = { 'big.jpg': 40 * MB, 'small.jpg': 3 * MB };
var log = require('./_wxstub_up.js')(sizes, 0.9);
var picked;
wx.chooseMedia = function (o) { o.success({ tempFiles: picked.map(p => ({ tempFilePath: p })) }); };
var captured;
global.Page = function (o) { captured = o; };
global.getApp = function () { return { globalData: {} }; };
global.wx.getStorageSync = function () { return ''; };
var Module = require('module'), orig = Module.prototype.require;
// 只要 addPhoto：从源码里切出来在桩上跑，避开整页依赖
var src = require('fs').readFileSync(require('path').resolve(__dirname, '../miniprogram/pages/add/index.js'), 'utf8');
var m = src.match(/  addPhoto\(\) \{[\s\S]*?\n  \},\n/);
ok(!!m, '取到 addPhoto');
var UP = require('../miniprogram/utils/upimg.js'), MAX_PHOTOS = 9;
var self = { data: { photos: [] }, setData: function (d) { Object.assign(this.data, d); } };
var fn = eval('({' + m[0].replace(/,\n$/, '') + '})').addPhoto;
console.log('d864 · add 选图链路');
picked = ['big.jpg'];
fn.call(self);
setTimeout(() => {
  ok(self.data.photos.length === 0, '超大图不进 photos');
  ok(log.toast[0] === '图片太大，请重拍', '提示「图片太大，请重拍」');
  picked = ['small.jpg'];
  fn.call(self);
  setTimeout(() => { ok(self.data.photos[0] === 'small.jpg.c', '达标图进的是压缩后路径'); console.log('d864 通过'); }, 20);
}, 20);
