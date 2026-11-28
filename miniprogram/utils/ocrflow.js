// 拍照识别的一次流程（问044）：选图（拍照或相册）→ 压图 → 上传 → AI 识别。
// 页面只管三件事：开始（出识别条）、结果（回填并打标）、失败（出失败条）。识别走 ai 云函数现有每日限额，不开新通道。
const UP = require('./upimg.js');
const AI = require('./ai.js');

// src：'camera' 或 'album'；cb(tempPath)
function pick(src, cb) {
  wx.chooseMedia({
    count: 1, mediaType: ['image'], sizeType: ['compressed'], sourceType: [src === 'album' ? 'album' : 'camera'],
    success: res => {
      const f = res && res.tempFiles && res.tempFiles[0];
      if (!f) return;
      UP.prep(f.tempFilePath).then(fp => { if (fp) cb(fp); });
    },
    fail: () => {}
  });
}
// 上传并识别。返回 { cancel }；取消后不再回调。
// cb(err, { ai, low, note, fileID })；err 为空串表示成功
function run(kind, dir, fp, cb) {
  let dead = false, rec = null;
  const h = {
    cancel() { dead = true; if (rec) rec.cancel(); }
  };
  AI.upPath(dir, 'jpg').then(cp => wx.cloud.uploadFile({ cloudPath: cp, filePath: fp }))
    .then(r => {
      if (dead) return;
      const fileID = r.fileID;
      rec = AI.recognize(kind, fileID, (err, res) => {
        if (dead) return;
        if (err) return cb(err, { fileID: fileID });
        cb('', Object.assign({ fileID: fileID }, res));
      });
    })
    .catch(() => { if (!dead) cb('没传上去，请重试', null); });
  return h;
}
module.exports = { pick, run };
