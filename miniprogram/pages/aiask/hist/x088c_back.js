// -*- coding: utf-8 -*-
// 2026-10-25 问088补 L313（编号预览-20261019-问088补 L313）：历史会话「回到这里」——原提问放回输入栏，分隔线标「回到这里」。纯函数，页面里只挂钩。
const BACK_LBL = '回到这里';
const BACK_MAX = 200;
// 回到第 rs 回合：取那句原提问放回输入栏（去控制字符，截输入框上限）；取不到给空串
function backText(turns, rs) {
  const t = (Array.isArray(turns) ? turns : [])[rs];
  return String(t && t.q != null ? t.q : '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, BACK_MAX);
}
module.exports = { BACK_LBL, BACK_MAX, backText };
