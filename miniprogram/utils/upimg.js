// 选图之后、上传之前：先压缩，压完仍超 7MB 就不上传（服务端文件闸：图片 7MB、表格 20MB，传了也会被拒）。
// 全项目只留这一份；表格的大小闸在 utils/filesize.js。闻喜库链路不引本文件。
const MAX_IMG = 7 * 1024 * 1024;
const TIP = '图片太大，请重拍';

function sizeOf(path) {
  return new Promise(function (resolve) {
    try {
      wx.getFileSystemManager().getFileInfo({
        filePath: path,
        success: function (r) { resolve(Number(r && r.size) || 0); },
        fail: function () { resolve(0); }
      });
    } catch (e) { resolve(0); }
  });
}

function compress(path) {
  return new Promise(function (resolve) {
    try {
      wx.compressImage({
        src: path, quality: 80,
        success: function (r) { resolve((r && r.tempFilePath) || path); },
        fail: function () { resolve(path); }
      });
    } catch (e) { resolve(path); }
  });
}

// 单张：返回压缩后的路径；仍超限返回 ''（已弹提示）。读不到大小就放行。
// onOver（可选，问088补 L348）：传了回调就不弹 toast，改把 { mb, max } 交给页面报具体数字；不传＝老行为
function prep(path, onOver) {
  if (!path) return Promise.resolve('');
  return compress(path).then(function (p) {
    return sizeOf(p).then(function (n) {
      if (n > MAX_IMG) {
        if (typeof onOver === 'function') onOver({ mb: Math.round(n / 1048576 * 10) / 10, max: MAX_IMG / 1048576 });
        else wx.showToast({ title: TIP, icon: 'none' });
        return '';
      }
      return p;
    });
  });
}

// 多张：任何一张超限整批不传，返回 null；否则返回压缩后路径数组
function prepAll(paths) {
  return Promise.all((paths || []).map(prep)).then(function (ps) {
    return ps.some(function (x) { return !x; }) ? null : ps;
  });
}

module.exports = { prep: prep, prepAll: prepAll, MAX_IMG: MAX_IMG, TIP: TIP };
