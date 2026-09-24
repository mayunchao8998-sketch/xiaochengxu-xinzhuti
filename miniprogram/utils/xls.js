// 调云函数生成 Excel，下载后用微信自带的预览打开，右上角可以转发保存
const { getName } = require('./user.js');
const { modal } = require('./api.js');

function exportFile(opt, fileType) {
  wx.showLoading({ title: '生成中', mask: true });
  return wx.cloud.callFunction({
    name: 'export',
    data: Object.assign({ operator: getName() }, opt)
  })
  .then(r => {
    const d = r.result || {};
    if (!d.ok) throw new Error(d.msg || '生成失败');
    wx.showLoading({ title: '下载中', mask: true });
    return wx.cloud.downloadFile({ fileID: d.fileID }).then(f => ({ f: f, name: d.fileName }));
  })
  .then(({ f, name }) => {
    wx.hideLoading();
    // 下载得到的是随机临时名，转发/保存会带出这个乱名。
    // 先复制成规范文件名再打开，这样右上角转发/保存出去就是规范名。
    let openPath = f.tempFilePath;
    try {
      const dst = wx.env.USER_DATA_PATH + '/' + name;
      wx.getFileSystemManager().copyFileSync(f.tempFilePath, dst);
      openPath = dst;
    } catch (e) { /* 复制失败就退回临时路径，至少能打开 */ }
    return new Promise((resolve, reject) => {
      wx.openDocument({
        filePath: openPath,
        fileType: fileType || 'xlsx',
        showMenu: true,
        success: resolve,
        fail: reject
      });
    });
  })
  .catch(err => {
    wx.hideLoading();
    const msg = String(err.errMsg || err.message || err);
    // 走查 E6/E15：不给用户看部署提示
    modal({
      title: '导出失败',
      content: msg.indexOf('FUNCTION_NOT_FOUND') >= 0 || msg.indexOf('not found') >= 0
        ? '导出服务暂不可用，请稍后再试或联系管理员'
        : msg,
      showCancel: false
    });
  });
}

// Excel 台账
function exportXls(opt) { return exportFile(opt, 'xlsx'); }
// 经营报告 Word：分析已经在小程序里算完，这里只是把结果送去排版
function exportDocx(opt) { return exportFile(Object.assign({ type: 'report' }, opt), 'docx'); }

module.exports = { exportXls, exportDocx };
