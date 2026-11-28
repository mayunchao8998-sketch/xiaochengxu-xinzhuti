// -*- coding: utf-8 -*-
// 2026-10-25 问088补 L326：历史会话顶部「按我的提问跳转」上一条／下一条。纯函数，页面里只挂钩。
// 提问序列：只取真正的提问条（k==='q' 且 i>=0，不含回到这里后摆着的占位条）
function qList(items) {
  return (Array.isArray(items) ? items : []).filter(function (x) { return x && x.k === 'q' && x.i >= 0; }).map(function (x) { return { id: x.id, i: x.i }; });
}
// 在第 cur 条（1 起）上按方向 dir（-1 上一条、1 下一条）走一步；越界不动
function step(cur, dir, tot) {
  const c = Math.min(Math.max(Number(cur) || tot, 1), Math.max(tot, 1)), n = c + (dir < 0 ? -1 : 1);
  return n < 1 || n > tot ? c : n;
}
// 顶部数格的显示：少于两条提问不出
function view(cur, tot) {
  if (tot < 2) return null;
  const c = Math.min(Math.max(Number(cur) || tot, 1), tot);
  return { cur: c, tot: tot, prevOff: c <= 1, nextOff: c >= tot };
}
module.exports = { qList, step, view };
