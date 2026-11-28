// 问088 L393：该我办首位的 AI 多步任务卡（服务端 aiJobGet 给的步骤 → 卡面），纯函数，前端不编数
// 步骤状态 done/doing/todo → 清单项 done/now/todo；数格两格：已完成（项）、总数（项）
function jobCard(job) {
  if (!job || !Array.isArray(job.steps) || !job.steps.length) return null;
  const items = job.steps.map((s, i) => ({ i: i + 1, n: String((s && s.n) || ''), s: s && s.s === 'done' ? 'done' : (s && s.s === 'doing' ? 'now' : 'todo') }));
  const doneN = items.filter(x => x.s === 'done').length;
  const now = items.filter(x => x.s === 'now')[0];
  return {
    title: String(job.title || ''),
    segs: items.map(x => (x.s === 'done' ? 'dn' : (x.s === 'now' ? 'cu' : ''))),
    items: items,
    cells: [{ k: '已完成（项）', v: String(doneN) }, { k: '总数（项）', v: String(items.length) }],
    status: now ? now.n + '中' : (doneN === items.length ? '已完成' : '')
  };
}
module.exports = { jobCard };
