// 2026-10-31 问205-19～26（问187）：AI 导出正式报告——前端接 exportBrief
// 只做三件事：判这条回答能不能导正式报告、发 exportBrief（服务端验签、按岗位裁、不扣额度）、把报告文件接进消息的文件卡；
// 打开走 wx.openDocument(showMenu:true)，用户可在右上角菜单转发、另存。报告怎么写、数怎么取全在服务端 report187.js，这里不算任何数。
'use strict';
const DL = require('../../utils/dlfile.js');   // 问870：下载带超时
const ROLES = ['boss', 'admin', 'sales'];   // 同云函数 ai 的 exportBrief 岗位表

// 回答带取数签名（bx＋bsig）、已出完、本岗能导才给入口；集采分公司拿不到签名，服务端另有最后一道拒
function can(m, role) {
  return !!(m && m.kind === 'answer' && m.done && m.bsig && m.bx && m.bx.from && m.bx.to && ROLES.indexOf(role) >= 0);
}
// 周报研判（J09）的回答带 wk 卡，出周报研判报告；其余按期间出经营盈利分析报告
const kindOf = m => (m && m.wk ? 'weekly' : '');
function request(askFull, m) {
  return askFull('exportBrief', { bx: m.bx, bsig: m.bsig, kind: kindOf(m) });
}
// 服务端回的报告 → 文件卡（same：并进回答卡内的小卡；dx：显示 W 角标）
function fileOf(r) {
  const f = r && r.ok && r.data && r.data.report;
  return f && f.fileID ? Object.assign({ same: true, dx: true }, f) : null;
}
// 同一份报告不重复放卡
const addTo = (files, f) => ((files || []).some(x => x && x.fileID === f.fileID) ? files : (files || []).concat([f]));
// 正式报告（docx）打开时带菜单；表格类文件照旧不带
const menuOf = f => !!(f && f.dx);
// 下载 → 复制成规范文件名 → openDocument(showMenu:true)
function openDoc(wxo, f, fail) {
  wxo.showLoading({ title: '打开中', mask: false });
  return DL.fetch(f.fileID).then(tmp => {
    let p = tmp;
    try { const dst = wxo.env.USER_DATA_PATH + '/' + String(f.fileName || '').replace(/[\\/:*?"<>|]/g, '-'); wxo.getFileSystemManager().copyFileSync(tmp, dst); p = dst; } catch (err) {}
    wxo.hideLoading();
    wxo.openDocument({ filePath: p, fileType: 'docx', showMenu: true, fail: () => fail('打不开，稍后再试') });
  }).catch(err => { wxo.hideLoading(); fail(err && err.timeout ? '网络慢，稍后再试' : '没打开，稍后再试'); });
}
module.exports = { ROLES, can, kindOf, request, fileOf, addTo, menuOf, openDoc };
