// 存照片到手机相册：可选存哪几种（盖章提货单/章/车头/车尾/全部），并处理相册授权。
// fileID 是云存储地址，先下载到本地临时文件再存相册。电脑端存不了（平台限制），只做手机相册。
const { modal } = require('./api.js');
function saveSeq(paths, i, ok) {
  if (i >= paths.length) {
    wx.hideLoading();
    wx.showToast({ title: '已存 ' + ok + ' 张到相册', icon: ok ? 'success' : 'none' });
    return;
  }
  wx.saveImageToPhotosAlbum({
    filePath: paths[i],
    success: function () { saveSeq(paths, i + 1, ok + 1); },
    fail: function (e) {
      var msg = (e && e.errMsg) || '';
      if (/auth|scope|deny/i.test(msg)) {
        wx.hideLoading();
        modal({
          title: '需要相册权限', content: '保存照片到相册需要你授权，请到设置里打开「保存到相册」。',
          confirmText: '去设置', success: function (m) { if (m.confirm) wx.openSetting(); }
        });
        return;
      }
      saveSeq(paths, i + 1, ok);   // 单张失败跳过，继续存其余的
    }
  });
}
function saveAll(fileIDs) {
  var ids = (fileIDs || []).filter(Boolean);
  if (!ids.length) { wx.showToast({ title: '没有可保存的照片', icon: 'none' }); return; }
  wx.showLoading({ title: '保存中', mask: true });
  Promise.all(ids.map(function (id) {
    return wx.cloud.downloadFile({ fileID: id }).then(function (r) { return r.tempFilePath; });
  })).then(function (paths) { saveSeq(paths.filter(Boolean), 0, 0); })
    .catch(function () { wx.hideLoading(); wx.showToast({ title: '下载失败，请重试', icon: 'none' }); });
}
// groups: [{ label, files:[fileID] }] —— 让用户选存哪一种，或全部
function saveGroups(groups) {
  var ne = (groups || []).filter(function (g) { return (g.files || []).length; });
  if (!ne.length) { wx.showToast({ title: '该单暂无照片', icon: 'none' }); return; }
  // 走查 E12：操作菜单最多 6 项——多于 5 组时只列前 5 组，第 6 项留给「全部保存」
  var shown = ne.length > 1 ? ne.slice(0, 5) : ne;
  var items = shown.map(function (g) { return g.label + '（' + g.files.length + ' 张）'; });
  if (ne.length > 1) items.push('全部保存');
  wx.showActionSheet({
    itemList: items,
    success: function (r) {
      var files = [];
      if (ne.length > 1 && r.tapIndex === shown.length) {
        ne.forEach(function (g) { files = files.concat(g.files); });
      } else {
        files = (shown[r.tapIndex] || {}).files || [];
      }
      saveAll(files);
    }
  });
}
module.exports = { saveGroups: saveGroups };
