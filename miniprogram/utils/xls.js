// 调云函数生成 Excel，下载后用微信自带的预览打开，右上角可以转发保存
const { getName } = require('./user.js');
const { modal } = require('./api.js');
const DL = require('./dlfile.js');

const B = {};   // 生成中的导出：同一份请求再点＝同一个 Promise，完成或失败即清
// 下载 → 以规范文件名打开（转发/保存出去是规范名）。d＝{ fileID, fileName, url? }；有直链就直连落成规范名，省换链接与复制两步，直连不成（含域名没进合法域名）退回 fileID
function openFile(d, ft) {
  const dst = wx.env.USER_DATA_PATH + '/' + d.fileName;
  const cloud = () => DL.fetch(d.fileID);
  return (d.url ? new Promise(ok => wx.downloadFile({ url: d.url, filePath: dst, success: r => ok(r.statusCode === 200 && r.filePath), fail: () => ok('') })).then(p => p || cloud()) : cloud()).then(p => {
    wx.hideLoading();
    if (p !== dst) try { wx.getFileSystemManager().copyFileSync(p, dst); p = dst; } catch (e) { /* 退回临时路径 */ }
    return new Promise((a, b) => wx.openDocument({ filePath: p, fileType: ft, showMenu: true, success: a, fail: b }));
  });
}

function exportFile(opt, fileType) {
  const key = fileType + JSON.stringify(opt);
  if (B[key]) return B[key];
  wx.showLoading({ title: '生成中', mask: true });
  const body = Object.assign({ operator: getName() }, opt);
  // 问1054：运维代办中直调 export 也带 asUid（同 utils/api.js 问353；服务端只认真运维传的）
  if (body.asUid === undefined) { try { const as_ = require('./proxy.js').asUid(); if (as_) body.asUid = as_; } catch (e) {} }
  return B[key] = wx.cloud.callFunction({
    name: 'export',
    data: body
  })
  .then(r => {
    const d = r.result || {};
    if (!d.ok) throw new Error(d.msg || '生成失败');
    wx.showLoading({ title: '下载中', mask: true });
    return openFile(d, fileType);
  })
  .catch(err => {
    wx.hideLoading();
    const msg = String(err.errMsg || err.message || err);
    // 走查 E6/E15：不给用户看部署提示
    modal({
      title: '导出失败',
      content: /FUNCTION_NOT_FOUND|not found/.test(msg)
        ? '导出服务暂不可用，请稍后再试或联系管理员'
        : msg,
      showCancel: false
    });
  })
  .then(() => { delete B[key]; });
}

// Excel 台账
function exportXls(opt) { return exportFile(opt, 'xlsx'); }
// 经营报告 Word：分析已经在小程序里算完，这里只是把结果送去排版
function exportDocx(opt) { return exportFile(Object.assign({ type: 'report' }, opt), 'docx'); }

// 问205-01 运营报告 Word：只送期间，数字和文字全在云端按封存快照算
function exportOprReport(period) { return exportFile({ type: 'oprreport', period: period }, 'docx'); }

module.exports = { exportXls, exportDocx, exportOprReport, openFile };
