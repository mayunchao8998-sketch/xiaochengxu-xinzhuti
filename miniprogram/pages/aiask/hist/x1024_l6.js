// -*- coding: utf-8 -*-
// 2026-10-24 问088 补 L175／L314（定稿 编号预览-20261019-问088补）：历史页的分区、搜索、先归档再删除（纯函数，页面里只挂钩）。
// 分区：对话（0）、已归档（2），共享给我的放第四段（3，只给原来看得到它的岗位）。归档的只在已归档里出。问1184-04：寄存货页签已去（1 号空着不复用），带寄存标记的旧对话并回「对话」。
// 搜索按分区隔离：只在当前分区的行里找，不跨区。
const P_CHAT = 0, P_ARCH = 2, P_SHARE = 3;
const partOf = r => r && r.arch === true ? P_ARCH : P_CHAT;
// 页签：对话｜已归档｜共享；共享给我的只给能看到它的岗位
function segsOf(inner, canSh) {
  const out = [{ t: P_CHAT, n: '对话' }];
  out.push({ t: P_ARCH, n: '已归档' });
  if (canSh) out.push({ t: P_SHARE, n: '共享' });
  return out;
}
const norm = s => String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase();
// 当前分区里、标题含关键词的行；关键词空＝不筛
function rowsOf(ls, part, q) {
  const k = norm(q);
  return (Array.isArray(ls) ? ls : []).filter(r => partOf(r) === part && (!k || norm(r.title).indexOf(k) >= 0));
}
// 点行末按钮：已归档里是删除，其余是归档（删除只在已归档分区里出）
const actOf = part => part === P_ARCH ? 'del' : 'arch';
module.exports = { P_CHAT, P_ARCH, P_SHARE, partOf, segsOf, rowsOf, actOf, norm };
