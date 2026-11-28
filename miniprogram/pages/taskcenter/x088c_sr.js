// -*- coding: utf-8 -*-
// 2026-10-25 问088补 L331：任务中心读屏——清单合成一句（共几项、已完成几项、折叠状态），展开后逐项先读状态。纯函数。
const STATE = { done: '已完成', now: '进行中', todo: '未开始' };
// 给 jobCard 的结果补读屏文字：job.lb＝清单一句（不含折叠状态，页面再接），items[i].lb＝「状态：名称，第 i 项，共 n 项」
function decorate(job) {
  if (!job || !Array.isArray(job.items)) return job;
  const tot = job.items.length, done = job.items.filter(function (x) { return x.s === 'done'; }).length;
  return Object.assign({}, job, {
    lb: '清单：共 ' + tot + ' 项，已完成 ' + done + ' 项',
    items: job.items.map(function (x) { return Object.assign({}, x, { lb: (STATE[x.s] || STATE.todo) + '：' + x.n + '，第 ' + x.i + ' 项，共 ' + tot + ' 项' }); })
  });
}
module.exports = { STATE, decorate };
