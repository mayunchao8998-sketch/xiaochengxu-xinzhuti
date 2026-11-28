// d860～d864 共用：wx 桩。sizes 按路径给大小；压缩按 ratio 缩小；记录 toast / 上传。
module.exports = function (sizes, ratio) {
  var log = { toast: [], upload: [], compress: [] };
  global.wx = {
    showToast: function (o) { log.toast.push(o.title); },
    showModal: function () {}, showLoading: function () {}, hideLoading: function () {},
    compressImage: function (o) {
      log.compress.push(o.src);
      var np = o.src + '.c'; sizes[np] = Math.round((sizes[o.src] || 0) * (ratio == null ? 1 : ratio));
      o.success({ tempFilePath: np });
    },
    getFileSystemManager: function () { return { getFileInfo: function (o) { o.success({ size: sizes[o.filePath] || 0 }); } }; },
    cloud: { uploadFile: function (o) { log.upload.push(o.filePath); return Promise.resolve({ fileID: 'f' }); } }
  };
  return log;
};
