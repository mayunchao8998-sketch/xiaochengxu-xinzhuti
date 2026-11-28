// -*- coding: utf-8 -*-
// 2026-10-24 问088 补 L327／L327-2／L341（定稿 编号预览-20261019-问088补）：输入栏终态——「＋」、输入框、按住说话、发送；其余入口都收进「＋」半屏。
// 纯函数，页面里只挂钩，不发任何请求。
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
// 「＋」半屏里的入口：拍照、相册、会话文件（有上传权限的岗位）；拍单据、直查、深度查证、回答方式、全屏编辑、按住说话（原来摆在输入条上的）
// d＝页面 data（只读）。on＝当前开着（直查、深度）
function plusRows(d) {
  const rows = [];
  if (d.upOk) { if ((d.snaps || []).length) { rows.push({ k: 'photo', t: '拍照' }); rows.push({ k: 'album', t: '相册' }); } rows.push({ k: 'file', t: '会话文件' }); }   // 2026-10-24 审查：拍照、相册走拍单据，本岗没有单据类型就不出这两个空入口
  if ((d.snaps || []).length) rows.push({ k: 'snap', t: '拍单据' });
  rows.push({ k: 'direct', t: '直查', on: !!d.cdDirect });
  const fx = d.fx || {};
  if (fx.deep && !fx.mode) rows.push({ k: 'deep', t: '深度查证', on: !!d.deepOn });
  if (fx.mode) rows.push({ k: 'mode', t: '回答方式' });
  if (fx.full) rows.push({ k: 'full', t: '全屏编辑' });
  rows.push({ k: 'voice', t: d.cdVoice ? '切回键盘' : '按住说话' });
  // 问184～186：原顶部的详略、无痕、记忆开关收进这里；客户不出无痕（原规矩不变）
  rows.push({ k: 'detail', t: '回答详略', on: false });
  // 问980（11-11 用户令：先把无痕隐藏了，但别关，现在需要数据）：开关不再推入，页面进不了无痕、所有提问照常留痕；toggleIncog、incog 状态和服务端无痕逻辑原样保留，恢复时只需 INCOG_SHOW 置 true
  if (INCOG_SHOW && d.role !== 'guest') rows.push({ k: 'incog', t: d.incog ? '关闭无痕' : '无痕', on: !!d.incog });
  if (d.memOn && d.role !== 'guest' && !d.incog) rows.push({ k: 'mem', t: '本次不记忆', on: !!d.noMem });
  return rows;
}
// 问438（11-01）定稿右图：plusRows 仍列全部入口（功能一个不删），这里只按定稿分区摆放——
// 上：拍照、相册、文件三块大按钮（原「拍单据」与拍照同走 snapOpen，并进拍照）；
// 下：「回答方式 当前值 ›」一行（直查、深度查证、档位、详略都并进回答方式半屏），无痕开关（客户不出）、本次不记忆开关（原条件照旧）；
// 按住说话挪到输入条话筒，全屏编辑挪到输入条展开钮，均不再进半屏。
const INCOG_SHOW = false;   // 问980：无痕开关入口总闸（false＝不出，恢复只改这里）
const TILE = { photo: '拍照', album: '相册', file: '文件' };
const INTO_MODE = ['direct', 'deep', 'mode', 'detail'];
const OFF_SHEET = ['voice', 'full'];
const SW_T = { incog: '无痕', mem: '本次不记忆' };   // 定稿开关行：标签固定写「无痕」，开没开看开关
// 回答方式当前值：照页面实际状态写，不编新档位名
function modeNow(d) {
  const ps = [];
  if (d.cdDirect) ps.push('直查');
  if (d.deepOn) ps.push('深度查证'); else if (d.modeT && d.modeT !== '自动') ps.push(d.modeT);
  if (d.detail) ps.push(d.detail);
  return clip(ps.join('、') || '自动', 20);
}
// 问946（11-11 用户令）：拍照、相册、文件识别没有十足把握（xlsx 样本 30/40 过、PDF 不重复样本不足 30、照片无真识别证据），不发；入口整块不出，代码与 plusPick 原样留着。证据见 docs/问946-添加半屏测试表-20261111.md。
const TILES_OPEN = false;
function plusView(d) {
  const all = plusRows(d);
  const tiles = !TILES_OPEN ? [] : all.filter(r => TILE[r.k]).map(r => ({ k: r.k, t: TILE[r.k] }));
  // 拍单据并进拍照：有拍照块就合并；没有上传权限但有单据类型时，拍单据自己顶成「拍照」块，入口不丢
  if (TILES_OPEN && all.some(r => r.k === 'snap') && !tiles.some(r => r.k === 'photo')) tiles.unshift({ k: 'snap', t: '拍照' });
  const rows = [];
  if (all.some(r => INTO_MODE.indexOf(r.k) >= 0)) rows.push({ k: 'mode', t: '回答方式', v: modeNow(d), sw: false });
  all.forEach(r => { if (SW_T[r.k]) rows.push({ k: r.k, t: SW_T[r.k], on: !!r.on, sw: true }); });   // 开关行沿用 plusRows 的条件与开关状态，不另判岗位
  const placed = tiles.map(r => r.k).concat(tiles.some(r => r.k === 'photo') ? ['snap'] : [], TILES_OPEN ? [] : ['photo', 'album', 'file', 'snap'], INTO_MODE, OFF_SHEET, Object.keys(SW_T));
  const lost = all.filter(r => placed.indexOf(r.k) < 0).map(r => r.k);   // 防漏：有入口没摆上就列出来，演练钉为空
  return { tiles, rows, lost };
}
module.exports = { plusRows, plusView, modeNow };
