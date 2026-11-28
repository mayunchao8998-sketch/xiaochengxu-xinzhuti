// -*- coding: utf-8 -*-
// 问870：云文件下载带超时。wx.cloud.downloadFile 自己没有超时，网络挂住时遮罩（showLoading mask）永远不撤、页面点不动。
// fetch(fileID, ms) → Promise<临时路径>；超过 ms 毫秒当失败（err.timeout＝true），晚到的结果丢弃，不再回调。
const DEFAULT_MS = 20000;

function fetch(fileID, ms) {
  return new Promise((resolve, reject) => {
    let done = false;
    const t = setTimeout(() => {
      if (done) return;
      done = true;
      const e = new Error('下载超时'); e.timeout = true; reject(e);
    }, ms || DEFAULT_MS);
    wx.cloud.downloadFile({ fileID }).then(r => {
      if (done) return;
      done = true; clearTimeout(t);
      if (!r || !r.tempFilePath) { reject(new Error('没有文件')); return; }
      resolve(r.tempFilePath);
    }, err => {
      if (done) return;
      done = true; clearTimeout(t); reject(err);
    });
  });
}

module.exports = { fetch, DEFAULT_MS };
